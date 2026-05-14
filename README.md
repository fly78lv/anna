# Mini Notes

一个最小可运行的 Anna 风格笔记应用实现。

实际运行结构已经按 Anna 风格整理为：

- `manifest.json`
  Anna App manifest
- `bundle/`
  UI bundle
- `executas/summarizer/`
  本地 executa tool

## 一键安装

直接在根目录执行：

```powershell
Set-Location D:\anna
npm install
```

这一步会自动完成：

- 安装本地 `anna-app` CLI：`@anna-ai/cli`
- 如果本机缺少 `uv`，自动调用官方安装脚本补齐
- 执行 `postinstall`，自动运行 `uv sync --project executas/summarizer`

也就是说，后续不需要你额外全局安装 `anna-app`；`uv` 也会在安装阶段自动补齐。

## 常用命令

安装完成后，在根目录执行：

```powershell
npm run doctor
npm run validate
npm run dev
```

- `npm run doctor`
  检查 Anna 本地开发环境
- `npm run validate`
  等价于 `anna-app validate --strict`
- `npm run dev`
  等价于 `anna-app dev`

## 目录结构

```text
.
├── bundle/
│   ├── app.js
│   ├── index.html
│   └── styles.css
├── executas/
│   └── summarizer/
│       ├── pyproject.toml
│       └── src/mini_notes_summarizer/main.py
├── manifest.json
├── package.json
├── scripts/
│   └── postinstall.mjs
└── README.md
```

## 手动测试 Executa JSON-RPC

如果你想直接测试 executa，本地命令入口是 `tool-dev-summarizer`。在根目录执行：

### 测试 `describe`

```powershell
@'
{"jsonrpc":"2.0","id":1,"method":"describe","params":{}}
'@ | uv run --project executas/summarizer tool-dev-summarizer
```

### 测试 `invoke / summarize`

```powershell
@'
{"jsonrpc":"2.0","id":2,"method":"invoke","params":{"method":"summarize","args":{"notes":[{"id":"1","content":"修复登录 bug"},{"id":"2","content":"跟设计沟通需求"},{"id":"3","content":"准备 workshop 提纲"}]}}}
'@ | uv run --project executas/summarizer tool-dev-summarizer
```

预期会返回类似：

```json
{"jsonrpc":"2.0","id":2,"result":{"summary":"当前共有 3 条待处理事项，主要集中在开发、协作和内容准备。"}}
```

## 前端说明

前端主入口是 `bundle/index.html`，核心交互逻辑在 `bundle/app.js`。

- 有 Anna runtime 时：
  `app.js` 会优先调用 `AnnaAppRuntime.connect()`，然后通过 `anna.tools.invoke({ tool_id, method, args })` 走本地 tool。
- 没有 Anna runtime 时：
  页面会自动降级到浏览器预览模式，方便直接用普通浏览器调 UI，不影响正式的 Anna 接入路径。

## `bundle` / `manifest` / `executas` 的关系

- `bundle/`
  存放 UI 资源。Anna host 加载它来渲染应用界面。
- `manifest.json`
  描述应用的 UI、host API 权限和 required executa。
- `executas/summarizer/`
  Anna CLI 的本地 harness 会自动发现这里的 `pyproject.toml`，并在调用 `tools.invoke` 时启动 `tool-dev-summarizer`。

## Anna 本地运行假设

这份实现基于公开可见的 Anna 包元数据约定：

- `anna-app dev` 会自动发现 `<manifest-dir>/executas/<name>/pyproject.toml`
- 首次调用 tool 时，runtime 会用 `uv run --project <dir> <command>` 懒启动 executa 进程
- tool 本身通过 JSON-RPC 2.0 over stdio 持续处理请求

因此这里选择：

- 在 `executas/summarizer/pyproject.toml` 里暴露脚本命令 `tool-dev-summarizer`
- 在 `manifest.json` 的 `required_executas` 和 `ui.host_api.tools` 里声明这个 tool_id

验证重点：

- 页面可以正常加载
- 输入笔记后列表即时更新
- 点击 `Summarize` 后，RPC log 能看到 `tools.invoke`
- summary 结果正确显示
