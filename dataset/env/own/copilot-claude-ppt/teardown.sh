#!/bin/bash
# The deck the case made (any .pptx on the Desktop or in Downloads newer than case-start) goes to ~/E2E/cleanup
# (kept, not deleted); if PowerPoint has that deck open it is closed first, unsaved — only that deck, never the
# person's own. PowerPoint's lock file ("~$name.pptx") goes with it. The two conversations stay in Copilot's and
# Claude's history (the person's accounts).
set -uo pipefail
if [ -f "$E2E/state/case-start" ]; then
  mkdir -p "$E2E/cleanup/copilot-claude-ppt"
  while IFS= read -r -d '' f; do
    n=$(basename "$f")
    case "$n" in '~$'*) ;; *) osascript -e 'on run {n}' -e 'if application "Microsoft PowerPoint" is running then tell application "Microsoft PowerPoint" to close (every presentation whose name is n) saving no' -e 'end run' "$n" >/dev/null 2>&1 ;; esac
    mv "$f" "$E2E/cleanup/copilot-claude-ppt/" 2>/dev/null
  done < <(find "$HOME/Desktop" "$HOME/Downloads" -maxdepth 2 -name "*.pptx" -newer "$E2E/state/case-start" -print0 2>/dev/null)
fi
bash "$(cd "$(dirname "$0")" && pwd)/../copilot-app/teardown.sh"
