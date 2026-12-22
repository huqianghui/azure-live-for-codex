"""Summarise S11 results per scenario group: success, model decision time, done time, list read time.

python3 -I spikes/s11-scenarios/summarize.py
"""
import json
import statistics as st
from pathlib import Path

HERE = Path(__file__).parent
GROUPS = [("calc", "计算器多步运算"), ("set", "系统设置导航"), ("fnd", "访达：选中 / 侧栏"), ("web", "Safari 网页"),
          ("txt", "文本编辑：输入"), ("ele", "Electron（本应用）"), ("rte", "路线判断")]


def q(xs, p):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(round(p * (len(xs) - 1))))] if xs else None


def fmt(xs):
    return f"{st.median(xs) / 1000:.2f} s（P90 {(q(xs, 0.9) or 0) / 1000:.2f}）" if xs else "—"


for mode in ["text", "voice"]:
    rows = [json.loads(l) for l in (HERE / f"results-{mode}.jsonl").read_text().splitlines() if l.strip()]
    print(f"\n## {mode}: {sum(r['ok'] for r in rows)}/{len(rows)}")
    print("| 场景 | 成功 | 模型给出决定 | 说完/发出 → 做完 | 读名单 |")
    print("|---|---|---|---|---|")
    for g, name in GROUPS:
        rs = [r for r in rows if r["id"].startswith(g + "-")]
        dec = [r["decideMs"] for r in rs if r.get("decideMs")]
        done = [r["doneMs"] for r in rs if r.get("doneMs")]
        lst = [r["listMs"] for r in rs if r.get("listMs") is not None]
        print(f"| {name} | {sum(r['ok'] for r in rs)}/{len(rs)} | {fmt(dec)} | {fmt(done)} | {st.median(lst):.0f} ms |")
    bad = [r for r in rows if not r["ok"]]
    for r in bad:
        print(f"- fail {r['id']} r{r['round']}: got={r.get('got')} steps={r.get('steps')} refused={r.get('refused')}")
    routes = {}
    for r in rows:
        if r["id"].startswith("rte-"):
            routes.setdefault(r["id"], []).append(r.get("got"))
    for k, v in routes.items():
        print(f"- {k}: {v}")
