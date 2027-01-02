#!/bin/bash
# Copilot gathers, Claude desktop makes the deck (owner, 2027-01-02): a new conversation in each (the copilot-app env
# for Copilot, then Claude's "New"). case-start marks the time: the deck is any .pptx made after it.
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
bash "$HERE/../copilot-app/setup.sh" || exit $?
[ -d /Applications/Claude.app ] || { echo "Claude desktop is not installed" >&2; exit 2; }
H="/Applications/Azure Live for Codex.app/Contents/Resources/Azure Live for Codex Helper.app/Contents/MacOS/alc-input"
[ -x "$H" ] || H="$(cd "$HERE/../../../.." && pwd)/build/native/alc-input"
printf '{"op":"open","name":"Claude","activate":true}\n' | "$H" >/dev/null; sleep 4  # the helper brings it to this desktop
pid=$(pgrep -nf "/Applications/Claude.app/Contents/MacOS/Claude") || { echo "Claude did not start" >&2; exit 2; }
python3 -I - "$H" "$pid" <<'PY' || { echo "no New button in Claude" >&2; exit 2; }
import json, subprocess, sys, time
h, pid = sys.argv[1], int(sys.argv[2])
p = subprocess.Popen([h], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
def ask(c): p.stdin.write(json.dumps(c) + "\n"); p.stdin.flush(); return json.loads(p.stdout.readline())
for _ in range(3):  # Claude (Electron) lists nothing on the first read
    els = ask({"op": "axlist", "pid": pid}).get("elements", [])
    if els: break
    time.sleep(1.5)
# The sidebar (with New) may be hidden: show it first (a run left Claude with it folded away, 2027-01-02).
if any(e["name"] == "Show sidebar" for e in els):
    ask({"op": "axact", "pid": pid, "activate": True, "steps": [{"press": "Show sidebar"}]}); time.sleep(1.0)
    els = ask({"op": "axlist", "pid": pid}).get("elements", [])
new = next((e["name"] for e in els if e["role"] == "AXButton" and e["name"] == "New"), None)
if not new: sys.exit(1)
sys.exit(0 if ask({"op": "axact", "pid": pid, "activate": True, "steps": [{"press": new}]}).get("ok") else 1)
PY
touch "$E2E/state/case-start"
