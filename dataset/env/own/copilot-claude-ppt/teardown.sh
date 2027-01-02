#!/bin/bash
# The deck the case made (any .pptx on the Desktop or in Downloads newer than case-start) goes to ~/E2E/cleanup
# (kept, not deleted). The two conversations stay in Copilot's and Claude's history (the person's accounts).
set -uo pipefail
if [ -f "$E2E/state/case-start" ]; then
  mkdir -p "$E2E/cleanup/copilot-claude-ppt"
  find "$HOME/Desktop" "$HOME/Downloads" -maxdepth 2 -name "*.pptx" -newer "$E2E/state/case-start" -print0 2>/dev/null | xargs -0 -I{} mv "{}" "$E2E/cleanup/copilot-claude-ppt/" 2>/dev/null
fi
bash "$(cd "$(dirname "$0")" && pwd)/../copilot-app/teardown.sh"
