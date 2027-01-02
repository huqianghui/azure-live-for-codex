#!/bin/bash
# Microsoft 365 Copilot (Copilot.app), signed in to the person's work account (Work IQ, Web IQ and Fabric IQ only read:
# owner, 2027-01-02). Saves what its window shows, so a check counts only what the case added. Exit 2 = refused.
set -uo pipefail
[ -d /Applications/Copilot.app ] || { echo "Microsoft 365 Copilot is not installed" >&2; exit 2; }
H="/Applications/Azure Live for Codex.app/Contents/Resources/Azure Live for Codex Helper.app/Contents/MacOS/alc-input"
[ -x "$H" ] || H="$(cd "$(dirname "$0")/../../../.." && pwd)/build/native/alc-input"
# Opened through the helper: its window may be on another desktop, where nothing of it can be listed; the helper
# brings it here (open -a did not: Claude listed 0 elements, 2027-01-02).
printf '{"op":"open","name":"Copilot","activate":true}\n' | "$H" >/dev/null; sleep 4
pid=$(pgrep -nf "/Copilot.app/Contents/MacOS/") || { echo "Copilot did not start" >&2; exit 2; }
# A new conversation: the last run's answer on screen was read back instead of asking again (2027-01-02).
python3 -I - "$H" "$pid" <<'PY' || { echo "no New button in Copilot" >&2; exit 2; }
import json, subprocess, sys, time
h, pid = sys.argv[1], int(sys.argv[2])
p = subprocess.Popen([h], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
def ask(c): p.stdin.write(json.dumps(c) + "\n"); p.stdin.flush(); return json.loads(p.stdout.readline())
new = next((e["name"] for e in ask({"op": "axlist", "pid": pid}).get("elements", []) if e["role"] == "AXLink" and e["name"] in ("New", "新建")), None)
if not new: sys.exit(1)
sys.exit(0 if ask({"op": "axact", "pid": pid, "activate": True, "steps": [{"press": new}]}).get("ok") else 1)
PY
sleep 2
mkdir -p "$E2E/state"; touch "$E2E/state/case-start"
printf '{"op":"axlist","pid":%s,"texts":true}\n' "$pid" | "$H" | python3 -I -c "import sys,json; r=json.loads(sys.stdin.readline()); print(chr(10).join([t.get('text','') for t in r.get('texts',[])] + [e.get('name','') for e in r.get('elements',[])]))" > "$E2E/state/window-start.txt"
