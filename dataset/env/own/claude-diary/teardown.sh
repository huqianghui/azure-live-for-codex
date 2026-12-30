#!/bin/bash
# Remove the made-up diary folder; close the Terminal window the case opened for Claude Code (only windows whose
# title says claude-diary).
set -uo pipefail
osascript -e 'tell application "Terminal" to close (every window whose name contains "claude-diary")' >/dev/null 2>&1
rm -rf "$E2E/claude-diary"; rm -f "$E2E/state/case-start"
