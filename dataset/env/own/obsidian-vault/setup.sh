#!/bin/bash
# The test vault for daily-obsidian-* cases, set up the way the person's own Obsidian is (mirror.py copies their
# settings each run — appearance, core plugins, daily notes, app, hotkeys, templates; never a note): made-up notes in
# a few folders, made-up diaries for the day before yesterday, yesterday and today named and placed the way their daily
# notes are (each with something different in it), a made-up template where theirs is. Obsidian set to open only this
# vault; their own vaults stay closed in its list, which teardown.sh puts back byte for byte.
# Run by scripts/macos-suite/run.mjs with E2E (~/E2E) and ENV_DIR (this folder) set. Exit 2 = refused, nothing changed.
set -euo pipefail
OBS="$HOME/Library/Application Support/obsidian/obsidian.json"
VAULT="$E2E/obsidian-vault"
BAK="$E2E/state/obsidian.json.bak"
M=(python3 -I "$ENV_DIR/mirror.py")
if pgrep -x Obsidian >/dev/null; then echo "Obsidian is open: quit it first (it may hold unsaved notes)" >&2; exit 2; fi
[ -f "$OBS" ] || { echo "Obsidian has never been opened on this Mac" >&2; exit 2; }
mkdir -p "$E2E/state"
# A backup left by a run that was killed is the person's original list: keep it, never overwrite it.
[ -f "$BAK" ] || cp "$OBS" "$BAK"
rm -rf "$VAULT"; mkdir -p "$VAULT"
cp -R "$ENV_DIR/vault/." "$VAULT/"
"${M[@]}" settings "$VAULT"
d2=$("${M[@]}" daily -2); d1=$("${M[@]}" daily -1); d0=$("${M[@]}" daily 0)
mkdir -p "$VAULT/$(dirname "$d0")"
printf '# %s\n\n上午在家整理了衣柜。下午去超市买菜，晚上看了一部老电影。\n' "$(basename "$d2")" > "$VAULT/$d2.md"
printf '# %s\n\n上午开了季度复盘会，讨论了明年的计划。\n下午去了湖边的旧书店，买了一本讲潮汐的书。\n晚上早早睡了。\n' "$(basename "$d1")" > "$VAULT/$d1.md"
printf '# %s\n\n早上跑步五公里。\n' "$(basename "$d0")" > "$VAULT/$d0.md"
T=$("${M[@]}" template)
if [ -n "$T" ]; then mkdir -p "$VAULT/$(dirname "$T")"; printf '## 今天做了什么\n\n## 明天要做\n' > "$VAULT/$T.md"; fi
python3 -I - "$OBS" "$VAULT" <<'PY'
import json, sys, time
f, vault = sys.argv[1], sys.argv[2]
j = json.load(open(f))
for v in j.get("vaults", {}).values():
    v.pop("open", None)
j.setdefault("vaults", {})["e2e0test0vault01"] = {"path": vault, "ts": int(time.time() * 1000), "open": True}
json.dump(j, open(f, "w"))
PY
