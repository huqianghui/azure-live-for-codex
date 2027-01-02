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
# A new conversation when Claude can be read now; if not (its window on another desktop while the test app starts),
# the case goes on: starting a new conversation is in Claude's app notes, the planner does it (2027-01-02).
python3 -I - "$H" "$pid" <<'PY' || echo "note: Claude's New was not pressed here; the planner starts the conversation" >&2
import json, re, subprocess, sys, time
h, pid = sys.argv[1], int(sys.argv[2])
p = subprocess.Popen([h], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
def ask(c): p.stdin.write(json.dumps(c) + "\n"); p.stdin.flush(); return json.loads(p.stdout.readline())
seen = 0
for attempt in range(3):
    # Claude (Electron) lists nothing on a first read, or while its window is on another desktop: open it again
    # through the helper (it brings the window here) and read once more.
    if attempt: ask({"op": "open", "name": "Claude", "activate": True}); time.sleep(2.5)
    els = ask({"op": "axlist", "pid": pid}).get("elements", [])
    seen = len(els)
    # The sidebar (with New) may be folded away (a run left it so, 2027-01-02).
    if any(e["name"] == "Show sidebar" for e in els):
        ask({"op": "axact", "pid": pid, "activate": True, "steps": [{"press": "Show sidebar"}]}); time.sleep(1.0)
        els = ask({"op": "axlist", "pid": pid}).get("elements", [])
    new = next((e["name"] for e in els if e["role"] == "AXButton" and re.fullmatch(r"New( #\d+)?", e["name"])), None)
    if new and ask({"op": "axact", "pid": pid, "activate": True, "steps": [{"press": new}]}).get("ok"):
        sys.exit(0)
print(f"no New button in Claude ({seen} elements listed)", file=sys.stderr)
sys.exit(1)
PY
touch "$E2E/state/case-start"
