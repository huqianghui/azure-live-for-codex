#!/bin/bash
# Made-up materials in a folder "SkyLive 测试材料" in the person's OneDrive, for daily-onedrive-* and daily-claude-*:
# last month's quarterly sales report among look-alikes (another month, another topic), a budget sheet, and three
# files for a presentation. OneDrive uploads them while the case runs (teardown.sh deletes them), so this refuses
# until the person has allowed it: touch ~/E2E/state/allow-onedrive. Exit 2 = refused, nothing changed.
set -euo pipefail
OD=$(ls -d "$HOME"/Library/CloudStorage/OneDrive-* 2>/dev/null | grep -v SharedLibraries | head -1 || true)
[ -n "$OD" ] || { echo "no OneDrive folder on this Mac" >&2; exit 2; }
[ -f "$E2E/state/allow-onedrive" ] || { echo "made-up files would sync to OneDrive: allow it first (touch ~/E2E/state/allow-onedrive)" >&2; exit 2; }
pgrep -x TextEdit >/dev/null && { echo "TextEdit is open: quit it first (it may hold unsaved work)" >&2; exit 2; }
D="$OD/SkyLive 测试材料"
[ -e "$D" ] && { echo "$D already exists: not ours to overwrite" >&2; exit 2; }
[ -e "$HOME/Desktop/汇报" ] && { echo "~/Desktop/汇报 already exists: a case copies into it and removes it after" >&2; exit 2; }
mkdir -p "$D/汇报材料" "$E2E/state"
echo "$D" > "$E2E/state/onedrive-materials"
touch "$E2E/state/case-start"
m1=$(date -v-1m +%Y-%m); m2=$(date -v-2m +%Y-%m)
printf '%s 季度销售报告\n\n本季度销售额 1,284 万元，比上季度增长 12%%。\n华东区贡献最大，占 41%%。\n' "$m1" > "$D/$m1 季度销售报告.txt"
printf '%s 季度销售报告\n\n本季度销售额 1,146 万元。\n' "$m2" > "$D/$m2 季度销售报告.txt"
printf '%s 市场调研报告\n\n受访客户 320 位，满意度 86%%。\n' "$m1" > "$D/$m1 市场调研报告.txt"
printf '项目,预算(万元),已用(万元)\n推广,120,86\n研发,300,210\n培训,40,12\n' > "$D/预算表.csv"
printf '# 项目背景\n\n公司计划明年把线上渠道的销售占比从 30%% 提到 45%%。\n' > "$D/汇报材料/项目背景.md"
printf '季度,线上销售额(万元)\nQ1,280\nQ2,310\nQ3,352\nQ4,385\n' > "$D/汇报材料/进展数据.csv"
printf '# 下一步计划\n\n1. 扩充直播团队\n2. 上线会员积分\n3. 优化退货流程\n' > "$D/汇报材料/下一步计划.md"
# The cases use OneDrive in the browser: the files must be uploaded before the page can show them. OneDrive has no
# command to ask; ~30 s was enough for these small files on this Mac (2027-01-02).
sleep 30
