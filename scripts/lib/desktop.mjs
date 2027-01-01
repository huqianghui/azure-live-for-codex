// Leave the desktop as the test found it: apps the test launched are quit, apps that were already running
// are left alone. Uses the app's own helper (build/native/alc-input: "apps" / "quit"), no AppleScript grant.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const helpers = [path.join(root, "build/native/alc-input"), "/Applications/Azure Live for Codex.app/Contents/Resources/Azure Live for Codex Helper.app/Contents/MacOS/alc-input", "/Applications/Azure Live for Codex.app/Contents/Resources/alc-input"];
const helper = helpers.find((h) => existsSync(h));

function call(cmds) {
  if (!helper) return [];
  const out = execFileSync(helper, [], { input: cmds.map((c) => JSON.stringify(c)).join("\n") + "\n", encoding: "utf8", timeout: 20000 });
  return out.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

export function runningApps() {
  return call([{ op: "apps" }])[0]?.apps ?? [];
}

/** Snapshot before the test; call restore() in `finally`. */
export function snapshotDesktop() {
  const before = new Set(runningApps().map((a) => a.bundle));
  return {
    restore(keep = ["Finder"]) {
      const extra = runningApps().filter((a) => !before.has(a.bundle) && !keep.includes(a.name));
      if (extra.length) call(extra.map((a) => ({ op: "quit", pid: a.pid })));
      return extra.map((a) => a.name);
    },
  };
}
