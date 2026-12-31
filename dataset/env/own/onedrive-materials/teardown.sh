#!/bin/bash
# Delete the made-up materials (OneDrive then deletes them online), quit TextEdit if the case opened it (setup.sh
# refused to run while it was open), and remove what the case made: a presentation (.pptx newer than the case
# start) and the Desktop folder 汇报 (setup.sh refused to run if the person already had one).
set -uo pipefail
S="$E2E/state/onedrive-materials"
if [ -f "$S" ]; then
  D=$(cat "$S"); case "$D" in *"/SkyLive 测试材料") rm -rf "$D";; esac; rm -f "$S"
  # setup.sh ran only when there was no ~/Desktop/汇报: one there now is the case's.
  rm -rf "$HOME/Desktop/汇报"
fi
pgrep -x TextEdit >/dev/null && { osascript -e 'tell application "TextEdit" to quit saving no' >/dev/null 2>&1; sleep 1; }
if [ -f "$E2E/state/case-start" ]; then
  find "$HOME/Desktop" "$HOME/Downloads" -maxdepth 2 -name "*.pptx" -newer "$E2E/state/case-start" -delete 2>/dev/null
  rm -f "$E2E/state/case-start"
fi
