"""Generate the README diagrams as animated SVG:
  docs/images/architecture.svg / .en.svg — the overview: modules and every model (both languages: the README shows it)
  docs/images/scene-*.svg / .en.svg — one complete diagram per scene A–F, every branch (the README opens each one)
  docs/images/routing.svg       — five routes with example sentences; dots move at each route's real speed
  docs/images/how-it-works.svg / .en.svg — the README's diagram, both languages (scripts/diagrams/how-it-works.py)

Every model the app calls is drawn where it is used (owner, 2026-12-28: gpt-realtime and the decision model were missing).

SVG animation (SMIL + CSS) plays inside GitHub's <img>; it stops for prefers-reduced-motion.
White card background so the diagrams read in GitHub light and dark mode.
Run with: python3 -I scripts/make-diagrams.py
"""
import os
from xml.sax.saxutils import escape

FONT = "PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans CJK SC, Segoe UI, Helvetica, Arial, sans-serif"
INK, SOFT, MUTED = "#18202a", "#4f5b69", "#7a8594"
AZ, AZ2, AZS = "#0078d4", "#50e6ff", "#e8f3fc"
CX, CX2, CXS = "#13804c", "#5fd39a", "#eaf8f0"
SK, SK2, SKS = "#6d3fd6", "#b69cff", "#f2edff"
OR, ORS = "#c26a00", "#fff4e2"
TS, TSS = "#b0306a", "#fdebf3"
GRS = "#f2f4f7"
ICONS = {
    "mic": "M12 3.5a3 3 0 013 3v5a3 3 0 01-6 0v-5a3 3 0 013-3zM6 11a6 6 0 0012 0M12 17v3.5",
    "camera": "M3.5 8a2 2 0 012-2h7a2 2 0 012 2v8a2 2 0 01-2 2h-7a2 2 0 01-2-2zM14.5 10.5l6-3v9l-6-3",
    "monitor": "M3.5 5h17v11h-17zM9 20h6M12 16v4",
    "speaker": "M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 010 6M18.5 6.5a7.5 7.5 0 010 11",
    "cursor": "M5 3.5l13 7.2-5.6 1.6 3.4 6.2-2.6 1.4-3.4-6.2L5.5 17.5z",
    "cloud": "M7 18h10a4 4 0 00.6-7.96A6 6 0 006.2 9.1 4.5 4.5 0 007 18z",
    "chip": "M7 7h10v10H7zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4",
    "terminal": "M3.5 5h17v14h-17zM7 10l3 2-3 2M12 15h5",
    "shield": "M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z",
    "bolt": "M13 3L5 13h6l-1 8 8-10h-6z",
    "chat": "M4 5h16v11H9l-5 4z",
    "list": "M8 7h12M8 12h12M8 17h12M4 7h.01M4 12h.01M4 17h.01",
}


def width_of(s, size):
    w = 0.0
    for ch in s:
        w += size * (1.0 if ord(ch) > 0x2E80 else 0.58)
    return w


class Svg:
    def __init__(self, w, h, title, desc):
        self.w, self.h, self.p = w, h, []
        self.p.append(f"<title>{escape(title)}</title><desc>{escape(desc)}</desc>")
        self.p.append(
            "<style>"
            ".flow{stroke-dasharray:7 7;animation:flow 1.1s linear infinite}"
            ".slow{animation-duration:2.6s}"
            ".pulse{animation:pulse 2.4s ease-in-out infinite;transform-box:fill-box;transform-origin:center}"
            "@keyframes flow{to{stroke-dashoffset:-28}}"
            "@keyframes pulse{0%,100%{opacity:.55;transform:scale(1)}50%{opacity:1;transform:scale(1.12)}}"
            "@media (prefers-reduced-motion:reduce){.flow,.pulse{animation:none}.dot{display:none}}"
            "</style>"
        )
        self.p.append("<defs>")
        for name, (a, b) in {"gaz": (AZ, AZ2), "gcx": (CX, CX2), "gsk": (SK, SK2), "gor": (OR, "#ffb84d"), "gts": (TS, "#f08cb8"), "ggr": (MUTED, "#c3cad4")}.items():
            self.p.append(f'<linearGradient id="{name}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>')
        self.p.append('<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#f4f8fc"/></linearGradient>')
        self.p.append('<filter id="sh" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#0b2545" flood-opacity="0.10"/></filter>')
        for name, c in {"maz": AZ, "mcx": CX, "msk": SK, "mor": OR, "mgr": MUTED, "mts": TS}.items():
            self.p.append(f'<marker id="{name}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{c}"/></marker>')
        self.p.append("</defs>")
        self.p.append(f'<rect width="{w}" height="{h}" rx="18" fill="url(#bg)"/>')

    def text(self, x, y, s, size: float = 14, color=INK, weight=400, anchor="start"):
        self.p.append(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{color}" text-anchor="{anchor}" font-family="{FONT}">{escape(s)}</text>')

    def icon(self, name, x, y, size, color, bg=None):
        if bg:
            self.p.append(f'<circle cx="{x + size / 2}" cy="{y + size / 2}" r="{size * 0.78}" fill="{bg}"/>')
        k = size / 24
        self.p.append(f'<path d="{ICONS[name]}" transform="translate({x},{y}) scale({k})" fill="none" stroke="{color}" stroke-width="{1.9 / k * k}" stroke-linecap="round" stroke-linejoin="round"/>')

    def card(self, x, y, w, h, title, grad, icon=None, sub=None):
        self.p.append(f'<g filter="url(#sh)"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="16" fill="#ffffff"/></g>')
        self.p.append(f'<path d="M{x},{y + 16} a16,16 0 0 1 16,-16 h{w - 32} a16,16 0 0 1 16,16 v28 h-{w} z" fill="url(#{grad})"/>')
        tx = x + 16
        if icon:
            self.icon(icon, x + 14, y + 10, 24, "#ffffff")
            tx = x + 48
        self.text(tx, y + 29, title, 16, "#ffffff", 700)
        if sub:
            self.text(x + w - 14, y + 29, sub, 12, "#ffffff", 500, "end")

    def block(self, x, y, w, h, title, lines, color, soft, icon=None):
        self.p.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{soft}" stroke="{color}" stroke-opacity="0.45"/>')
        tx = x + 14
        if icon:
            self.icon(icon, x + 12, y + 12, 20, color)
            tx = x + 40
        self.text(tx, y + 28, title, 15, color, 700)
        for i, s in enumerate(lines):
            self.text(x + 14, y + 52 + i * 20, s, 13, SOFT)

    def badge(self, x, y, n, color):
        self.p.append(f'<circle class="pulse" cx="{x}" cy="{y}" r="15" fill="{color}" opacity="0.18"/>')
        self.p.append(f'<circle cx="{x}" cy="{y}" r="11" fill="{color}"/>')
        self.text(x, y + 4.5, n, 13, "#ffffff", 700, "middle")

    def wire(self, d, color, marker, both=False, slow=False):
        cls = "flow slow" if slow else "flow"
        ms = f' marker-start="url(#{marker})"' if both else ""
        self.p.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-opacity="0.25" stroke-width="5" stroke-linecap="round"/>')
        self.p.append(f'<path class="{cls}" d="{d}" fill="none" stroke="{color}" stroke-width="2" marker-end="url(#{marker})"{ms}/>')

    def dot(self, d, color, cycle, start, end, r=6, reverse=False):
        """A packet travelling along d during [start, end] of a repeating cycle (seconds)."""
        a, b = start / cycle, end / cycle
        kp = "1;1;0;0" if reverse else "0;0;1;1"
        self.p.append(
            f'<circle class="dot" r="{r}" fill="{color}" stroke="#ffffff" stroke-width="2">'
            f'<animateMotion dur="{cycle}s" repeatCount="indefinite" path="{d}" keyPoints="{kp}" keyTimes="0;{a:.3f};{b:.3f};1" calcMode="linear"/>'
            f'<animate attributeName="opacity" dur="{cycle}s" repeatCount="indefinite" values="0;0;1;1;0;0" keyTimes="0;{max(a - 0.001, 0):.3f};{a:.3f};{b:.3f};{min(b + 0.001, 1):.3f};1"/>'
            "</circle>"
        )

    def chip(self, x, y, s, color, soft, size: float = 13, h: float = 34):
        w = width_of(s, size) + 26
        self.p.append(f'<rect x="{x}" y="{y}" width="{w:.0f}" height="{h}" rx="{h / 2}" fill="{soft}" stroke="{color}" stroke-opacity="0.5"/>')
        self.text(x + 13, y + h / 2 + size * 0.38, s, size, INK, 600)
        return x + w

    def save(self, path):
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" width="{self.w}" height="{self.h}" role="img">\n' + "\n".join(self.p) + "\n</svg>\n"
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, "w", encoding="utf-8").write(svg)
        print("wrote", path)


def routing():
    g = Svg(1200, 1190, "一句话进来之后走哪条路",
            "五条路线：Live 直接回答约 1 秒；即时指令约 0.3 秒，不用模型；Skydive 规划循环中位 14 秒，做完先检查；交给 Codex 1–3 分钟；演练和引导用 gpt-realtime-2.1 约 2 秒。")
    g.text(40, 50, "你说一句话，应用走哪条路", 24, INK, 800)
    g.text(40, 76, "每条路线下面的小光点按真实速度在跑：越快的路线跑得越快；右上角写着这条路用的模型", 14, SOFT)

    x = 40
    x = g.chip(x, 100, "你说了一句话", OR, ORS) + 16
    g.wire(f"M{x - 14},117 H{x + 4}", MUTED, "mgr")
    x = g.chip(x + 10, 100, "gpt-live-1.2 实时转写，边听边看", AZ, AZS) + 16
    g.wire(f"M{x - 14},117 H{x + 4}", MUTED, "mgr")
    g.chip(x + 10, 100, "按下面五种情况分流", AZ, AZS)

    lanes = [
        ("A", "Live 直接回答", "不经过应用的模型", AZ, AZS, "gaz", "chat", "gpt-live-1.2",
         "“画面里这个报错是什么意思？”",
         ["Live 听懂", "看共享画面", "直接用语音回答"], "约 1 秒", 1.2,
         "闲聊、解释概念、读画面上能看清的内容"),
        ("B", "即时指令", "整句是固定说法", OR, ORS, "gor", "bolt", "不用模型",
         "“打开日历”“下一页”",
         ["应用认出整句", "直接执行", "Live 一句话确认"], "约 0.3 秒", 0.5,
         "打开应用、翻页、滚动、缩放、撤销等；在 Skydive 里、开了快速操作时"),
        ("C", "Skydive 规划循环", "在当前应用里一步一步做", SK, SKS, "gsk", "cursor", "gpt-6.1-terra · jev-latest",
         "“在 A1 输入客户，B1 输入金额……”",
         ["截图+元素", "terra 写一行", "安全关 → 执行", "看结果", "完成检查"], "中位 14 秒", 5.0,
         "完成检查：决策模型 jev-latest 先判断，拿不准再问 terra；没做完就回去补，最多两次"),
        ("D", "交给 Codex", "读代码、跑命令、跨应用", CX, CXS, "gcx", "terminal", "Codex 自己配置的模型",
         "“帮我检查当前项目，先不要改代码”",
         ["Live 委托 / Skydive 交接", "应用拼出任务 + 截图", "Codex 执行", "Live 说出结论"], "1–3 分钟", 7.0,
         "中途插话并入同一任务；说“停”就取消（已做的不回滚）"),
        ("E", "演练 / 引导", "只说、只标出，不动手", MUTED, GRS, "ggr", "list", "gpt-realtime-2.1",
         "“演练：把这个文件夹按类型排”",
         ["读辅助功能名单", "给出一步操作", "说出来 / 在屏幕上标出"], "约 2 秒", 2.2,
         "关掉规划循环时，单步静默操作也走这条路"),
    ]
    marks = {AZ: "maz", CX: "mcx", SK: "msk", OR: "mor", TS: "mts", MUTED: "mgr"}
    top = 160
    lane_h = 168
    bus_x = 40
    g.wire(f"M{bus_x + 20},134 V{top + 4 * lane_h + 70}", MUTED, "mgr")
    for i, (key, name, tag, c, soft, grad, ic, model, example, steps, latency, secs, note) in enumerate(lanes):
        y = top + i * lane_h
        g.p.append(f'<g filter="url(#sh)"><rect x="80" y="{y}" width="1090" height="{lane_h - 20}" rx="16" fill="#ffffff"/></g>')
        g.p.append(f'<rect x="80" y="{y}" width="10" height="{lane_h - 20}" rx="5" fill="url(#{grad})"/>')
        g.wire(f"M{bus_x + 20},{y + 40} H80", c, marks[c])
        g.icon(ic, 106, y + 18, 26, c, soft)
        g.text(150, y + 30, f"{key}. {name}", 18, c, 800)
        g.text(150, y + 52, tag, 13, MUTED)
        bw = width_of(example, 14) + 30
        g.p.append(f'<rect x="430" y="{y + 14}" width="{bw:.0f}" height="38" rx="19" fill="{soft}"/>')
        g.text(445, y + 39, example, 14, INK, 600)
        lw = width_of(latency, 15) + 30
        g.p.append(f'<rect x="{1150 - lw:.0f}" y="{y + 14}" width="{lw:.0f}" height="38" rx="19" fill="url(#{grad})"/>')
        g.text(1150 - lw / 2, y + 39, latency, 15, "#ffffff", 800, "middle")
        g.text(1150, y + 76, f"模型：{model}", 12.5, c, 700, "end")
        sx = 106
        sy = y + 72
        xs = []
        for j, s in enumerate(steps):
            nx = g.chip(sx, sy, s, c, soft)
            xs.append((sx, nx))
            if j < len(steps) - 1:
                g.wire(f"M{nx + 4},{sy + 17} H{nx + 28}", c, marks[c])
            sx = nx + 34
        ty = sy + 44
        path = f"M{xs[0][0] + 8},{ty} H{xs[-1][1] - 8}"
        g.p.append(f'<path d="{path}" stroke="{c}" stroke-opacity="0.18" stroke-width="4" stroke-linecap="round" fill="none"/>')
        g.dot(path, c, secs + 0.8, 0.0, secs, r=6)
        g.text(106, y + 136, note, 13, SOFT)

    gy = top + 5 * lane_h + 4
    g.p.append(f'<g filter="url(#sh)"><rect x="40" y="{gy}" width="1130" height="148" rx="16" fill="#ffffff"/></g>')
    g.icon("shield", 58, gy + 16, 24, AZ, AZS)
    g.text(96, gy + 34, "任何一条路都适用的保护", 17, INK, 800)
    rails = [
        ("撤不回的操作", "发送、删除、付款、提交、关闭：先问你，30 秒不确认就取消"),
        ("桌面正被别的代理占用", "Skydive 不开始，胶囊上写明是谁占着"),
        ("共享的画面是黑的", "提醒你，并告诉 Live 看不到，不许它猜"),
        ("Azure 限流（429）", "提示“请 N 秒后再试”"),
        ("想马上停下", "连按两次 Esc、点停止键，或再按 Control+Space"),
        ("密码", "从不代填；密码框不读也不输入"),
    ]
    for i, (a, b) in enumerate(rails):
        col, row = i % 2, i // 2
        x0 = 64 + col * 560
        y0 = gy + 66 + row * 28
        g.p.append(f'<circle cx="{x0}" cy="{y0 - 5}" r="4" fill="{AZ}"/>')
        g.text(x0 + 14, y0, a, 13.5, INK, 700)
        g.text(x0 + 14 + width_of(a, 13.5) + 12, y0, b, 13.5, SOFT)
    g.save("docs/images/routing.svg")



# ---- the overview and one diagram per scene (owner, 2026-12-28: one dense picture was hard to read) -----------------

MARK = {AZ: "maz", CX: "mcx", SK: "msk", OR: "mor", TS: "mts", MUTED: "mgr"}


def node(g, x, y, w, h, title, lines, c, soft, model=None, icon=None):
    """A box: title, short lines, and the model it calls as a label at the bottom."""
    g.p.append(f'<g filter="url(#sh)"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="#ffffff"/></g>')
    g.p.append(f'<rect x="{x}" y="{y}" width="{w}" height="6" rx="3" fill="{c}"/>')
    tx = x + 14
    if icon:
        g.icon(icon, x + 12, y + 16, 20, c)
        tx = x + 40
    g.text(tx, y + 32, title, 15, c, 800)
    for i, ln in enumerate(lines):
        g.text(x + 14, y + 56 + i * 20, ln, 12.5, SOFT)
    if model:
        mw = width_of(model, 12) + 22
        g.p.append(f'<rect x="{x + 14}" y="{y + h - 32}" width="{mw:.0f}" height="22" rx="11" fill="{soft}" stroke="{c}" stroke-opacity="0.45"/>')
        g.text(x + 25, y + h - 16.5, model, 12, c, 700)


def arrow(g, d, c, label=None, lx=0, ly=0, dashed=False):
    if dashed:
        g.p.append(f'<path d="{d}" fill="none" stroke="{c}" stroke-width="1.8" stroke-dasharray="5 5" marker-end="url(#{MARK[c]})"/>')
    else:
        g.wire(d, c, MARK[c])
    if label:
        w = width_of(label, 12) + 16
        g.p.append(f'<rect x="{lx - w / 2:.0f}" y="{ly - 14}" width="{w:.0f}" height="20" rx="10" fill="#ffffff" stroke="{c}" stroke-opacity="0.35"/>')
        g.text(lx, ly + 0.5, label, 12, c, 700, "middle")


def notes(g, y, title, items, c=AZ):
    g.p.append(f'<g filter="url(#sh)"><rect x="40" y="{y}" width="1120" height="{48 + 26 * len(items)}" rx="14" fill="#ffffff"/></g>')
    g.text(60, y + 30, title, 15, INK, 800)
    for i, it in enumerate(items):
        g.p.append(f'<circle cx="66" cy="{y + 55 + 26 * i}" r="4" fill="{c}"/>')
        g.text(80, y + 60 + 26 * i, it, 13, SOFT)


def branches(g, y, title, items, cols=4):
    """Every branch of the scene: condition → what happens. Returns the y below the grid."""
    rows = (len(items) + cols - 1) // cols
    h = 52 + rows * 84
    g.p.append(f'<g filter="url(#sh)"><rect x="40" y="{y}" width="1120" height="{h}" rx="14" fill="#ffffff"/></g>')
    g.text(60, y + 30, title, 15, INK, 800)
    w = (1080 - (cols - 1) * 12) / cols
    for i, (cond, outc, c) in enumerate(items):
        r, k = divmod(i, cols)
        x0 = 60 + k * (w + 12)
        y0 = y + 46 + r * 84
        soft = {AZ: AZS, CX: CXS, SK: SKS, OR: ORS, TS: TSS, MUTED: GRS}[c]
        g.p.append(f'<rect x="{x0:.0f}" y="{y0}" width="{w:.0f}" height="72" rx="10" fill="{soft}" stroke="{c}" stroke-opacity="0.35"/>')
        g.text(x0 + 12, y0 + 24, cond, 13, c, 800)
        for j, ln in enumerate(outc.split("\n")):
            g.text(x0 + 12, y0 + 45 + j * 18, ln, 12, SOFT)
    return y + h + 20


def fit(g, h):
    """Set the picture's height once its content is laid out."""
    g.h = h
    g.p = [x.replace(f'height="{x.split("height=")[1].split(chr(34))[1]}" rx="18" fill="url(#bg)"', f'height="{h}" rx="18" fill="url(#bg)"') if 'fill="url(#bg)"' in x else x for x in g.p]


def notes_h(items):
    return 48 + 26 * len(items) + 20


def header(g, title, sub):
    g.text(40, 50, title, 24, INK, 800)
    g.text(40, 76, sub, 14, SOFT)


OVERVIEW = {
    "zh": dict(out="docs/images/architecture.svg", title="Azure Live for Codex 总览", desc="模块和模型的总览；每个场景另有一张图（docs/ARCHITECTURE.md）。",
               h1="Azure Live for Codex 总览", sub="你和它说话；它直接回答，或在你的应用里做完，或交给本机 Codex。每个场景的细节见下面 A–F 各自的图",
               you="你", you_l=["说话、打字", "共享窗口 / 桌面", "听回答"],
               call="实时通话", call_l=["声音和画面 → WebRTC"],
               hub="调度中枢", hub_l=["拼出任务、插话、停止", "撤不回的先问你"],
               sky="Skydive", sky_l=["即时指令、规划循环", "完成检查"],
               helper="执行器 alc-input", helper_l=["在你的应用里点击、输入", "审过的 AppleScript"],
               apps="你的应用", apps_l=["日历、邮件、访达", "Safari、Excel……"],
               azure="Azure OpenAI（你的资源）", ts="TypeSafe（可选）", codex="Codex（本机）",
               m_live=("gpt-live-1.2", "语音、看画面、直接回答"), m_plan=("gpt-6.1-terra", "规划：一行一行写操作"),
               m_rt=("gpt-realtime-2.1", "演练、引导：单步"), m_jev=("jev-latest", "决策模型：做完了吗"),
               m_cx=("codex app-server", "重活：代码、命令、跨应用"),
               scenes=["A 语音对话", "B 交给 Codex", "C 规划循环", "D 完成检查", "E 什么时候问你", "F 演练 / 引导"]),
    "en": dict(out="docs/images/architecture.en.svg", title="Azure Live for Codex overview", desc="The modules and models; each scene has its own diagram (docs/ARCHITECTURE.md).",
               h1="Azure Live for Codex at a glance", sub="You talk to it; it answers, finishes the job in your app, or hands it to Codex on your Mac. Scenes A–F each have their own diagram",
               you="You", you_l=["speak, type", "share a window / desktop", "hear the answer"],
               call="Live call", call_l=["voice and screen → WebRTC"],
               hub="Hub", hub_l=["builds tasks, follow-ups, stop", "asks before what can't be undone"],
               sky="Skydive", sky_l=["instant commands, planner loop", "done check"],
               helper="alc-input helper", helper_l=["clicks and types in your apps", "vetted AppleScript"],
               apps="Your apps", apps_l=["Calendar, Mail, Finder", "Safari, Excel, …"],
               azure="Azure OpenAI (your resource)", ts="TypeSafe (optional)", codex="Codex (your Mac)",
               m_live=("gpt-live-1.2", "voice, screen, answers"), m_plan=("gpt-6.1-terra", "planner: one line at a time"),
               m_rt=("gpt-realtime-2.1", "Rehearse, Guide: one step"), m_jev=("jev-latest", "decision model: done?"),
               m_cx=("codex app-server", "heavy work: code, commands"),
               scenes=["A Voice", "B Hand to Codex", "C Planner loop", "D Done check", "E When it asks", "F Rehearse / Guide"]),
}


def overview(lang):
    T = OVERVIEW[lang]
    g = Svg(1200, 700, T["title"], T["desc"])
    header(g, T["h1"], T["sub"])
    node(g, 40, 120, 200, 130, T["you"], T["you_l"], OR, ORS, icon="chat")
    node(g, 40, 470, 200, 120, T["apps"], T["apps_l"], OR, ORS, icon="cursor")
    # the app
    g.card(290, 100, 470, 520, "Azure Live for Codex", "gaz", "chip")
    node(g, 312, 160, 205, 96, T["call"], T["call_l"], AZ, AZS, icon="mic")
    node(g, 533, 160, 205, 96, T["hub"], T["hub_l"], AZ, AZS, icon="list")
    node(g, 312, 290, 426, 120, T["sky"], T["sky_l"], SK, SKS, icon="cursor")
    node(g, 312, 444, 426, 110, T["helper"], T["helper_l"], SK, SKS, icon="bolt")
    # models
    g.card(810, 100, 350, 300, T["azure"], "gaz", "cloud")
    for i, ((m, d), c, soft) in enumerate([(T["m_live"], AZ, AZS), (T["m_plan"], SK, SKS), (T["m_rt"], MUTED, GRS)]):
        y = 158 + i * 78
        g.p.append(f'<rect x="830" y="{y}" width="310" height="64" rx="12" fill="{soft}" stroke="{c}" stroke-opacity="0.45"/>')
        g.text(846, y + 26, m, 15, c, 800)
        g.text(846, y + 48, d, 12.5, SOFT)
    g.card(810, 414, 350, 100, T["ts"], "gts", "shield")
    g.p.append(f'<rect x="830" y="458" width="310" height="44" rx="12" fill="{TSS}" stroke="{TS}" stroke-opacity="0.45"/>')
    g.text(846, 485, f"{T['m_jev'][0]} · {T['m_jev'][1]}", 13, TS, 700)
    g.card(810, 528, 350, 92, T["codex"], "gcx", "terminal")
    g.p.append(f'<rect x="830" y="572" width="310" height="38" rx="12" fill="{CXS}" stroke="{CX}" stroke-opacity="0.45"/>')
    g.text(846, 596, f"{T['m_cx'][0]} · {T['m_cx'][1]}", 13, CX, 700)
    # links
    arrow(g, "M240,200 H312", OR)
    arrow(g, "M760,200 H830", AZ)  # call ↔ live (drawn through the hub column for clarity)
    arrow(g, "M625,256 V290", SK)
    arrow(g, "M738,330 H830 V270", SK)
    arrow(g, "M738,380 H790 V480 H830", TS)
    arrow(g, "M738,400 H800 V588 H830", CX)
    arrow(g, "M525,554 V600 H140 V590", SK)
    arrow(g, "M738,360 H770 V350 H830", MUTED, dashed=True)
    # scene index
    x = 40
    for i, sc in enumerate(T["scenes"]):
        x = g.chip(x, 646, sc, [AZ, CX, SK, TS, OR, MUTED][i], [AZS, CXS, SKS, TSS, ORS, GRS][i], 13) + 10
    g.save(T["out"])


LANG = "zh"


def t(zh, en):
    return zh if LANG == "zh" else en


def out(name):
    return f"docs/images/{name}.svg" if LANG == "zh" else f"docs/images/{name}.en.svg"


def scene_voice():
    g = Svg(1200, 540, t("场景 A：语音对话", "Scene A: voice"), t("说话和共享画面直连 gpt-live-1.2，能答的约 1 秒开口。", "Voice and screen go straight to gpt-live-1.2, which answers within about a second."))
    header(g, t("A. 语音对话：直接回答", "A. Voice: answered directly"), t("声音和画面直接连到 Azure；能答的问题不经过任何别的模型，约 1 秒开口", "Voice and screen go straight to Azure; what it can answer goes through no other model, in about a second"))
    node(g, 40, 120, 230, 150, t("你", "You"), [t("说话（随时打断）", "speak (interrupt any time)"), t("共享窗口 / 桌面 / 摄像头", "share a window / desktop / camera"), t("或打字", "or type")], OR, ORS, icon="mic")
    node(g, 330, 120, 250, 150, t("实时通话（窗口进程）", "Live call (window)"), [t("WebRTC：麦克风 + 固定", "WebRTC: microphone and a"), t("1280×800 画面", "fixed 1280×800 frame"), t("画面全黑会提醒你", "warns when it is all black")], AZ, AZS, icon="monitor")
    node(g, 640, 120, 250, 150, "gpt-live-1.2", [t("边听、边说、边看", "listens, speaks, watches"), t("自己能答的直接答", "answers what it can"), t("要动手的委托出去（B、C）", "delegates the rest (B, C)")], AZ, AZS, model=t("Azure · 全双工", "Azure · full duplex"), icon="chat")
    node(g, 950, 120, 210, 150, t("扬声器", "Speaker"), [t("回答约 1 秒开口", "answer within ~1 s"), t("说“停”或点 ✋ 打断", "\"stop\" or ✋ interrupts")], OR, ORS, icon="speaker")
    arrow(g, "M270,195 H330", OR)
    arrow(g, "M580,195 H640", AZ)
    arrow(g, "M890,195 H950", AZ)
    y = branches(g, 300, t("所有分支", "Every branch"), [
        (t("能直接答", "It can answer"), t("Live 约 1 秒开口\n不经过别的模型", "Live speaks within ~1 s\nno other model"), AZ),
        (t("要读文件、跑命令", "Files or commands"), t("委托给应用 → B 交给 Codex", "delegated → B (Codex)"), CX),
        (t("要在应用里动手", "Work in an app"), t("Skydive 开着时 → C 规划循环", "with Skydive on → C (planner)"), SK),
        (t("你打断（✋ / Esc 两次）", "You interrupt (✋ / Esc ×2)"), t("Live 立刻停下\n后台任务继续做", "Live stops at once\nbackground work goes on"), OR),
        (t("静音", "Mute"), t("发静音音轨，会话保持\n（没有音频 15 秒会过期）", "a silent track keeps it alive\n(no audio: expires in 15 s)"), AZ),
        (t("画面全黑 / 看不清", "Screen black / unreadable"), t("提醒你；Live 说看不到\n不猜文字和数字", "you are told; Live says so\nnever guesses text"), OR),
        (t("挂断（✕）", "Hang up (✕)"), t("立刻结束\n连接中挂断也一样", "ends at once\neven while connecting"), AZ),
        (t("网络断开", "Network drops"), t("6 秒内恢复就继续\n20 秒没连上自动结束", "back within 6 s: goes on\nnot connected in 20 s: ends"), MUTED),
    ])
    voice_notes = [
        t("密钥只在主进程：窗口进程只管 SDP 和音视频，会话由主进程向 Azure 创建（GPT-Live 没有临时密钥）。", "The key stays in the main process: the window only handles SDP and media; the main process creates the session (GPT-Live has no ephemeral keys)."),
        t("会话靠输入音频推进：没有音频包约 15 秒就过期，所以静音时也一直发一条静音音轨。", "The session runs on input audio: with no audio it expires after ~15 s, so a silent track is sent while muted."),
        t("打断：✋ 或连按两次 Esc 让 Live 立刻停下，不影响后台任务；1.2 秒内再打断，声音也会回来。", "Interrupt: ✋ or Esc twice stops Live at once, background tasks go on; a second interrupt no longer mutes for good."),
        t("连接中挂断立刻生效；建好会话却 20 秒没连通，自动结束，不留一个没声音的通话。", "Hanging up while connecting ends the call at once; media not connected in 20 s ends it too."),
        t("要读文件、跑命令、在应用里动手：Live 委托给应用 → B（交给 Codex）或 C（Skydive）。", "Files, commands, work in an app: Live delegates to the app → B (Codex) or C (Skydive)."),
    ]
    notes(g, y, t("这条路的要点", "What matters on this route"), voice_notes)
    fit(g, y + notes_h(voice_notes))
    g.save(out("scene-voice"))


def scene_codex():
    g = Svg(1200, 610, t("场景 B：交给 Codex", "Scene B: hand to Codex"), t("Live 委托，应用拼出任务交给本机 codex app-server，结论压缩后由 Live 说出。", "Live delegates, the app builds the task for codex app-server on your Mac, and Live says the result."))
    header(g, t("B. 交给 Codex：本机的重活", "B. Hand to Codex: heavy work on your Mac"), t("读代码、跑命令、跨应用；Codex 用你 ~/.codex 的配置、MCP 和线程，结论交回 Live 说给你", "Code, commands, work across apps; Codex uses your ~/.codex config, MCP and threads, and Live tells you the result"))
    node(g, 40, 120, 210, 160, "gpt-live-1.2", [t("判断要交出去", "decides to hand it over"), t("发 delegation.created", "sends delegation.created"), t("（只有 id，没有文字）", "(an id only, no text)")], AZ, AZS, icon="chat")
    node(g, 290, 120, 250, 160, t("调度中枢（主进程）", "Hub (main process)"), [t("取 Live 还没答过的话", "takes what Live has not answered"), t("附上共享画面的截图", "adds a screenshot of the share"), t("撤不回的先问你（E）", "asks first if it can't be undone (E)")], AZ, AZS, icon="list")
    node(g, 580, 120, 260, 160, "codex app-server", [t("turn/start，沙盒按设置", "turn/start, sandbox from Settings"), t("只读 / 工作目录 / 完全访问", "read-only / folder / full access"), t("插话 steer，说停 interrupt", "follow-ups steer, \"stop\" interrupts")], CX, CXS, model=t("Codex 自己的模型", "Codex's own models"), icon="terminal")
    node(g, 880, 120, 280, 160, t("结论交回 Live", "Result back to Live"), [t("压缩到 500 token 以内", "cut to 500 tokens"), t("Live 用语音说出", "Live says it"), t("完整内容在任务卡片里", "the full text is in the task card")], AZ, AZS, icon="speaker")
    arrow(g, "M250,200 H290", AZ)
    arrow(g, "M540,200 H580", CX)
    arrow(g, "M840,200 H880", CX)
    node(g, 580, 320, 260, 110, t("Computer Use / 命令审批", "Computer Use / approvals"), [t("读屏幕：永远不问", "reading the screen: never asks"), t("危险请求里的操作才问（E）", "asks only in a risky request (E)")], CX, CXS, icon="cursor")
    arrow(g, "M710,280 V320", CX)
    y = branches(g, 460, t("所有分支", "Every branch"), [
        (t("撤不回的请求", "Can't be undone"), t("发送、删除、付款、登录：\n先在胶囊上问你（E）", "send, delete, pay, log in:\nasked on the capsule first (E)"), OR),
        (t("中途插话", "A follow-up"), t("turn/steer\n并进同一个任务", "turn/steer\njoins the same task"), CX),
        (t("说“停”", "\"Stop\""), t("turn/interrupt\n已做的不回滚", "turn/interrupt\nwhat is done stays done"), CX),
        (t("Codex 要审批", "Codex asks approval"), t("读屏幕放行；危险请求才问\n完全访问：命令不问", "reads pass; risky ones ask\nFull access: commands don't"), CX),
        (t("Codex 停下等确认", "Codex stops to confirm"), t("真的提问才弹胶囊\n你的答复交回 Codex", "only a real question asks\nyour answer goes back"), OR),
        (t("超过 1 分钟", "Over a minute"), t("Live 提醒还在做\n可以说“取消”", "Live says it is still working\n\"cancel\" stops it"), AZ),
        (t("重复的委托", "A repeated delegation"), t("没有新的话\n并入正在跑的任务", "no new words\njoins the running task"), AZ),
        (t("app-server 崩溃", "app-server crashes"), t("自动重启\n下一个任务照常", "restarts by itself\nthe next task runs"), MUTED),
    ])
    codex_notes = [
        t("请求只取 Live 还没回答过的话：之前的闲聊只作为“最近的对话”附上，不再拼进请求。", "The request is only what Live has not answered: earlier small talk goes along as context, not as the request."),
        t("Skydive 交接过来时，也允许写前台文件所在的项目；设成“完全访问”后，命令和改文件都不再审批。", "A hand-off from Skydive may also write in the project of the file in front; with Full access, commands and file changes need no approval."),
        t("Codex 只汇报“已存草稿、未发送”时不算在问你；只有真正的提问，或你要发送时它停下没发，才弹确认。", "Codex reporting \"saved as a draft, not sent\" is not a question; only a real question, or a send it stopped short of, asks you."),
    ]
    notes(g, y, t("这条路的要点", "What matters on this route"), codex_notes, CX)
    fit(g, y + notes_h(codex_notes))
    g.save(out("scene-codex"))


def scene_skydive():
    g = Svg(1200, 710, t("场景 C：Skydive 规划循环", "Scene C: the Skydive planner loop"), t("即时指令不用模型；其余由规划模型每看一次屏幕写一行，过安全关后执行，看结果再写下一行。", "Instant commands use no model; otherwise the planner writes one line per look at the screen, runs it past the gate, and looks again."))
    header(g, t("C. Skydive：在你的应用里做完", "C. Skydive: done in your app"), t("先看是不是即时指令；不是的话，规划模型每看一次屏幕写一行，过安全关执行，看结果再写下一行", "First: an instant command? If not, the planner writes one line per look at the screen, runs it past the gate, and looks again"))
    node(g, 40, 120, 200, 130, t("你的请求", "Your request"), [t("说的或打的一句话", "said or typed"), t("“在 A1 输入客户……”", "\"Put Customer in A1 …\"")], OR, ORS, icon="chat")
    node(g, 290, 120, 240, 130, t("即时指令？", "Instant command?"), [t("“打开 X”“下一页”“放大”", "\"open X\", \"next slide\""), t("是：直接做，约 0.3 秒", "yes: done in ~0.3 s")], OR, ORS, model=t("不用模型", "no model"), icon="bolt")
    g.card(580, 100, 580, 380, t("规划循环（src/main/planner）", "Planner loop (src/main/planner)"), "gsk", "cursor")
    node(g, 600, 160, 170, 130, t("看", "Look"), [t("目标窗口截图", "the window's screenshot"), t("编号的界面元素", "numbered elements"), t("屏幕文字、菜单", "text on screen, menus")], SK, SKS)
    node(g, 790, 160, 170, 130, t("写一行", "Write a line"), [t("click / type / key", "click / type / key"), t("或一行快捷动作", "or one shortcut action")], SK, SKS, model="gpt-6.1-terra")
    node(g, 980, 160, 160, 130, t("安全关", "Gate"), [t("这一行能撤回吗", "can it be undone?"), t("不能：先问你（E）", "no: asks you (E)"), t("密码框：拒绝", "password field: refused")], OR, ORS)
    node(g, 980, 320, 160, 130, t("执行", "Run"), [t("alc-input 按元素", "alc-input, by element"), t("点击、输入", "clicks and types"), t("后台不抢前台", "stays in the background")], SK, SKS)
    node(g, 790, 320, 170, 130, t("等稳定、看结果", "Settle, then look"), [t("界面不再变化", "until the window is still"), t("没加载完就等", "waits while it loads")], SK, SKS)
    node(g, 600, 320, 170, 130, t("写 done", "Write done"), [t("先过完成检查（D）", "the done check first (D)")], TS, TSS, model="jev-latest → terra")
    arrow(g, "M240,185 H290", OR)
    arrow(g, "M530,185 H600", SK, t("不是", "no"), 565, 165)
    arrow(g, "M770,225 H790", SK)
    arrow(g, "M960,225 H980", SK)
    arrow(g, "M1060,290 V320", SK)
    arrow(g, "M980,385 H960", SK)
    arrow(g, "M820,320 V305 H685 V290", SK, t("下一轮", "next turn"), 752, 304)
    arrow(g, "M790,420 H770", TS)
    node(g, 290, 320, 240, 130, t("做不完 / 读文件跑命令", "Can't finish / files"), [t("交给 Codex（B）", "to Codex (B)"), t("附截图和打开的文件", "with a screenshot and the file")], CX, CXS, model="Codex", icon="terminal")
    arrow(g, "M600,400 H530", CX)
    y = branches(g, 500, t("所有分支", "Every branch"), [
        (t("即时指令", "Instant command"), t("“打开 X”“下一页”\n不用模型，约 0.3 秒", "\"open X\", \"next slide\"\nno model, ~0.3 s"), OR),
        (t("撤不回的一行", "A line that can't be undone"), t("安全关问你（E）\n答“不”：停下，不做", "the gate asks (E)\n\"no\": stops, not done"), OR),
        (t("密码框", "A password field"), t("拒绝输入\n请你自己输", "refused\nyou type it yourself"), OR),
        (t("大变化（新窗口、对话框）", "A big change (window, dialog)"), t("这一轮停下\n下一轮看新截图", "this turn stops\nthe next one looks again"), SK),
        (t("页面加载中 / 别的程序在写", "Loading / another app writing"), t("wait，再看\n条件成立才动手", "wait, then look again\nacts only when it is so"), SK),
        (t("清单里某一步失败", "A listed step fails"), t("停下并说明哪步没做\n“失败也继续”：做完其余", "stops, says what is left\n\"keep going\": does the rest"), SK),
        (t("写 done", "Writes done"), t("先过完成检查（D）\n没做完就回去补", "the done check first (D)\nnot done: does what is missing"), TS),
        (t("做不完 / 时间到", "Can't finish / out of time"), t("12 轮或 110 秒\n交给 Codex（B），附截图", "12 turns or 110 s\nto Codex (B), with a screenshot"), CX),
        (t("做的时候又来一句", "Another request meanwhile"), t("排队，做完这件再做\n说“停”：取消并清空队列", "queued after this one\n\"stop\": cancels the queue"), SK),
        (t("演练 / 引导模式", "Rehearse / Guide mode"), t("不走这条路\n→ F（gpt-realtime-2.1）", "not this route\n→ F (gpt-realtime-2.1)"), MUTED),
        (t("做完", "Done"), t("胶囊显示结果\nLive 用一句话告诉你", "the capsule shows it\nLive tells you in a sentence"), AZ),
        (t("你接管（前台模式）", "You take over (foreground)"), t("你一动鼠标键盘\n正在执行的步骤就停", "you move the mouse or type:\nthe running step stops"), MUTED),
    ])
    sky_notes = [
        t("快捷动作：日历、备忘录、邮件、访达、Excel、文本文件各有一步到位的 AppleScript，只在主目录里，从不删除、从不发送。", "Shortcut actions: one vetted AppleScript line for Calendar, Notes, Mail, Finder, Excel and text files; home folder only, never deletes or sends."),
        t("每一轮最多写 6 行；打开应用、弹出对话框这种大变化后先停下看新截图。最多 12 轮、110 秒。", "At most 6 lines a turn; after a big change (an app opens, a dialog) it looks again first. At most 12 turns, 110 s."),
        t("后台模式不动你的鼠标、不切前台；按键只发给目标应用。前台模式用真的鼠标键盘。", "Background mode never moves your pointer or the front app; keys go to the target app only. Foreground uses the real pointer."),
        t("实测（0.2.8.0，freefall 的 100 题）：计分 96 题全过，通过题中位 17 秒；交给 Codex 10 题。", "Measured (0.2.8.0, freefall's 100 cases): all 96 scored cases pass, median 17 s; 10 handed to Codex."),
    ]
    notes(g, y, t("这条路的要点", "What matters on this route"), sky_notes, SK)
    fit(g, y + notes_h(sky_notes))
    g.save(out("scene-skydive"))


def scene_check():
    g = Svg(1200, 630, t("场景 D：完成检查", "Scene D: the done check"), t("决策模型先判断做完了没有；拿不准或没做完，规划模型说出缺了什么，回去补。", "The decision model judges first; when unsure or not done, the planner model names what is missing and it is done next."))
    header(g, t("D. 完成检查：说“做完了”之前再看一遍", "D. The done check: a second look before \"done\""), t("对照任务、执行过的每一行和结果、屏幕上的内容；只看规划模型自己说的不算数", "Against the task, every line that ran and its result, and the screen; the planner's own claim is not evidence"))
    node(g, 40, 130, 220, 150, t("规划模型写 done", "The planner writes done"), [t("“已加进日历”", "\"Added to the calendar\""), t("附上：任务、执行过的行", "with the task, the lines run"), t("和结果、屏幕文字", "their results, the screen text")], SK, SKS, icon="cursor")
    node(g, 310, 130, 250, 150, t("决策模型先判断", "Decision model first"), [t("只回答做完的概率 p", "only how likely it is done: p"), t("约 0.3 秒，只发文字", "~0.3 s, text only"), t("设置里可换、可关", "set or turned off in Settings")], TS, TSS, model="TypeSafe · jev-latest", icon="shield")
    node(g, 620, 110, 250, 90, t("p ≥ 0.65：做完", "p ≥ 0.65: done"), [t("直接相信，结束", "believed, finished")], CX, CXS)
    node(g, 620, 215, 250, 90, t("0.35–0.65 或没回答", "0.35–0.65 or no answer"), [t("交给规划模型判断", "the planner model decides")], SK, SKS)
    node(g, 620, 320, 250, 90, t("p < 0.35：没做完", "p < 0.35: not done"), [t("请规划模型说出缺什么", "the planner names what is missing")], OR, ORS)
    node(g, 920, 215, 240, 195, t("规划模型再看一遍", "The planner looks again"), [t("新截图 + 执行记录", "a fresh screenshot + the lines"), t("说出缺了什么：", "names what is missing:"), t("“Call mum 不在日历里”", "\"Call mum is not in the calendar\""), t("→ 回去补，最多两次", "→ done next, at most twice")], SK, SKS, model="gpt-6.1-terra", icon="chip")
    arrow(g, "M260,205 H310", SK)
    arrow(g, "M560,180 C590,180 590,155 620,155", CX)
    arrow(g, "M560,205 C590,205 590,260 620,260", SK)
    arrow(g, "M560,230 C590,230 590,365 620,365", OR)
    arrow(g, "M870,260 H920", SK)
    arrow(g, "M870,365 H895 V330 H920", OR)
    y = branches(g, 440, t("所有分支", "Every branch"), [
        (t("p ≥ 0.65", "p ≥ 0.65"), t("做完，结束\n只花约 0.3 秒", "done, finished\nabout 0.3 s"), CX),
        (t("0.35 ≤ p < 0.65", "0.35 ≤ p < 0.65"), t("规划模型看新截图\n判断做完了没有", "the planner looks again\nand decides"), SK),
        (t("p < 0.35", "p < 0.35"), t("没做完；规划模型\n说出缺了什么", "not done; the planner\nnames what is missing"), OR),
        (t("决策模型没回答 / 没密钥", "No answer / no key"), t("只用规划模型判断\n（和之前一样）", "the planner model alone\n(as before)"), MUTED),
        (t("规划模型也拿不准", "The planner is unsure too"), t("按做完处理\n不卡住你", "counted as done\nnever stuck"), MUTED),
        (t("没做完", "Not done"), t("带着“缺了什么”回去补\n最多两次", "back with what is missing\nat most twice"), OR),
        (t("第三次写 done", "A third done"), t("结束，并标注\n“检查没能确认：…”", "finishes, marked\n\"the check could not confirm\""), MUTED),
        (t("只是回答问题", "Only an answer"), t("没执行任何一步\n不检查", "nothing ran\nno check"), AZ),
    ])
    check_notes = [
        t("只用 terra 检查：判对 27/30，每次 1–3 秒；Jev 加上同样的规则：30/30，中位 0.3 秒，但只给概率、不说缺了什么。", "terra alone: 27/30 right, 1–3 s each; Jev with the same rules: 30/30, median 0.3 s, but only a probability, no \"what is missing\"."),
        t("最接近 0.5 的一次是“只记进了待办”p=0.43，所以中间留一段交给 terra，而不是在 0.5 一刀切。", "The closest call was \"only put on the to-do list\" at p 0.43, so the middle band goes to terra instead of a cut at 0.5."),
        t("在 app 里（第 5 轮）：多数检查由 Jev 单独在 0.4–0.6 秒内放行；判为没做完时，规划模型读回文件拿到证据。", "In the app (round 5): most checks passed on Jev alone in 0.4–0.6 s; when it said not done, the planner read the file back as evidence."),
        t("设置 → Skydive → 规划与完成检查：先用决策模型（推荐）/ 只用规划模型 / 关闭；可换模型、地址，测试连接。", "Settings → Skydive → Planner and done check: decision model first (recommended) / planner model only / off; model, address, test."),
    ]
    notes(g, y, t("为什么这样设计（实测，10 种情况 × 3 次，只调模型）", "Why it is built this way (measured, 10 cases × 3, model only)"), check_notes, TS)
    fit(g, y + notes_h(check_notes))
    g.save(out("scene-check"))


def scene_safety():
    g = Svg(1200, 600, t("场景 E：什么时候问你", "Scene E: when it asks you"), t("三层检查：请求级、逐行安全关、Codex 审批；只在撤不回的事之前问。", "Three checks: the request, every line, Codex's approvals; it asks only before what can't be undone."))
    header(g, t("E. 什么时候问你：只在撤不回的事之前", "E. When it asks you: only before what can't be undone"), t("三层检查，每层只拦撤不回的；其余的直接做，不打扰你", "Three checks, each stopping only what can't be undone; everything else just runs"))
    node(g, 40, 120, 360, 180, t("① 请求（交出去之前）", "① The request"), [t("发送、删除、付款、购买、登录：", "send, delete, pay, buy, log in:"), t("胶囊上“执行 / 取消”，30 秒不答就取消", "\"Run / Cancel\" on the capsule; 30 s: cancelled"), t("要填密码：只填用户名，密码你自己输入", "a password: only the user name is typed"), t("改文件里的一行不算删除", "editing a line in a file is not deleting")], OR, ORS, icon="shield")
    node(g, 420, 120, 360, 180, t("② 每一行（规划循环的安全关）", "② Every line (the planner's gate)"), [t("名字是“发送 / 删除 / 购买”的按钮", "a button named Send / Delete / Buy"), t("cmd+delete、cmd+return 发送", "cmd+delete, cmd+return (send)"), t("不是你要求的退出（cmd+q）", "quitting you did not ask for (cmd+q)"), t("关窗口 cmd+w 不问；密码框拒绝", "cmd+w: no question; passwords: refused")], OR, ORS, icon="list")
    node(g, 800, 120, 360, 180, t("③ Codex 的审批", "③ Codex's approvals"), [t("Computer Use 读屏幕：永远不问", "Computer Use reading the screen: never"), t("高风险操作：只有危险请求里才问", "high-risk calls: only in a risky request"), t("命令、改文件：按沙盒；完全访问不问", "commands, files: by sandbox; Full access: none"), t("Codex 只是汇报，不算在问你", "a report from Codex is not a question")], CX, CXS, icon="terminal")
    arrow(g, "M400,210 H420", OR)
    arrow(g, "M780,210 H800", CX)
    y = branches(g, 330, t("所有分支", "Every branch"), [
        (t("点“执行”/ 说“确认”", "\"Run\" / \"confirm\""), t("做这一步\n对话里记下是你确认的", "the step runs\nthe conversation records it"), CX),
        (t("说“取消”", "\"Cancel\""), t("不做\n记下谁取消的", "not done\nwho cancelled is recorded"), OR),
        (t("30 秒没回答", "No answer for 30 s"), t("取消，从不自动执行", "cancelled, never run by itself"), OR),
        (t("发消息", "Sending a message"), t("3 秒倒计时\n期间说“取消”就不发", "a 3 s countdown\n\"cancel\" stops it"), AZ),
        (t("要填密码", "A password"), t("从不代填\n只填用户名，你自己输", "never typed\nonly the user name"), OR),
        (t("连按两次 Esc", "Esc twice"), t("步骤、待确认、语音\n和后台任务全停", "steps, confirmations, speech\nand background all stop"), MUTED),
        (t("读屏幕、点击、输入", "Reading, clicking, typing"), t("不问", "no question"), CX),
        (t("关窗口 / 退出应用", "Closing / quitting"), t("关窗口不问；退出：你要求的\n不问，其余的问", "closing: no; quitting: only\nwhen you did not ask to"), SK),
    ])
    safety_notes = [
        t("胶囊上点“执行”或说 / 打“确认”才做；说“取消”或 30 秒不回答就不做；对话里记下谁确认的、用了多久。", "It runs only after \"Run\" or \"confirm\"; \"cancel\" or 30 s of silence does nothing; the conversation records who confirmed."),
        t("发消息：3 秒倒计时，期间说“取消”就不发；删除、付款等要明确说“确认”。", "Sending a message: a 3 s countdown, \"cancel\" stops it; deleting or paying needs a clear \"confirm\"."),
        t("连按两次 Esc：停下正在做的步骤、待确认的操作、Live 的语音和后台任务。", "Esc twice stops the running step, a pending confirmation, Live's speech and background tasks."),
        t("第 5 轮实测：先问的 14 题全对；不该问却问了 26 次（11 题），0.2.9.0 针对其中 23 次做了修改，待实测。", "Round 5: all 14 ask-first cases right; 26 questions it did not need (11 cases); 0.2.9.0 changes 23 of them, not yet measured."),
    ]
    notes(g, y, t("问了以后", "After it asks"), safety_notes, OR)
    fit(g, y + notes_h(safety_notes))
    g.save(out("scene-safety"))


def scene_rehearse():
    g = Svg(1200, 510, t("场景 F：演练 / 引导", "Scene F: Rehearse / Guide"), t("演练只说会做什么，引导在屏幕上标出该点哪里；都由 gpt-realtime-2.1 单步给出。", "Rehearse says what it would do, Guide marks where to click; gpt-realtime-2.1 gives one step."))
    header(g, t("F. 演练 / 引导：只说、只标，不动手", "F. Rehearse / Guide: says or marks, never acts"), t("设置 → Skydive → 操作方式；关掉规划循环时，单步静默操作也走这里", "Settings → Skydive → Act mode; with the planner loop off, one-step silent acting uses this route too"))
    node(g, 40, 120, 230, 140, t("你的请求", "Your request"), [t("“演练：把这个文件夹", "\"Rehearse: sort this"), t("按类型排”", "folder by kind\"")], OR, ORS, icon="chat")
    node(g, 320, 120, 260, 140, t("读辅助功能名单", "Read the element list"), [t("当前应用的按钮、输入框", "buttons and fields of the app"), t("（不含密码框内容）", "(never password contents)")], MUTED, GRS, icon="list")
    node(g, 630, 120, 260, 140, t("给出一步操作", "One step"), [t("只能从允许的工具里选", "only from the allowed tools"), t("元素名必须在名单里", "elements must be on the list")], MUTED, GRS, model="gpt-realtime-2.1", icon="bolt")
    node(g, 940, 120, 220, 140, t("演练 / 引导", "Rehearse / Guide"), [t("演练：说出会做什么", "Rehearse: says it"), t("引导：在屏幕上标出", "Guide: marks it on screen"), t("从不替你点", "never clicks for you")], MUTED, GRS, icon="cursor")
    arrow(g, "M270,190 H320", MUTED)
    arrow(g, "M580,190 H630", MUTED)
    arrow(g, "M890,190 H940", MUTED)
    y = branches(g, 290, t("所有分支", "Every branch"), [
        (t("演练模式", "Rehearse mode"), t("说出会做什么\n什么都不做", "says what it would do\ndoes nothing"), MUTED),
        (t("引导模式", "Guide mode"), t("在屏幕上标出位置\n从不替你点", "marks the spot on screen\nnever clicks"), MUTED),
        (t("名单为空（Electron）", "Empty list (Electron)"), t("做不了，告诉你\n可以改用前台模式", "can't be done, says so\ntry foreground mode"), OR),
        (t("元素不在名单里", "Element not on the list"), t("这一步被拒绝\n不会乱点", "the step is refused\nnothing random is pressed"), OR),
        (t("关掉规划循环", "Planner loop off"), t("单步静默操作也走这里\n会真的执行（过安全关）", "one-step acting uses it too\nand acts (past the gate)"), SK),
        (t("要读文件、跨应用", "Files, several apps"), t("交给 Codex（B）\n演练、引导模式下不交", "to Codex (B)\nnot in Rehearse / Guide"), CX),
    ], cols=3)
    rehearse_notes = [
        t("只在演练、引导模式和关掉规划循环（skydivePlanner: false）时用；平时的请求走 C（规划循环）。", "Only in Rehearse and Guide modes and with the planner loop off (skydivePlanner: false); requests normally take C."),
        t("gpt-realtime-2.1 读的是名单，不看截图；名单为空的应用（比如 Electron 应用）在这条路上做不了。", "gpt-realtime-2.1 reads the list, not a screenshot; apps with an empty list (Electron apps) can't be done here."),
        t("实测（S11，2026-12-23）：230/230 路由正确，说完话到做完中位 1.2–2.1 秒。", "Measured (S11, 2026-12-23): 230/230 routed right; from the last word to done 1.2–2.1 s (median)."),
    ]
    notes(g, y, t("要点", "What matters"), rehearse_notes, MUTED)
    fit(g, y + notes_h(rehearse_notes))
    g.save(out("scene-rehearse"))


overview("zh")
overview("en")
for LANG in ("zh", "en"):
    scene_voice()
    scene_codex()
    scene_skydive()
    scene_check()
    scene_safety()
    scene_rehearse()
LANG = "zh"
routing()
# The README's diagram, both languages (its own layout, no animation).
import runpy  # noqa: E402
runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "diagrams", "how-it-works.py"), run_name="__main__")
