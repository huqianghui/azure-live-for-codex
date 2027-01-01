#!/bin/bash
# Settle the router labels marked "unsure" in dataset/router/daily.json by running them (owner, 2027-01-01: "I'm not
# sure either; settle them with real tests"): each sentence's own case once per candidate handler, typed (so a
# misheard word does not decide), the router skipped with ALC_FORCE_HANDLER. The label is the handler that passes,
# the quickest when several do. Needs the Mac free; own cases only (no freefall reset, no Apple apps).
#   dataset/tools/settle-labels.sh > ~/E2E/settle.txt
cd "$(dirname "$0")/../.."
run() { local c=$1; shift; for h in "$@"; do
  out=$(ALC_FORCE_HANDLER=$h timeout 330 node scripts/macos-suite/run.mjs run "$c" --in-my-account --mac-is-free --typed 2>&1 | grep -E "^(PASS|FAIL)|results:" | tr '\n' ' ')
  echo "$(date +%H:%M:%S) $c $h :: $out"; done; }
run daily-obsidian-003-answer-from-note answer planner strong   # daily-r-030
run daily-onedrive-004-open-folder realtime planner             # daily-r-016
run daily-onedrive-001-find-file planner strong                 # daily-r-015
run daily-claudecode-002-checkin planner strong                 # daily-r-035
run daily-claudecode-001-diary planner strong                   # daily-r-034
run daily-claudecode-003-count-checkins planner strong          # daily-r-036
# Not yet: daily-r-002 / -012 (Teams, the test tenant), daily-r-022 / -026 (Claude desktop: no case yet).
echo DONE
