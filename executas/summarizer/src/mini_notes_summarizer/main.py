from __future__ import annotations

import json
import sys
from collections import Counter
from dataclasses import dataclass
from typing import Any

TOOL_ID = "tool-dev-summarizer"
TOOL_TITLE = "Mini Notes Summarizer"


@dataclass(frozen=True)
class CategoryRule:
    label: str
    keywords: tuple[str, ...]


CATEGORY_RULES: tuple[CategoryRule, ...] = (
    CategoryRule("开发", ("bug", "修复", "错误", "fix", "login", "登录")),
    CategoryRule("协作", ("沟通", "设计", "需求", "review", "对齐", "同步")),
    CategoryRule("内容准备", ("workshop", "提纲", "准备", "分享", "文案", "内容")),
    CategoryRule("业务跟进", ("客户", "follow", "跟进", "回访", "商机", "销售")),
    CategoryRule("学习", ("学习", "文档", "阅读", "调研", "research", "研究")),
)


def main() -> None:
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue

        try:
            request = json.loads(line)
            response = handle_request(request)
        except json.JSONDecodeError:
            response = error_response(None, -32700, "Parse error")
        except Exception as exc:  # pragma: no cover - defensive fallback
            response = error_response(None, -32000, f"Internal error: {exc}")

        sys.stdout.write(json.dumps(response, ensure_ascii=False) + "\n")
        sys.stdout.flush()


def handle_request(request: Any) -> dict[str, Any]:
    if not isinstance(request, dict):
        return error_response(None, -32600, "Invalid Request")

    request_id = request.get("id")
    if request.get("jsonrpc") != "2.0":
        return error_response(request_id, -32600, "Invalid Request")

    method = request.get("method")
    params = request.get("params") or {}

    if method == "describe":
        return result_response(request_id, describe_tool())

    if method == "invoke":
        if not isinstance(params, dict):
            return error_response(request_id, -32602, "Invalid params")
        return handle_invoke(request_id, params)

    return error_response(request_id, -32601, "Method not found")


def describe_tool() -> dict[str, Any]:
    return {
        "name": TOOL_ID,
        "title": TOOL_TITLE,
        "description": "Summarizes note lists with count-based and keyword-based rules.",
        "methods": ["summarize"],
    }


def handle_invoke(request_id: Any, params: dict[str, Any]) -> dict[str, Any]:
    target_method = params.get("tool")
    args = params.get("arguments") or {}

    if target_method != "summarize":
        return error_response(request_id, -32601, "Method not found")

    if not isinstance(args, dict):
        return error_response(request_id, -32602, "Invalid params")

    notes = args.get("notes", [])
    if not isinstance(notes, list):
        return error_response(request_id, -32602, "Invalid params")

    return result_response(request_id, {"success": True, "data": {"summary": summarize_notes(notes)}})


def summarize_notes(notes: list[Any]) -> str:
    normalized_notes: list[str] = []
    for note in notes:
        normalized = normalize_note(note)
        if normalized:
            normalized_notes.append(normalized)

    total = len(normalized_notes)
    if total == 0:
        return "当前还没有笔记，先添加一条待办再来总结吧。"

    if total == 1:
        return f"当前共有 1 条待处理事项，主题是“{normalized_notes[0]}”。"

    category_counts: Counter[str] = Counter()
    unmatched = 0

    for content in normalized_notes:
        matched_labels = match_categories(content)
        if matched_labels:
            category_counts.update(matched_labels)
        else:
            unmatched += 1

    top_labels = [label for label, _count in category_counts.most_common(3)]
    if unmatched and "其他" not in top_labels and len(top_labels) < 3:
        top_labels.append("其他")

    if not top_labels:
        return f"当前共有 {total} 条待处理事项，内容比较分散，暂时没有明显主题。"

    focus_text = join_labels(top_labels[:3])
    return f"当前共有 {total} 条待处理事项，主要集中在{focus_text}。"


def normalize_note(note: Any) -> str | None:
    if isinstance(note, str):
        content = note.strip()
        return content or None

    if isinstance(note, dict):
        raw_content = note.get("content", "")
        if isinstance(raw_content, str):
            content = raw_content.strip()
            return content or None

    return None


def match_categories(content: str) -> list[str]:
    lowered = content.lower()
    matches: list[str] = []
    for rule in CATEGORY_RULES:
        if any(keyword in lowered for keyword in rule.keywords):
            matches.append(rule.label)
    return matches


def join_labels(labels: list[str]) -> str:
    if len(labels) == 1:
        return labels[0]
    if len(labels) == 2:
        return f"{labels[0]}和{labels[1]}"
    return f"{labels[0]}、{labels[1]}和{labels[2]}"


def result_response(request_id: Any, result: dict[str, Any]) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": request_id, "result": result}


def error_response(request_id: Any, code: int, message: str) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": request_id, "error": {"code": code, "message": message}}


if __name__ == "__main__":
    main()
