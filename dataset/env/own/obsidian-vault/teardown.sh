#!/bin/bash
# Put Obsidian back as it was: quit it (the test opened it; setup.sh refused to run while it was open), restore its
# list of vaults from the backup, remove the test vault.
set -uo pipefail
OBS="$HOME/Library/Application Support/obsidian/obsidian.json"
BAK="$E2E/state/obsidian.json.bak"
if pgrep -x Obsidian >/dev/null; then
  osascript -e 'tell application "Obsidian" to quit' >/dev/null 2>&1
  for i in $(seq 1 20); do pgrep -x Obsidian >/dev/null || break; sleep 0.5; done
  pgrep -x Obsidian >/dev/null && pkill -x Obsidian
  sleep 1
fi
[ -f "$BAK" ] && cp "$BAK" "$OBS" && rm "$BAK"
rm -rf "$E2E/obsidian-vault"
