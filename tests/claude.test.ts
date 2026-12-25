import { describe, expect, it } from "vitest";
import { chooseBackend, translate } from "../src/main/claude/claudeBackend";

const ids = { threadId: "claude:1", turnId: "claude-turn-1" };
describe("Claude backend: its stream becomes the notifications Codex sends", () => {
  it("text, a shell command, a file write, the result", () => {
    expect(translate({ type: "assistant", message: { content: [{ type: "text", text: "我先看一下数据" }] } }, ids)).toEqual([
      { method: "item/completed", params: { ...ids, item: { type: "agentMessage", phase: "commentary", text: "我先看一下数据" } } },
    ]);
    expect(translate({ type: "assistant", message: { content: [{ type: "tool_use", name: "Bash", input: { command: "python make_ppt.py" } }] } }, ids)[0]!)
      .toEqual({ method: "item/started", params: { ...ids, item: { type: "commandExecution", command: "python make_ppt.py" } } });
    expect(translate({ type: "assistant", message: { content: [{ type: "tool_use", name: "Write", input: { file_path: "/w/a.pptx" } }] } }, ids)[0]!.params.item)
      .toEqual({ type: "fileChange", changes: [{ path: "/w/a.pptx" }] });
    const done = translate({ type: "result", result: "已生成 a.pptx（3 页）", is_error: false }, ids);
    expect(done.map((d) => d.method)).toEqual(["item/completed", "turn/completed"]);
    expect(done[1]!.params.turn.status).toBe("completed");
    expect(translate({ type: "result", result: "出错了", is_error: true }, ids)[1]!.params.turn.status).toBe("failed");
  });
});

describe("which backend gets a request", () => {
  it("explicit words win", () => {
    expect(chooseBackend("让 Claude 做一份汇报", "codex")).toBe("claude");
    expect(chooseBackend("用 Codex 改一下这个 PPT", "claude")).toBe("codex");
  });
  it("auto: documents to Claude, code to Codex", () => {
    expect(chooseBackend("根据这些数据做 10 页汇报 PPT", "auto")).toBe("claude");
    expect(chooseBackend("把这张 Excel 表整理一下加个透视表", "auto")).toBe("claude");
    expect(chooseBackend("把会议纪要改成正式报告", "auto")).toBe("claude");
    expect(chooseBackend("帮我检查当前项目，先不要改代码", "auto")).toBe("codex");
  });
  it("a fixed setting", () => {
    expect(chooseBackend("做一份 PPT", "codex")).toBe("codex");
    expect(chooseBackend("检查项目", "claude")).toBe("claude");
  });
});
