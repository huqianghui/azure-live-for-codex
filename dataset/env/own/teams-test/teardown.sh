#!/bin/bash
# What a Teams case sent stays in the test tenant's chat (it cannot be taken back from here); only the local state goes.
rm -f "$E2E/state/window-start.txt" "$E2E/state/case-start"
