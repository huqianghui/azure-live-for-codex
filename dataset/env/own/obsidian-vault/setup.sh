#!/bin/bash
# The test vault for daily-obsidian-* cases: diaries for the day before yesterday, yesterday and today (made up, each
# with something different in it), a few articles; Obsidian set to open only this vault. The person's own vaults are
# closed in Obsidian's list, never touched, and the list is put back by teardown.sh.
# Run by scripts/macos-suite/run.mjs with E2E (~/E2E) and ENV_DIR (this folder) set.
set -euo pipefail
OBS="$HOME/Library/Application Support/obsidian/obsidian.json"
VAULT="$E2E/obsidian-vault"
BAK="$E2E/state/obsidian.json.bak"
if pgrep -x Obsidian >/dev/null; then echo "Obsidian is open: quit it first (it may hold unsaved notes)" >&2; exit 2; fi
[ -f "$OBS" ] || { echo "Obsidian has never been opened on this Mac" >&2; exit 2; }
mkdir -p "$E2E/state"
# A backup left by a run that was killed is the person's original list: keep it, never overwrite it.
[ -f "$BAK" ] || cp "$OBS" "$BAK"
rm -rf "$VAULT"; mkdir -p "$VAULT/日记"
cp -R "$ENV_DIR/vault/." "$VAULT/"
d2=$(date -v-2d +%F); d1=$(date -v-1d +%F); d0=$(date +%F)
printf '# %s\n\n上午在家整理了衣柜。下午去超市买菜，晚上看了一部老电影。\n' "$d2" > "$VAULT/日记/$d2.md"
printf '# %s\n\n上午开了季度复盘会，讨论了明年的计划。\n下午去了湖边的旧书店，买了一本讲潮汐的书。\n晚上早早睡了。\n' "$d1" > "$VAULT/日记/$d1.md"
printf '# %s\n\n早上跑步五公里。\n' "$d0" > "$VAULT/日记/$d0.md"
python3 -I - "$OBS" "$VAULT" <<'PY'
import json, sys, time
f, vault = sys.argv[1], sys.argv[2]
j = json.load(open(f))
for v in j.get("vaults", {}).values():
    v.pop("open", None)
j.setdefault("vaults", {})["e2e0test0vault01"] = {"path": vault, "ts": int(time.time() * 1000), "open": True}
json.dump(j, open(f, "w"))
PY
