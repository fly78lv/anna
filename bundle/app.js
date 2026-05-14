const TOOL_ID = "tool-dev-summarizer";
const SDK_CANDIDATES = [
  "/static/anna-apps/_sdk/0.1.0/index.js",
  "/static/anna-apps/_sdk/index.js",
  "/static/anna-apps/sdk/index.js",
];

const CATEGORY_RULES = [
  { label: "开发", keywords: ["bug", "修复", "错误", "fix", "login", "登录"] },
  { label: "协作", keywords: ["沟通", "设计", "需求", "review", "对齐", "同步"] },
  { label: "内容准备", keywords: ["workshop", "提纲", "准备", "分享", "文案", "内容"] },
  { label: "业务跟进", keywords: ["客户", "follow", "跟进", "回访", "商机", "销售"] },
  { label: "学习", keywords: ["学习", "文档", "阅读", "调研", "research", "研究"] },
];

const state = {
  notes: [],
  anna: null,
  runtimeMode: "connecting",
  isSummarizing: false,
  summary: "",
};

const elements = {};

window.addEventListener("DOMContentLoaded", async () => {
  bindElements();
  bindEvents();
  render();

  const runtime = await initializeRuntime();
  state.anna = runtime.anna;
  state.runtimeMode = runtime.mode;
  setRuntimeMessage(runtime.mode, runtime.reason);
  render();
});

function bindElements() {
  elements.noteForm = document.getElementById("note-form");
  elements.noteInput = document.getElementById("note-input");
  elements.formMessage = document.getElementById("form-message");
  elements.noteCount = document.getElementById("note-count");
  elements.emptyState = document.getElementById("empty-state");
  elements.notesList = document.getElementById("notes-list");
  elements.summarizeButton = document.getElementById("summarize-button");
  elements.summaryStatus = document.getElementById("summary-status");
  elements.summaryCard = document.getElementById("summary-card");
  elements.runtimeBadge = document.getElementById("runtime-badge");
}

function bindEvents() {
  elements.noteForm.addEventListener("submit", handleNoteSubmit);
  elements.summarizeButton.addEventListener("click", handleSummarize);
  elements.notesList.addEventListener("click", handleDeleteNote);
}

async function initializeRuntime() {
  const existingRuntime = window.AnnaAppRuntime?.connect;
  if (existingRuntime) {
    return connectAnnaRuntime();
  }

  for (const src of SDK_CANDIDATES) {
    try {
      await loadScript(src);
      if (window.AnnaAppRuntime?.connect) {
        return connectAnnaRuntime();
      }
    } catch (_error) {
      // Try the next candidate path.
    }
  }

  return {
    anna: createPreviewRuntime(),
    mode: "preview",
    reason: "未检测到 Anna runtime，当前展示的是浏览器预览模式。",
  };
}

async function connectAnnaRuntime() {
  try {
    const anna = await window.AnnaAppRuntime.connect();
    if (anna?.window?.set_title) {
      await anna.window.set_title({ title: "Mini Notes" });
    }

    return { anna, mode: "anna", reason: "已连接 Anna runtime。" };
  } catch (error) {
    return {
      anna: createPreviewRuntime(),
      mode: "preview",
      reason: `Anna runtime 连接失败，已降级到浏览器预览模式：${error.message}`,
    };
  }
}

function createPreviewRuntime() {
  return {
    window: {
      async set_title({ title }) {
        document.title = title;
      },
    },
    tools: {
      async invoke({ tool_id, method, args }) {
        if (tool_id !== TOOL_ID) {
          throw new Error(`未知 tool_id: ${tool_id}`);
        }
        if (method !== "summarize") {
          throw new Error(`未知方法: ${method}`);
        }
        return { summary: summarizeNotesLocally(args?.notes ?? []) };
      },
    },
  };
}

async function loadScript(src) {
  if (document.querySelector(`script[data-sdk-src="${src}"]`)) {
    return;
  }

  await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.dataset.sdkSrc = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`无法加载 SDK: ${src}`));
    document.head.appendChild(script);
  });
}

function setRuntimeMessage(mode, reason) {
  elements.runtimeBadge.textContent = mode === "anna" ? "Anna Runtime" : "Browser Preview";
  elements.summaryStatus.textContent = reason;
}

function handleNoteSubmit(event) {
  event.preventDefault();
  const rawValue = elements.noteInput.value.trim();
  if (!rawValue) {
    elements.formMessage.textContent = "请输入一点内容再保存。";
    return;
  }

  const note = {
    id: crypto.randomUUID(),
    content: rawValue,
    timestamp: new Date().toISOString(),
  };

  state.notes.push(note);
  elements.noteInput.value = "";
  elements.formMessage.textContent = `已保存第 ${state.notes.length} 条笔记。`;
  render();
}

function handleDeleteNote(event) {
  const button = event.target.closest("[data-note-id]");
  if (!button) {
    return;
  }

  const targetId = button.dataset.noteId;
  state.notes = state.notes.filter((note) => note.id !== targetId);

  if (!state.notes.length) {
    state.summary = "";
    elements.summaryStatus.textContent = "笔记已经清空，重新添加后可以再次总结。";
  }

  render();
}

async function handleSummarize() {
  if (!state.notes.length || !state.anna?.tools?.invoke || state.isSummarizing) {
    return;
  }

  state.isSummarizing = true;
  elements.summaryStatus.textContent = "正在调用 summarizer tool...";
  render();

  try {
    const result = await state.anna.tools.invoke({
      tool_id: TOOL_ID,
      method: "summarize",
      args: { notes: state.notes },
    });

    state.summary = result?.summary ?? "tool 没有返回 summary 字段。";
    elements.summaryStatus.textContent =
      state.runtimeMode === "anna"
        ? "总结完成，结果来自本地 Anna tool。"
        : "总结完成，结果来自浏览器预览降级逻辑。";
  } catch (error) {
    state.summary = "";
    elements.summaryStatus.textContent = `总结失败：${error.message}`;
  } finally {
    state.isSummarizing = false;
    render();
  }
}

function render() {
  renderNotes();
  renderSummary();
  renderButtons();
}

function renderNotes() {
  elements.noteCount.textContent = `${state.notes.length} 条`;
  elements.emptyState.hidden = state.notes.length > 0;
  elements.notesList.innerHTML = "";

  const formatter = new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  state.notes.forEach((note, index) => {
    const item = document.createElement("li");
    item.className = "note-item";
    item.innerHTML = `
      <div class="note-top">
        <span class="note-index">Note ${index + 1}</span>
      </div>
      <p class="note-content"></p>
      <div class="note-meta">
        <span class="note-time">${formatter.format(new Date(note.timestamp))}</span>
        <button class="delete-button" type="button" data-note-id="${note.id}">删除</button>
      </div>
    `;

    item.querySelector(".note-content").textContent = note.content;
    elements.notesList.appendChild(item);
  });
}

function renderSummary() {
  if (!state.summary) {
    elements.summaryCard.innerHTML = '<p class="summary-placeholder">总结结果会显示在这里。</p>';
    return;
  }

  const paragraph = document.createElement("p");
  paragraph.className = "summary-text";
  paragraph.textContent = state.summary;
  elements.summaryCard.innerHTML = "";
  elements.summaryCard.appendChild(paragraph);
}

function renderButtons() {
  elements.summarizeButton.disabled = !state.notes.length || state.isSummarizing;
  elements.summarizeButton.textContent = state.isSummarizing ? "Summarizing..." : "Summarize";
}

function summarizeNotesLocally(notes) {
  const normalized = notes
    .map((note) => (typeof note?.content === "string" ? note.content.trim() : ""))
    .filter(Boolean);

  if (!normalized.length) {
    return "当前还没有笔记，先添加一条待办再来总结吧。";
  }

  if (normalized.length === 1) {
    return `当前共有 1 条待处理事项，主题是“${normalized[0]}”。`;
  }

  const counts = new Map();
  let unmatched = 0;

  for (const content of normalized) {
    const labels = CATEGORY_RULES.filter(({ keywords }) =>
      keywords.some((keyword) => content.toLowerCase().includes(keyword)),
    ).map(({ label }) => label);

    if (!labels.length) {
      unmatched += 1;
      continue;
    }

    labels.forEach((label) => {
      counts.set(label, (counts.get(label) ?? 0) + 1);
    });
  }

  const topLabels = [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 3)
    .map(([label]) => label);

  if (unmatched && topLabels.length < 3 && !topLabels.includes("其他")) {
    topLabels.push("其他");
  }

  if (!topLabels.length) {
    return `当前共有 ${normalized.length} 条待处理事项，内容比较分散，暂时没有明显主题。`;
  }

  return `当前共有 ${normalized.length} 条待处理事项，主要集中在${joinLabels(topLabels)}。`;
}

function joinLabels(labels) {
  if (labels.length === 1) {
    return labels[0];
  }
  if (labels.length === 2) {
    return `${labels[0]}和${labels[1]}`;
  }
  return `${labels[0]}、${labels[1]}和${labels[2]}`;
}

