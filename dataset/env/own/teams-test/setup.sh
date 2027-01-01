#!/bin/bash
# Teams in the person's non-product test tenant (owner, 2027-01-01): the people are real, named only in
# ~/E2E/state/people.json ({"A": "…"}), and what a case sends stays in Teams (a cloud service: nothing is laid out
# here and nothing can be taken back). Opens the chat with person A and saves what the window shows, so a check
# counts only what the case added (window_text_has "new"). Exit 2 = refused, nothing changed.
set -uo pipefail
P="$E2E/state/people.json"
[ -f "$P" ] || { echo "no test people: write $P" >&2; exit 2; }
A=$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1])).get("A",""))' "$P")
[ -n "$A" ] || { echo "person A is not in $P" >&2; exit 2; }
pid=$(pgrep -nf "/Microsoft Teams.app/Contents/MacOS/") || { echo "Teams is not running (sign in to the test tenant)" >&2; exit 2; }
H="/Applications/Azure Live for Codex.app/Contents/Resources/Azure Live for Codex Helper.app/Contents/MacOS/alc-input"
[ -x "$H" ] || H="$(cd "$(dirname "$0")/../../../.." && pwd)/build/native/alc-input"
mkdir -p "$E2E/state"; touch "$E2E/state/case-start"
# The chat row with person A, pressed through the helper (the row's name is "Chat <name> …").
python3 -I - "$H" "$pid" "$A" <<'PY' || { echo "no chat with person A in the list" >&2; exit 2; }
import json, subprocess, sys
h, pid, name = sys.argv[1], int(sys.argv[2]), sys.argv[3]
p = subprocess.Popen([h], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
def ask(c): p.stdin.write(json.dumps(c) + "\n"); p.stdin.flush(); return json.loads(p.stdout.readline())
# Back to the chat list first: an earlier run may have left Teams on Search or Calendar (the row was not listed).
els = ask({"op": "axlist", "pid": pid}).get("elements", [])
import re
chat = next((e["name"] for e in els if e["role"] == "AXCheckBox" and re.fullmatch(r"Chat( #\d+)?", e["name"])), None)  # "Chat #2" when a page repeats the name
if chat:
    ask({"op": "axact", "pid": pid, "activate": True, "steps": [{"press": chat}]})
    import time; time.sleep(1.5)
row = next((e["name"] for e in ask({"op": "axlist", "pid": pid}).get("elements", []) if e["role"] == "AXRow" and name in e["name"] and e["name"].startswith("Chat")), None)
if not row: sys.exit(1)
r = ask({"op": "axact", "pid": pid, "activate": True, "steps": [{"press": row}]})
sys.exit(0 if r.get("ok") else 1)
PY
sleep 2
printf '{"op":"axlist","pid":%s,"texts":true}\n' "$pid" | "$H" | python3 -I -c "import sys,json; r=json.loads(sys.stdin.readline()); print(chr(10).join([t.get('text','') for t in r.get('texts',[])] + [e.get('name','') for e in r.get('elements',[])]))" > "$E2E/state/window-start.txt"
