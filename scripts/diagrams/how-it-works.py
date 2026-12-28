#!/usr/bin/env python3
"""README diagram "Where a sentence goes", in both languages from one layout.

Writes docs/images/how-it-works.svg (Chinese) and how-it-works.en.svg (English). Every model the app calls is named
where it is used. Render to PNG to check: rsvg-convert -w 1400 docs/images/how-it-works.svg -o /tmp/hiw.png
"""
from pathlib import Path
from xml.sax.saxutils import escape as esc

OUT = Path(__file__).resolve().parents[2] / "docs" / "images"

ZH = dict(
    font="PingFang SC, Microsoft YaHei, Noto Sans CJK SC, Segoe UI, Helvetica, Arial, sans-serif",
    title="一句话的去向",
    desc="你说话或打字；GPT-Live 边听边看，自己能答的直接答；要操作应用的交给 Skydive：即时指令不用模型，其余由规划模型一行一行做，做完先过完成检查（决策模型，拿不准再问规划模型）；要读文件、跑命令、跨应用的交给本机 Codex。撤不回的操作先问你。",
    sub="能直接答的马上答；要动手的就地做完，做完先检查；重活交给本机 Codex。撤不回的操作，每一步都先问你。",
    you="你", you1="说话（可随时打断）", you2="或打字", you3="共享窗口 / 桌面",
    live1="实时语音，边听边看", live2="判断这句话该谁做", live3="结果用语音告诉你",
    ans="直接回答", ans_t="约 1 秒开口", ans1="聊天、看着屏幕回答问题",
    sky="Skydive：在应用里做完", sky_t="中位 14 秒",
    chips=["截图+元素", "写一行命令", "安全关", "执行", "看结果", "完成检查"],
    chip_w=[80, 84, 62, 52, 62, 76],
    models=[("规划", "gpt-6.1-terra"), ("完成检查", "jev-latest"), ("演练 / 引导", "gpt-realtime-2.1")],
    sky1="完成检查：决策模型 jev-latest 先判断，拿不准或没做完再问规划模型",
    sky2="“打开 X”“下一页”这类即时指令不用模型，直接做",
    sky3="日历、备忘录、邮件、访达、Excel 有一步到位的快捷动作；从不删除、从不发送",
    cx="Codex：本机的重活", cx_t="1–3 分钟",
    cx1="读代码、跑命令、跨多个应用；沿用你的 ~/.codex 配置、MCP 和线程",
    cx2="模型用 Codex 自己的配置；Skydive 做不完时自动交接，附上截图和当前打开的文件",
    foot="发送、删除、付款、购买、登录：先问你（点“执行”，或说“确认”）；说“取消”或 30 秒不回答就不做。读屏幕、点击、关窗口不再问。密码从不代填。",
)
EN = dict(
    font="Segoe UI, Helvetica, Arial, PingFang SC, sans-serif",
    title="Where a sentence goes",
    desc="You speak or type; GPT-Live listens and watches, and answers what it can by itself; tasks in an app go to Skydive: instant commands use no model, the rest the planner model does line by line, and before done a done check (a decision model, the planner model when unclear); reading files, running commands and work across apps go to Codex on your Mac. Anything that can't be undone asks you first.",
    sub="Answers right away when it can; finishes the job in the app and checks it; heavy work goes to Codex on your Mac. Anything that can't be undone asks first, every step.",
    you="You", you1="Speak (interrupt anytime)", you2="or type", you3="Share a window / desktop",
    live1="Listens and watches live", live2="Decides who should do it", live3="Tells you the result by voice",
    ans="Answers directly", ans_t="speaks in about 1 s", ans1="Chat, and questions about what is on the screen",
    sky="Skydive: done in the app", sky_t="median 14 s",
    chips=["Screen", "One line", "Gate", "Run", "Look", "Done check"],
    chip_w=[66, 76, 52, 46, 52, 92],
    models=[("Plan", "gpt-6.1-terra"), ("Check", "jev-latest"), ("Rehearse/Guide", "gpt-realtime-2.1")],
    sky1="Done check: the decision model jev-latest first, the planner model when unclear",
    sky2="Instant commands (\"open X\", \"next slide\") use no model",
    sky3="One-step shortcuts in Calendar, Notes, Mail, Finder, Excel; never deletes or sends",
    cx="Codex: heavy work on your Mac", cx_t="1–3 min",
    cx1="Reads code, runs commands, works across apps; your ~/.codex config, MCP, threads",
    cx2="Codex's own models; takes over when Skydive can't finish, with a screenshot",
    foot="Send, delete, pay, buy, log in: it asks first (click \"Run\", or say \"confirm\"); \"cancel\" or 30 s with no answer does nothing. Reading, clicking, closing a window: no question. Passwords are never typed.",
)


def chip(x, y, w, label, model=False):
    return f'<rect x="{x}" y="{y}" width="{w}" height="22" rx="11" fill="{"#e6f2fb" if not model else "#eef0f3"}"/><text x="{x + w / 2}" y="{y + 15.5}" font-size="12" font-weight="700" fill="{"#0078d4" if not model else "#4f5b69"}" text-anchor="middle">{esc(label)}</text>'


def svg(L):
    H = 600
    o = []
    a = o.append
    a(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 {H}" width="1200" height="{H}" role="img" font-family="{L["font"]}">')
    a(f'<title>{esc(L["title"])}</title>')
    a(f'<desc>{esc(L["desc"])}</desc>')
    a('<defs><filter id="sh" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#0b2545" flood-opacity="0.10"/></filter>'
      '<marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#8a96a6"/></marker></defs>')
    a(f'<rect width="1200" height="{H}" rx="18" fill="#f6f8fb"/>')
    a(f'<text x="40" y="52" font-size="24" font-weight="800" fill="#18202a">{esc(L["title"])}</text>')
    a(f'<text x="40" y="80" font-size="14" fill="#4f5b69">{esc(L["sub"])}</text>')
    # You
    a('<g filter="url(#sh)"><rect x="40" y="235" width="180" height="150" rx="16" fill="#ffffff"/></g><rect x="40" y="235" width="180" height="6" rx="3" fill="#e08a00"/>')
    a(f'<text x="130" y="281" font-size="20" font-weight="800" fill="#18202a" text-anchor="middle">{esc(L["you"])}</text>')
    for i, k in enumerate(["you1", "you2", "you3"]):
        a(f'<text x="130" y="{311 + 22 * i}" font-size="14" fill="#4f5b69" text-anchor="middle">{esc(L[k])}</text>')
    # Live
    a('<g filter="url(#sh)"><rect x="290" y="215" width="230" height="190" rx="16" fill="#ffffff"/></g><rect x="290" y="215" width="230" height="6" rx="3" fill="#0078d4"/>')
    a('<text x="405" y="260" font-size="19" font-weight="800" fill="#0078d4" text-anchor="middle">Azure GPT-Live</text>')
    for i, k in enumerate(["live1", "live2", "live3"]):
        a(f'<text x="405" y="{290 + 22 * i}" font-size="14" fill="#4f5b69" text-anchor="middle">{esc(L[k])}</text>')
    a(chip(355, 365, 100, "gpt-live-1.2", model=True))
    a('<path d="M220,310 H282" stroke="#8a96a6" stroke-width="2.5" fill="none" marker-end="url(#ar)"/>')
    a('<path d="M520,285 C560,285 560,150 604,150" stroke="#8a96a6" stroke-width="2.5" fill="none" marker-end="url(#ar)"/>')
    a('<path d="M520,310 H604" stroke="#8a96a6" stroke-width="2.5" fill="none" marker-end="url(#ar)"/>')
    a('<path d="M520,335 C560,335 560,480 604,480" stroke="#8a96a6" stroke-width="2.5" fill="none" marker-end="url(#ar)"/>')
    # Direct answer
    a('<g filter="url(#sh)"><rect x="612" y="110" width="548" height="80" rx="14" fill="#ffffff"/></g><rect x="612" y="110" width="6" height="80" rx="3" fill="#0078d4"/>')
    a(f'<text x="636" y="142" font-size="17" font-weight="800" fill="#18202a">{esc(L["ans"])}</text>')
    a(f'<text x="1140" y="142" font-size="14" font-weight="700" fill="#0078d4" text-anchor="end">{esc(L["ans_t"])}</text>')
    a(f'<text x="636" y="170" font-size="14" fill="#4f5b69">{esc(L["ans1"])}</text>')
    a(chip(1040, 155, 100, "gpt-live-1.2", model=True))
    # Skydive
    a('<g filter="url(#sh)"><rect x="612" y="210" width="548" height="200" rx="14" fill="#ffffff"/></g><rect x="612" y="210" width="6" height="200" rx="3" fill="#6d3fd6"/>')
    a(f'<text x="636" y="242" font-size="17" font-weight="800" fill="#18202a">{esc(L["sky"])}</text>')
    a(f'<text x="1140" y="242" font-size="14" font-weight="700" fill="#6d3fd6" text-anchor="end">{esc(L["sky_t"])}</text>')
    x = 636
    a('<g font-size="13" font-weight="700" fill="#6d3fd6">')
    for i, (lab, w) in enumerate(zip(L["chips"], L["chip_w"])):
        gate, check = i == 2, i == 5
        fill = "#fff1e0" if gate else "#e7f6ee" if check else "#f1ecff"
        col = "#b86200" if gate else "#13804c" if check else "#6d3fd6"
        a(f'<rect x="{x}" y="258" width="{w}" height="30" rx="15" fill="{fill}"/><text x="{x + w / 2}" y="278" text-anchor="middle" fill="{col}">{esc(lab)}</text>')
        x += w
        if i < len(L["chips"]) - 1:
            a(f'<text x="{x + 4}" y="278" fill="#8a96a6">→</text>')
            x += 18
    a('</g>')
    # Every model of this route, as labels: name of the job, then the model.
    x = 636
    for job, model in L["models"]:
        w = 24 + 6.7 * len(model) + sum(12 if ord(ch) > 0x2e80 else 6.1 for ch in job)
        a(f'<rect x="{x}" y="302" width="{w:.0f}" height="24" rx="12" fill="#eef0f3"/>')
        a(f'<text x="{x + 10}" y="318.5" font-size="12" fill="#6b7685">{esc(job)} <tspan font-weight="700" fill="#4f5b69">{esc(model)}</tspan></text>')
        x += w + 6
    a(f'<text x="636" y="348" font-size="13.5" fill="#4f5b69">{esc(L["sky1"])}</text>')
    a(f'<text x="636" y="372" font-size="13.5" fill="#4f5b69">{esc(L["sky2"])}</text>')
    a(f'<text x="636" y="396" font-size="13.5" fill="#4f5b69">{esc(L["sky3"])}</text>')
    # Codex
    a('<g filter="url(#sh)"><rect x="612" y="430" width="548" height="100" rx="14" fill="#ffffff"/></g><rect x="612" y="430" width="6" height="100" rx="3" fill="#13804c"/>')
    a(f'<text x="636" y="462" font-size="17" font-weight="800" fill="#18202a">{esc(L["cx"])}</text>')
    a(f'<text x="1140" y="462" font-size="14" font-weight="700" fill="#13804c" text-anchor="end">{esc(L["cx_t"])}</text>')
    a(f'<text x="636" y="490" font-size="13.5" fill="#4f5b69">{esc(L["cx1"])}</text>')
    a(f'<text x="636" y="512" font-size="13.5" fill="#4f5b69">{esc(L["cx2"])}</text>')
    a(f'<text x="40" y="568" font-size="13" fill="#6b7685">{esc(L["foot"])}</text>')
    a('</svg>')
    return "\n".join(o) + "\n"


(OUT / "how-it-works.svg").write_text(svg(ZH), encoding="utf-8")
(OUT / "how-it-works.en.svg").write_text(svg(EN), encoding="utf-8")
print("wrote how-it-works.svg, how-it-works.en.svg")
