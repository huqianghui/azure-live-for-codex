import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ConversationStore, titleOf, toEntries, worthKeeping } from "../src/main/conversations";

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });
const store = () => { const d = mkdtempSync(path.join(os.tmpdir(), "alc-conv-")); dirs.push(d); return new ConversationStore(d); };

describe("conversations kept on this Mac", () => {
  it("words stay, a task card becomes a line with its request and result", () => {
    const e = toEntries([
      { id: 1, role: "user", text: " 检查一下这个项目 ", startMs: 0, endMs: 1 },
      { id: 2, role: "system", text: "", startMs: 0, endMs: 0, taskId: "t1" },
      { id: 3, role: "assistant", text: "查完了", startMs: 0, endMs: 1 },
    ], [{ id: "t1", request: "检查项目", finalText: "没有问题" } as never]);
    expect(e).toEqual([{ role: "user", text: "检查一下这个项目" }, { role: "system", text: "Codex：检查项目\n→ 没有问题" }, { role: "assistant", text: "查完了" }]);
    expect(titleOf(e)).toBe("检查一下这个项目");
    expect(worthKeeping([{ role: "system", text: "通话已结束" }])).toBe(false);
  });
  it("saves, lists newest first, reads and removes; ids that are not plain are refused", () => {
    const s = store();
    s.save({ id: "a", title: "first", startedAt: 1, endedAt: 2, turns: 1, entries: [{ role: "user", text: "hi" }] });
    s.save({ id: "b", title: "second", startedAt: 5, endedAt: 6, turns: 1, entries: [{ role: "user", text: "yo" }] });
    expect(s.list().map((c) => c.id)).toEqual(["b", "a"]);
    expect(s.read("a")?.entries[0]?.text).toBe("hi");
    expect(s.read("../etc")).toBeNull();
    s.remove("a");
    expect(s.list().map((c) => c.id)).toEqual(["b"]);
  });
});
