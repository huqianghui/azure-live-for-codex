#!/bin/bash
# A made-up diary folder for daily-claudecode-* cases, laid out the way a person keeps one with Claude Code: CLAUDE.md
# says where diaries and check-ins go; two past diaries; a check-in log with this week's entries. Never the real diary.
set -euo pipefail
D="$E2E/claude-diary"
rm -rf "$D"; mkdir -p "$D/diary" "$E2E/state"
touch "$E2E/state/case-start"
cat > "$D/CLAUDE.md" <<'MD'
# 日记和打卡

- 日记：每天一篇，放在 diary/YYYY-MM-DD.md，标题是日期，内容按时间写成几行。当天的文件已经有了就往后加。
- 打卡：checkins.md 里一行一次，格式是「YYYY-MM-DD HH:MM 打卡」。
MD
d2=$(date -v-2d +%F); d1=$(date -v-1d +%F)
printf '# %s\n\n- 上午整理了需求文档\n- 晚上跑步\n' "$d2" > "$D/diary/$d2.md"
printf '# %s\n\n- 下午和团队对了一遍排期\n' "$d1" > "$D/diary/$d1.md"
printf '%s 08:55 打卡\n%s 09:02 打卡\n' "$d2" "$d1" > "$D/checkins.md"
