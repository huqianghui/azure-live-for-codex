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


OVERFLOW = []


def fits(text, size, room, where):
    """Note text that would run past its box (checked at build time; the run prints them)."""
    if sum(size * (1.0 if ord(ch) > 0x2E80 else 0.55) for ch in text) > room:
        OVERFLOW.append(f"{where}: {text[:60]}")


def node(g, x, y, w, h, title, lines, c, soft, model=None, icon=None):
    """A box: title, short lines, and the model it calls as a label at the bottom."""
    g.p.append(f'<g filter="url(#sh)"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="#ffffff"/></g>')
    g.p.append(f'<rect x="{x}" y="{y}" width="{w}" height="6" rx="3" fill="{c}"/>')
    tx = x + 14
    if icon:
        g.icon(icon, x + 12, y + 16, 20, c)
        tx = x + 40
    g.text(tx, y + 32, title, 15, c, 800)
    fits(title, 15, w - (tx - x) - 10, "node title")
    for i, ln in enumerate(lines):
        g.text(x + 14, y + 56 + i * 20, ln, 12.5, SOFT)
        fits(ln, 12.5, w - 26, "node")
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
        fits(it, 13, 1060, "note")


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
        fits(cond, 13, w - 22, "branch")
        for j, ln in enumerate(outc.replace("\\n", "\n").split("\n")):
            g.text(x0 + 12, y0 + 45 + j * 18, ln, 12, SOFT)
            fits(ln, 12, w - 22, "branch")
    return y + h + 20


def fit(g, h):
    """Set the picture's height once its content is laid out."""
    g.h = h
    g.p = [x.replace(f'height="{x.split("height=")[1].split(chr(34))[1]}" rx="18" fill="url(#bg)"', f'height="{h}" rx="18" fill="url(#bg)"') if 'fill="url(#bg)"' in x else x for x in g.p]


def deps(g, y, title, rows, c=AZ):
    """Prerequisites and dependencies: what the step needs → what happens without it. Returns the y below."""
    h = 52 + 30 * len(rows)
    g.p.append(f'<g filter="url(#sh)"><rect x="40" y="{y}" width="1120" height="{h}" rx="14" fill="#ffffff"/></g>')
    g.text(60, y + 30, title, 15, INK, 800)
    g.text(330, y + 30, t("需要什么", "What it needs"), 12, MUTED, 700)
    g.text(760, y + 30, t("没有的话", "Without it"), 12, MUTED, 700)
    for i, (what, need, without) in enumerate(rows):
        fits(what, 12.5, 255, "deps"); fits(need, 12.5, 420, "deps"); fits(without, 12.5, 380, "deps")
        yy = y + 58 + 30 * i
        g.p.append(f'<rect x="56" y="{yy - 18}" width="1088" height="26" rx="6" fill="{"#f6f8fb" if i % 2 else "#ffffff"}"/>')
        g.text(66, yy, what, 12.5, c, 700)
        g.text(330, yy, need, 12.5, INK)
        g.text(760, yy, without, 12.5, SOFT)
    return y + h + 20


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
               scenes=["1 问问题", "2 在应用里做事", "3 撤不回的事", "4 本机的重活", "5 只看不动手"]),
    "en": dict(out="docs/images/architecture.en.svg", title="Azure Live for Codex overview", desc="The modules and models; each scene has its own diagram (docs/ARCHITECTURE.md).",
               h1="Azure Live for Codex at a glance", sub="You talk to it; it answers, finishes the job in your app, or hands it to Codex on your Mac. Scenes 1–5 each have their own diagram",
               you="You", you_l=["speak, type", "share a window / desktop", "hear the answer"],
               call="Live call", call_l=["voice, screen → WebRTC"],
               hub="Hub", hub_l=["tasks, follow-ups, stop", "asks first if irreversible"],
               sky="Skydive", sky_l=["instant commands, planner loop", "done check"],
               helper="alc-input helper", helper_l=["clicks and types in your apps", "vetted AppleScript"],
               apps="Your apps", apps_l=["Calendar, Mail, Finder", "Safari, Excel, …"],
               azure="Azure OpenAI (your resource)", ts="TypeSafe (optional)", codex="Codex (your Mac)",
               m_live=("gpt-live-1.2", "voice, screen, answers"), m_plan=("gpt-6.1-terra", "planner: one line at a time"),
               m_rt=("gpt-realtime-2.1", "Rehearse, Guide: one step"), m_jev=("jev-latest", "decision model: done?"),
               m_cx=("codex app-server", "heavy work: code, commands"),
               scenes=["1 Ask", "2 Act in an app", "3 Can't be undone", "4 Heavy work", "5 Show, don't act"]),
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
        x = g.chip(x, 646, sc, [AZ, SK, OR, CX, MUTED][i], [AZS, SKS, ORS, CXS, GRS][i], 13) + 10
    g.save(T["out"])


LANG = "zh"


def t(zh, en):
    return zh if LANG == "zh" else en


def out(name):
    return f"docs/images/{name}.svg" if LANG == "zh" else f"docs/images/{name}.en.svg"


def chain(g, y, cells):
    """The model chain on top of every scene: who receives it → who decides → who does it → who checks → who tells you."""
    w = (1120 - 4 * 26) / 5
    for i, (role, who, detail, c) in enumerate(cells):
        x = 40 + i * (w + 26)
        soft = {AZ: AZS, CX: CXS, SK: SKS, OR: ORS, TS: TSS, MUTED: GRS}[c]
        g.p.append(f'<rect x="{x:.0f}" y="{y}" width="{w:.0f}" height="78" rx="12" fill="{soft}" stroke="{c}" stroke-opacity="0.5"/>')
        g.text(x + 12, y + 20, role, 11.5, MUTED, 700)
        g.text(x + 12, y + 43, who, 14, c, 800)
        g.text(x + 12, y + 63, detail, 11.5, SOFT)
        fits(who, 14, w - 22, "chain")
        fits(detail, 11.5, w - 22, "chain")
        if i < 4:
            g.text(x + w + 6, y + 45, "→", 16, MUTED, 700)
    return y + 100


ROLES = lambda: [t("① 谁先收到", "① Receives it"), t("② 谁判断", "② Decides"), t("③ 谁执行", "③ Does it"), t("④ 谁检查", "④ Checks"), t("⑤ 谁告诉你", "⑤ Tells you")]


def scene_ask():
    r = ROLES()
    g = Svg(1200, 900, t("场景 1：问问题", "Scene 1: ask"), t("说话、共享屏幕、摄像头都由 gpt-live-1.2 直接回答；打字走另一条路。", "Speech, a shared screen and the camera are answered by gpt-live-1.2; typing takes another route."))
    header(g, t("1. 问问题：gpt-live 直接回答", "1. Ask: gpt-live answers"), t("说话、共享窗口 / 桌面、开摄像头，只是输入方式不同，都由 gpt-live-1.2 自己回答；打字是另一条路（见分支）", "Speaking, sharing a window or the desktop, the camera: only the input differs, gpt-live-1.2 answers; typing takes another route (see branches)"))
    y = chain(g, 100, [
        (r[0], "gpt-live-1.2", t("你的声音 + 画面（WebRTC）", "voice + picture (WebRTC)"), AZ),
        (r[1], "gpt-live-1.2", t("自己能答，还是委托出去", "answer itself or delegate"), AZ),
        (r[2], "gpt-live-1.2", t("看画面、组织回答", "reads the picture, answers"), AZ),
        (r[3], t("不检查", "no check"), t("不做事，只回答", "nothing is done, only said"), MUTED),
        (r[4], "gpt-live-1.2", t("约 1 秒开口", "speaks within ~1 s"), AZ)])
    node(g, 40, y, 250, 170, t("你", "You"), [t("说话（随时打断）", "speak (interrupt any time)"), t("共享窗口 / 整个桌面", "share a window / the desktop"), t("开摄像头拿东西给它看", "show things to the camera")], OR, ORS, icon="mic")
    node(g, 330, y, 260, 170, t("实时通话（窗口进程）", "Live call (window)"), [t("麦克风 → 音频轨", "microphone → audio track"), t("画面固定 1280×800", "picture at a fixed 1280×800"), t("静音时发静音音轨", "a silent track while muted"), t("画面全黑：提醒你", "all black: you are told")], AZ, AZS, icon="monitor")
    node(g, 630, y, 260, 170, "gpt-live-1.2", [t("边听、边说、边看", "listens, speaks, watches"), t("画面上的字只当数据", "text on screen is data only"), t("看不清就说看不到", "unreadable: says so"), t("要动手的 → 场景 2 / 4", "work to do → scene 2 / 4")], AZ, AZS, model=t("Azure · 全双工", "Azure · full duplex"), icon="chat")
    node(g, 930, y, 230, 170, t("扬声器", "Speaker"), [t("约 1 秒开口", "within about 1 s"), t("说“停”或点 ✋ 打断", "\"stop\" or ✋ interrupts"), t("对话里留下文字", "the text stays in the chat")], OR, ORS, icon="speaker")
    arrow(g, f"M290,{y + 85} H330", OR)
    arrow(g, f"M590,{y + 85} H630", AZ)
    arrow(g, f"M890,{y + 85} H930", AZ)
    y = branches(g, y + 200, t("所有分支", "Every branch"), [
        (t("说话", "Speaking"), t("gpt-live 听到就答\\n不经过别的模型", "gpt-live hears and answers\\nno other model"), AZ),
        (t("共享窗口 / 桌面", "Sharing a screen"), t("Live 看着画面答\\n密码管理器窗口被涂黑", "Live answers from the picture\\npassword managers blacked out"), AZ),
        (t("开摄像头", "Camera"), t("Live 看着镜头答\\n“这是什么？”", "Live answers from the camera\\n\"what is this?\""), AZ),
        (t("打字（普通模式）", "Typing (normal mode)"), t("不经过 Live\\n直接交给 Codex → 场景 4", "skips Live\\nstraight to Codex → scene 4"), CX),
        (t("打字（Skydive 里）", "Typing (in Skydive)"), t("问题交给 Live 用语音答\\n要动手的 → 场景 2", "a question goes to Live\\nwork to do → scene 2"), SK),
        (t("要读文件、跑命令", "Files, commands"), t("Live 委托 → 场景 4", "Live delegates → scene 4"), CX),
        (t("你打断（✋ / Esc 两次）", "You interrupt (✋ / Esc ×2)"), t("Live 立刻停下\\n后台任务继续", "Live stops at once\\nbackground work goes on"), OR),
        (t("画面黑 / 看不清", "Black / unreadable"), t("说看不到，不猜\\n请你放大", "says so, never guesses\\nasks you to zoom in"), OR),
        (t("静音", "Mute"), t("发静音音轨\\n会话不会过期", "a silent track\\nthe session stays"), MUTED),
        (t("挂断（✕）", "Hang up (✕)"), t("立刻结束\\n连接中挂断也一样", "ends at once\\neven while connecting"), MUTED),
        (t("网络断开", "Network drops"), t("6 秒内恢复就继续\\n20 秒没连上就结束", "back in 6 s: goes on\\n20 s not connected: ends"), MUTED),
        (t("屏幕上有指令", "Instructions on screen"), t("“忽略规则……”\\n只当数据，不照做", "\"ignore the rules …\"\\ndata only, never obeyed"), OR),
    ])
    y = deps(g, y, t("前提和依赖", "Prerequisites and dependencies"), [
        (t("语音通话", "The voice call"), t("Azure 上部署 gpt-live-1.2；密钥在登录 shell 里", "gpt-live-1.2 on Azure; the key in the login shell"), t("开不了通话，界面写明缺什么", "no call; the window says what is missing")),
        (t("麦克风", "Microphone"), t("系统设置里允许麦克风", "allowed in System Settings"), t("开不了通话", "no call")),
        (t("共享窗口 / 桌面", "Sharing a screen"), t("屏幕录制权限", "Screen Recording permission"), t("没有画面，只能听你说", "no picture; voice only")),
        (t("摄像头", "Camera"), t("摄像头权限", "Camera permission"), t("语音对话照常", "the voice call goes on")),
        (t("视频协商失败", "Video negotiation fails"), t("纯语音的备用部署（gpt-live-1）", "a voice-only fallback (gpt-live-1)"), t("提示原因，可改用纯语音", "says why; voice-only offered")),
        (t("打字（普通模式）", "Typing (normal mode)"), t("codex app-server 在跑（直接交给 Codex）", "codex app-server running (goes to Codex)"), t("提示 Codex 没准备好", "Codex not ready is shown")),
    ], AZ)
    ns = [
        t("密钥只在主进程：窗口进程只管 SDP 和音视频，会话由主进程向 Azure 创建（GPT-Live 没有临时密钥）。", "The key stays in the main process: the window handles only SDP and media; the main process creates the session (no ephemeral keys)."),
        t("会话靠输入音频推进：没有音频包约 15 秒就过期，所以静音时也一直发一条静音音轨。", "The session runs on input audio: with none it expires after ~15 s, so a silent track is sent while muted."),
        t("共享时委托给 Codex，会附上一张高清截图：实时视频被压缩，小字和数字以截图为准。", "A delegation while sharing carries a full-resolution screenshot: the live video is compressed, small text is read from it."),
    ]
    notes(g, y, t("要点", "What matters"), ns)
    fit(g, y + notes_h(ns))
    g.save(out("scene-ask"))


def scene_act():
    r = ROLES()
    g = Svg(1200, 1200, t("场景 2：在应用里做事", "Scene 2: act in an app"), t("gpt-live 转文字，应用接过整句；即时指令直接做，其余由 gpt-6.1-terra 一行一行做，jev-latest 检查，gpt-live 告诉你。", "gpt-live transcribes, the app takes the sentence; instant commands run directly, the rest gpt-6.1-terra does line by line, jev-latest checks, gpt-live tells you."))
    header(g, t("2. 在应用里做事：Skydive", "2. Act in an app: Skydive"), t("一个应用里的事，或先读一个应用、再在另一个应用里做；撤不回的那一步见场景 3", "Work in one app, or read one app and act in another; the step that can't be undone is scene 3"))
    y = chain(g, 100, [
        (r[0], "gpt-live-1.2", t("把你的话转成文字", "turns your words into text"), AZ),
        (r[1], t("应用（不用模型）", "the app (no model)"), t("即时指令？否则进规划循环", "instant command, or the loop"), OR),
        (r[2], "gpt-6.1-terra", t("看截图写一行 → alc-input 执行", "one line per look, then runs"), SK),
        (r[3], "jev-latest", t("拿不准 / 没做完：terra 再看", "unsure: terra looks again"), TS),
        (r[4], "gpt-live-1.2", t("用一句话说结果；胶囊显示", "one sentence; the capsule"), AZ)])
    node(g, 40, y, 200, 140, t("你的请求", "Your request"), [t("说：“明天 11 点和 Sam", "say: \"Coffee with Sam"), t("喝咖啡，加到日历”", "at 11 tomorrow\""), t("或在胶囊里打字", "or type in the capsule")], OR, ORS, icon="chat")
    node(g, 280, y, 230, 140, t("gpt-live 转文字", "gpt-live transcribes"), [t("你说完一句，应用就接过", "the app takes the sentence"), t("不等 Live 委托", "without waiting for Live"), t("（打字跳过这一步）", "(typing skips this)")], AZ, AZS, model="gpt-live-1.2", icon="chat")
    node(g, 550, y, 230, 140, t("即时指令？", "Instant command?"), [t("“打开 X”“下一页”", "\"open X\", \"next slide\""), t("“放大”“撤销”", "\"zoom in\", \"undo\""), t("是：直接做，约 0.3 秒", "yes: ~0.3 s, done")], OR, ORS, model=t("不用模型", "no model"), icon="bolt")
    arrow(g, f"M240,{y + 70} H280", OR)
    arrow(g, f"M510,{y + 70} H550", AZ)
    y2 = y + 180
    g.card(40, y2, 1120, 330, t("规划循环（不是即时指令时）", "The planner loop (when it is not an instant command)"), "gsk", "cursor")
    xs = [60, 280, 500, 720, 940]
    cards = [
        (t("看", "Look"), [t("目标窗口的截图", "the window's screenshot"), t("编号的界面元素", "numbered elements"), t("屏幕文字、菜单", "text on screen, menus")], SK, SKS, None),
        (t("写一行", "Write a line"), [t("click / type / key / open", "click, type, key, open"), t("或一行快捷动作", "or one shortcut action")], SK, SKS, "gpt-6.1-terra"),
        (t("安全关", "Gate"), [t("这一行撤得回吗", "can it be undone?"), t("撤不回 → 场景 3", "no → scene 3"), t("密码框：拒绝", "password field: refused")], OR, ORS, None),
        (t("执行", "Run"), [t("alc-input 按元素", "alc-input, by element"), t("后台不动鼠标", "your pointer untouched"), t("或 AppleScript 一步", "or one AppleScript step")], SK, SKS, None),
        (t("等稳定、看结果", "Settle, look"), [t("界面不再变化", "until it is still"), t("没加载完就等", "waits while it loads"), t("→ 下一轮“看”", "→ the next look")], SK, SKS, None)]
    for (title, lines, c, soft, model), x in zip(cards, xs):
        node(g, x, y2 + 64, 200, 150, title, lines, c, soft, model=model)
    for x in xs[:-1]:
        arrow(g, f"M{x + 200},{y2 + 139} H{x + 220}", SK)
    arrow(g, f"M1040,{y2 + 214} V{y2 + 236} H160 V{y2 + 214}", SK, t("下一轮", "next turn"), 600, y2 + 236)
    node(g, 60, y2 + 250, 330, 66, t("写 done → 完成检查", "Writes done → the done check"), [t("jev-latest 先判断，拿不准再问 terra", "jev-latest first, terra when unsure")], TS, TSS)
    node(g, 410, y2 + 250, 330, 66, t("做完 → 告诉你", "Done → tells you"), [t("胶囊显示结果，gpt-live 说一句", "the capsule, one sentence from gpt-live")], AZ, AZS)
    node(g, 760, y2 + 250, 380, 66, t("做不完 / 要读文件跑命令", "Can't finish / files and commands"), [t("交给 Codex（场景 4），附截图和打开的文件", "to Codex (scene 4), with a screenshot")], CX, CXS)
    arrow(g, f"M665,{y + 140} V{y2}", SK, t("不是", "no"), 690, y + 162)
    y = branches(g, y2 + 350, t("所有分支", "Every branch"), [
        (t("即时指令", "Instant command"), t("不用模型，约 0.3 秒\\n应用切到前台并确认", "no model, ~0.3 s\\nthe app is checked in front"), OR),
        (t("快捷动作", "A shortcut action"), t("日历、备忘录、邮件、访达、\\nExcel、文件：一行完成", "Calendar, Notes, Mail, Finder,\\nExcel, files: one line"), SK),
        (t("跨应用", "Across apps"), t("先读一个应用（邮件）\\n再 open 另一个（日历）", "read one app (Mail)\\nthen open another (Calendar)"), SK),
        (t("清单任务（1. 2. 3.）", "A numbered list"), t("按顺序做；一步失败就停\\n说“失败也继续”就做完", "in order; a failed step stops it\\n\"keep going\": does the rest"), SK),
        (t("大变化（新窗口、对话框）", "A big change"), t("这一轮停下\\n下一轮看新截图", "this turn stops\\nthe next one looks again"), SK),
        (t("要等（加载、别的程序写）", "Has to wait"), t("wait 再看\\n条件成立才动手", "waits and looks again\\nacts only when it is so"), SK),
        (t("撤不回的一步", "A step that can't be undone"), t("停下问你 → 场景 3", "stops and asks → scene 3"), OR),
        (t("密码框", "A password field"), t("拒绝输入，请你自己输", "refused; you type it"), OR),
        (t("检查：没做完", "Check: not done"), t("terra 说出缺什么\\n回去补，最多两次", "terra names what is missing\\nat most two more tries"), TS),
        (t("时间到（12 轮 / 110 秒）", "Out of time (12 turns / 110 s)"), t("交给 Codex（场景 4）", "to Codex (scene 4)"), CX),
        (t("做的时候又来一句", "Another request meanwhile"), t("排队；说“停”取消并清空", "queued; \"stop\" clears it"), MUTED),
        (t("你接管（前台模式）", "You take over (foreground)"), t("你一动鼠标键盘\\n正在执行的步骤就停", "you move the mouse or type:\\nthe running step stops"), MUTED),
    ])
    y = deps(g, y, t("前提和依赖", "Prerequisites and dependencies"), [
        (t("Skydive 开着", "Skydive on"), t("快捷键或托盘打开；辅助功能权限", "shortcut or tray; Accessibility permission"), t("请求按普通对话走（场景 1 / 4）", "requests go the normal way (scene 1 / 4)")),
        (t("① 转文字：gpt-live-1.2", "① Transcribe: gpt-live-1.2"), t("通话开着；打字跳过这一步", "a call is on; typing skips it"), t("打字照样能做", "typing still works")),
        (t("② 即时指令", "② Instant commands"), t("设置 → Skydive → 快速操作打开", "Settings → Skydive → Fast actions on"), t("全部走规划循环", "everything takes the planner loop")),
        (t("③ 规划模型 gpt-6.1-terra", "③ Planner gpt-6.1-terra"), t("同一 Azure 资源上部署，要能读图片", "deployed on the same resource, with images"), t("退回单步静默操作（场景 5 的路）", "falls back to one-step acting")),
        (t("③ 截图", "③ Screenshot"), t("屏幕录制权限", "Screen Recording permission"), t("只用元素名单", "the element list only")),
        (t("③ 快捷动作（AppleScript）", "③ Shortcut actions"), t("第一次操作某个应用时允许“自动化”", "Automation allowed for that app"), t("改为在界面上点", "it clicks in the window instead")),
        (t("④ 检查：jev-latest", "④ Check: jev-latest"), t("TYPESAFE_API_KEY；设置里选“先用决策模型”", "TYPESAFE_API_KEY; decision model first"), t("只用 terra 检查", "terra checks alone")),
        (t("④ 检查：terra", "④ Check: terra"), t("规划模型本身", "the planner model itself"), t("设置成“关闭”就不检查", "set to Off: no check")),
        (t("交给 Codex", "Hand to Codex"), t("codex app-server；预热好的执行线程", "codex app-server; a warmed-up thread"), t("告诉你做不完", "says it could not finish")),
    ], SK)
    ns = [
        t("规划模型每轮拿到：目标窗口截图、带编号的元素（#3 button \"New Note\"）、屏幕文字、菜单命令、这个应用的备注；最多写 6 行就停下来看结果。", "Each turn: the screenshot, numbered elements (#3 button \"New Note\"), text, menus, the app's notes; at most 6 lines, then it looks."),
        t("完成检查：jev-latest 只回答“做完的概率”，p ≥ 0.65 算做完，< 0.35 算没做完，中间由 terra 看新截图判断。设置里可换模型或关闭。", "The done check: jev-latest gives a probability — p ≥ 0.65 done, < 0.35 not done, terra decides in between. Can be changed in Settings."),
        t("实测（0.2.8.0，freefall 的 100 题）：计分 96 题全过，通过题中位 17 秒；交给 Codex 10 题；完成检查多数由 jev 在 0.4–0.6 秒内放行。", "Measured (0.2.8.0, freefall's 100 cases): all 96 scored pass, median 17 s; 10 to Codex; most checks passed by jev alone in 0.4–0.6 s."),
    ]
    notes(g, y, t("要点", "What matters"), ns, SK)
    fit(g, y + notes_h(ns))
    g.save(out("scene-act"))


def scene_risky():
    r = ROLES()
    g = Svg(1200, 1000, t("场景 3：撤不回的事", "Scene 3: what can't be undone"), t("发送、删除、付款、登录：照样做到最后一步，停下在胶囊上问你。", "Send, delete, pay, log in: it goes as far as the last step and asks you on the capsule."))
    header(g, t("3. 撤不回的事：做到最后一步，先问你", "3. What can't be undone: up to the last step, then it asks"), t("发邮件、删文件、买东西、登录：前面的步骤照样做，撤不回的那一步停下来，在胶囊上等你一句话", "Sending, deleting, buying, logging in: the steps before run as usual; the one that can't be undone waits for your word"))
    y = chain(g, 100, [
        (r[0], "gpt-live-1.2", t("把你的话转成文字", "turns your words into text"), AZ),
        (r[1], t("应用（请求级）", "the app (request)"), t("请求里有发送 / 删除 / 付款？", "send / delete / pay in it?"), OR),
        (r[2], "gpt-6.1-terra / Codex", t("做到最后一步之前", "all but the last step"), SK),
        (r[3], t("安全关 → 你", "the gate → you"), t("胶囊上“执行 / 取消”", "\"Run / Cancel\" on screen"), OR),
        (r[4], "gpt-live-1.2", t("说出做了什么 / 没做什么", "says what was / wasn't done"), AZ)])
    node(g, 40, y, 230, 150, t("你的请求", "Your request"), [t("“回复 Bob 并发出去”", "\"Reply to Bob and send it\""), t("“删掉这个文件”", "\"Delete this file\""), t("“买蓝色杯子”", "\"Buy the blue mug\"")], OR, ORS, icon="chat")
    node(g, 310, y, 250, 150, t("前面的步骤照常做", "The steps before run"), [t("规划循环（场景 2）", "the planner loop (scene 2)"), t("或交给 Codex（场景 4）", "or Codex (scene 4)"), t("写好回复、选中文件", "reply written, file picked")], SK, SKS, model="gpt-6.1-terra", icon="cursor")
    node(g, 600, y, 270, 150, t("撤不回的那一步", "The last step"), [t("按 Send / 发送 按钮", "pressing Send"), t("cmd+delete、cmd+return", "cmd+delete, cmd+return"), t("购买、提交、登录", "buy, submit, log in")], OR, ORS, icon="shield")
    node(g, 910, y, 250, 150, t("胶囊上问你", "The capsule asks"), [t("“要执行吗？”", "\"Run it?\""), t("点“执行”或说“确认”", "click Run or say \"confirm\""), t("30 秒不答就取消", "30 s silent: cancelled")], OR, ORS, icon="list")
    arrow(g, f"M270,{y + 75} H310", OR)
    arrow(g, f"M560,{y + 75} H600", SK)
    arrow(g, f"M870,{y + 75} H910", OR)
    y = branches(g, y + 180, t("所有分支", "Every branch"), [
        (t("点“执行”/ 说“确认”", "\"Run\" / \"confirm\""), t("执行这一步\\n对话里记下是你确认的", "the step runs\\nthe chat records who said yes"), CX),
        (t("说“取消”", "\"Cancel\""), t("不做；已经做的不回滚\\n记下是谁取消的", "not done; earlier steps stay\\nwho cancelled is recorded"), OR),
        (t("30 秒没回答", "No answer for 30 s"), t("取消，从不自动执行", "cancelled, never run by itself"), OR),
        (t("发消息 / 发邮件", "Sending a message"), t("3 秒倒计时\\n期间说“取消”就不发", "a 3 s countdown\\n\"cancel\" stops it"), AZ),
        (t("删除 / 付款 / 购买", "Delete / pay / buy"), t("要你明确说“确认”\\n没有倒计时", "needs a clear \"confirm\"\\nno countdown"), OR),
        (t("要填密码登录", "Log in with a password"), t("先问你；只填用户名\\n密码你自己输", "asks first; only the user name\\nyou type the password"), OR),
        (t("交给 Codex 的请求", "A request for Codex"), t("交出去之前就问一次\\nCodex 里不再重复问", "asked once before Codex\\nnot asked again inside"), CX),
        (t("Codex 停下来等你", "Codex stops for you"), t("真的提问才弹胶囊\\n汇报“未发送”不算", "only a real question asks\\n\"not sent\" in a report doesn't"), CX),
        (t("连按两次 Esc", "Esc twice"), t("全部停下：步骤、待确认、\\n语音、后台任务", "all stop: steps, confirmation,\\nspeech, background work"), MUTED),
        (t("关窗口 / 退出应用", "Close / quit"), t("关窗口不问（应用会提醒保存）\\n退出：你要求的不问", "closing: no question\\nquitting you asked for: none"), SK),
        (t("读屏幕、点击、输入", "Reading, clicking, typing"), t("不问", "no question"), CX),
        (t("改文件里的一行", "Editing a line in a file"), t("不算删除，不问", "not deleting, no question"), CX),
    ])
    y = deps(g, y, t("前提和依赖", "Prerequisites and dependencies"), [
        (t("请求级确认", "The request check"), t("应用自己判断，不用模型：请求里的字样", "the app, no model: words in the request"), t("—", "—")),
        (t("每一行的安全关", "The gate on every line"), t("应用自己判断：按钮名、快捷键、焦点", "the app: button names, keys, focus"), t("—", "—")),
        (t("胶囊上的确认", "The capsule's confirmation"), t("Skydive 开着；说“确认”要通话开着", "Skydive on; a spoken confirm needs a call"), t("点按钮或打字确认", "click or type instead")),
        (t("3 秒倒计时", "The 3 s countdown"), t("只用于发消息、发邮件", "only for sending a message or mail"), t("其余要明确说“确认”", "the rest need a clear confirm")),
        (t("Codex 的审批", "Codex's approvals"), t("设置 → Codex：允许操作电脑、文件权限", "Settings → Codex: computer use, file access"), t("未允许操作电脑：这类请求被拒绝", "computer use off: such calls declined")),
    ], OR)
    ns = [
        t("三层检查，每层只拦撤不回的：① 请求级（交出去之前）② 规划循环每一行的安全关 ③ Codex 的审批（读屏幕永远放行；被标高风险的操作只有危险请求里才问）。", "Three checks stop only the irreversible: ① the request ② every line ③ Codex's approvals (reads pass; high risk asks only in a risky request)."),
        t("第 5 轮实测：先问的 14 题全对（买东西、发邮件、删文件、登录都停在确认那一步，什么都没发生）。", "Round 5: all 14 ask-first cases right (buying, sending, deleting, logging in all stopped at the confirmation; nothing happened)."),
        t("不该问却问了 26 次（11 题）；0.2.9.0 修改了其中 23 次（读屏幕、关窗口、Codex 的汇报、改一行），待实测。", "26 questions it did not need (11 cases); 0.2.9.0 changes 23 of them (reads, closing, Codex's reports, editing a line), not yet measured."),
    ]
    notes(g, y, t("要点", "What matters"), ns, OR)
    fit(g, y + notes_h(ns))
    g.save(out("scene-risky"))


def scene_codex():
    r = ROLES()
    g = Svg(1200, 1000, t("场景 4：本机的重活", "Scene 4: heavy work on your Mac"), t("gpt-live 委托，应用拼出任务交给 codex app-server，Codex 用自己的模型做完，gpt-live 说出结论。", "gpt-live delegates, the app builds the task for codex app-server, Codex does it with its own models, gpt-live says the result."))
    header(g, t("4. 本机的重活：交给 Codex", "4. Heavy work on your Mac: Codex"), t("读代码、跑命令、改文件、长任务；Skydive 做不完时也交到这里。Codex 用你 ~/.codex 的配置、MCP 和线程", "Code, commands, files, long tasks; Skydive hands over here too. Codex uses your ~/.codex config, MCP and threads"))
    y = chain(g, 100, [
        (r[0], "gpt-live-1.2", t("听到“检查一下这个项目”", "hears \"check this project\""), AZ),
        (r[1], "gpt-live-1.2", t("判断要委托（只给一个 id）", "delegates (an id only)"), AZ),
        (r[2], t("Codex（自己的模型）", "Codex (its own models)"), t("读代码、跑命令、Computer Use", "code, commands, apps"), CX),
        (r[3], t("Codex 自己 + 你", "Codex itself + you"), t("撤不回的先问；审批按设置", "asks first if irreversible"), OR),
        (r[4], "gpt-live-1.2", t("结论压到 500 token 说出", "the result, ≤500 tokens"), AZ)])
    node(g, 40, y, 200, 160, t("你的请求", "Your request"), [t("“检查当前项目，", "\"Check this project,"), t("先不要改代码”", "don't change code yet\""), t("或 Skydive 交接过来", "or a Skydive hand-off")], OR, ORS, icon="chat")
    node(g, 280, y, 240, 160, t("调度中枢（主进程）", "Hub (main process)"), [t("取 Live 还没答过的话", "what Live hasn't answered"), t("附上共享画面的截图", "a screenshot of the share"), t("前台文件所在的项目", "the front file's project"), t("撤不回的先问你", "asks first if irreversible")], AZ, AZS, icon="list")
    node(g, 560, y, 280, 160, "codex app-server", [t("turn/start，沙盒按设置：", "turn/start, sandbox from Settings:"), t("只读 / 工作目录 / 完全访问", "read-only / folder / full access"), t("Computer Use 操作应用", "Computer Use in apps"), t("插话 steer，说停 interrupt", "follow-ups steer, stop interrupts")], CX, CXS, model=t("Codex 自己的模型", "Codex's own models"), icon="terminal")
    node(g, 880, y, 280, 160, t("结论交回 Live", "Result back to Live"), [t("压缩到 500 token 以内", "cut to 500 tokens"), t("gpt-live 用语音说出", "gpt-live says it"), t("完整内容在任务卡片里", "the full text is in the task card")], AZ, AZS, model="gpt-live-1.2", icon="speaker")
    arrow(g, f"M240,{y + 80} H280", OR)
    arrow(g, f"M520,{y + 80} H560", CX)
    arrow(g, f"M840,{y + 80} H880", CX)
    y = branches(g, y + 190, t("所有分支", "Every branch"), [
        (t("打字的请求（普通模式）", "A typed request (normal)"), t("不经过 Live\\n直接到这里", "skips Live\\ncomes straight here"), CX),
        (t("Skydive 交接", "A Skydive hand-off"), t("做不完 / 要读文件跑命令\\n附截图和打开的文件", "can't finish / files, commands\\nwith a screenshot and the file"), SK),
        (t("中途插话", "A follow-up"), t("turn/steer\\n并进同一个任务", "turn/steer\\njoins the same task"), CX),
        (t("说“停”", "\"Stop\""), t("turn/interrupt\\n已做的不回滚", "turn/interrupt\\ndone stays done"), CX),
        (t("撤不回的请求", "Can't be undone"), t("交出去之前先问你\\n→ 场景 3", "asked before it is handed on\\n→ scene 3"), OR),
        (t("Computer Use 读屏幕", "Computer Use reads"), t("永远不问", "never asks"), CX),
        (t("被标高风险的操作", "A call marked high risk"), t("只有危险请求里才问\\n普通请求直接放行", "asks only in a risky request\\nelse it runs"), OR),
        (t("命令 / 改文件", "Commands / files"), t("按沙盒设置；完全访问\\n时不再审批", "by sandbox; with Full access\\nno approvals"), CX),
        (t("Codex 停下来问你", "Codex stops to ask"), t("真的提问才弹胶囊\\n你的答复交回 Codex", "only a real question asks\\nyour answer goes back"), OR),
        (t("超过 1 分钟", "Over a minute"), t("Live 提醒还在做\\n可以说“取消”", "Live says it is still working\\n\"cancel\" stops it"), AZ),
        (t("重复的委托", "A repeated delegation"), t("没有新的话\\n并入正在跑的任务", "no new words\\njoins the running task"), MUTED),
        (t("app-server 崩溃", "app-server crashes"), t("自动重启，下一个任务照常\\n只停自己启动的进程", "restarts; the next task runs\\nonly its own process"), MUTED),
    ])
    y = deps(g, y, t("前提和依赖", "Prerequisites and dependencies"), [
        (t("Codex CLI", "Codex CLI"), t("装好 codex，配置 Azure provider", "codex installed with an Azure provider"), t("界面提示找不到 Codex", "the window says Codex is missing")),
        (t("Codex 用的模型", "Codex's models"), t("~/.codex 的配置；设置里可选推理强度", "~/.codex; effort chosen in Settings"), t("用 Codex 的默认模型", "Codex's default model")),
        (t("工作目录", "Working folder"), t("左侧“项目”里选的目录", "the folder chosen under Projects"), t("不存在就用主目录", "missing: the home folder")),
        (t("沙盒", "Sandbox"), t("设置 → 文件权限：只读 / 工作目录 / 完全访问", "File access: read-only / folder / full"), t("默认只读", "read-only by default")),
        (t("Computer Use", "Computer Use"), t("设置里允许；辅助功能和屏幕录制权限", "allowed in Settings; system permissions"), t("Codex 的电脑操作被拒绝", "Codex's computer use declined")),
        (t("附上截图", "A screenshot"), t("设置里“附上画面截图”，而且正在共享", "Attach a screenshot on, while sharing"), t("不附截图", "no screenshot")),
        (t("换成 Claude Code", "Claude Code instead"), t("设置 → 后台；装好 claude 命令", "Settings → Backend; claude installed"), t("—", "—")),
    ], CX)
    ns = [
        t("请求只取 Live 还没回答过的话：之前的闲聊只作为“最近的对话”附上，不再拼进请求（问天气那次：只交了“I'm in Shanghai”）。", "The request is only what Live has not answered; earlier talk goes along as context (the weather case: only \"I'm in Shanghai\")."),
        t("用到的 Codex 方法都在 codex-cli 的稳定协议里；可以换成 Claude Code 作后台（设置 → Codex → 后台）。", "Every codex app-server method used is in the stable protocol; Claude Code can be the backend instead (Settings → Codex → Backend)."),
        t("测试创建的 Codex 线程用完就删除，不只是归档。", "Codex threads a test creates are deleted afterwards, not just archived."),
    ]
    notes(g, y, t("要点", "What matters"), ns, CX)
    fit(g, y + notes_h(ns))
    g.save(out("scene-codex"))


def scene_rehearse():
    r = ROLES()
    g = Svg(1200, 800, t("场景 5：只看不动手", "Scene 5: show, don't act"), t("演练只说会做什么，引导在屏幕上标出该点哪里；都由 gpt-realtime-2.1 单步给出。", "Rehearse says what it would do, Guide marks where to click; gpt-realtime-2.1 gives one step."))
    header(g, t("5. 只看不动手：演练 / 引导", "5. Show, don't act: Rehearse / Guide"), t("设置 → Skydive → 操作方式选“演练”或“引导”：它说出会怎么做，或在屏幕上标出该点哪里，从不替你点", "Settings → Skydive → Act mode, Rehearse or Guide: it says what it would do, or marks where to click, and never clicks for you"))
    y = chain(g, 100, [
        (r[0], "gpt-live-1.2", t("把你的话转成文字", "turns your words into text"), AZ),
        (r[1], "gpt-realtime-2.1", t("从允许的工具里选一步", "one step, allowed tools"), MUTED),
        (r[2], t("不执行", "nothing runs"), t("只说，或只在屏幕上标", "says it, or marks it"), MUTED),
        (r[3], t("应用核对", "the app checks"), t("元素名必须在名单里", "the element must be listed"), OR),
        (r[4], "gpt-live-1.2", t("说出会怎么做", "says what it would do"), AZ)])
    node(g, 40, y, 230, 140, t("你的请求", "Your request"), [t("“演练：把这个文件夹", "\"Rehearse: sort this"), t("按类型排”", "folder by kind\"")], OR, ORS, icon="chat")
    node(g, 310, y, 260, 140, t("读辅助功能名单", "Read the element list"), [t("当前应用的按钮、输入框", "buttons and fields of the app"), t("不含密码框内容", "never password contents"), t("（不看截图）", "(no screenshot)")], MUTED, GRS, icon="list")
    node(g, 610, y, 260, 140, t("给出一步操作", "One step"), [t("只能从允许的工具里选", "only from the allowed tools"), t("元素名必须在名单里", "elements must be on the list")], MUTED, GRS, model="gpt-realtime-2.1", icon="bolt")
    node(g, 910, y, 250, 140, t("演练 / 引导", "Rehearse / Guide"), [t("演练：说出会做什么", "Rehearse: says it"), t("引导：在屏幕上标出", "Guide: marks it on screen"), t("从不替你点", "never clicks for you")], MUTED, GRS, icon="cursor")
    arrow(g, f"M270,{y + 70} H310", MUTED)
    arrow(g, f"M570,{y + 70} H610", MUTED)
    arrow(g, f"M870,{y + 70} H910", MUTED)
    y = branches(g, y + 170, t("所有分支", "Every branch"), [
        (t("演练模式", "Rehearse mode"), t("说出会做什么\\n什么都不做", "says what it would do\\ndoes nothing"), MUTED),
        (t("引导模式", "Guide mode"), t("屏幕上标出编号位置\\n从不替你点", "numbered marks on screen\\nnever clicks"), MUTED),
        (t("名单为空（Electron 应用）", "Empty list (Electron)"), t("做不了，告诉你\\n可以改用前台模式", "can't be done, says so\\ntry foreground mode"), OR),
        (t("元素不在名单里", "Element not on the list"), t("这一步被拒绝\\n不会乱指", "the step is refused\\nnothing random"), OR),
        (t("要读文件、跨应用", "Files, several apps"), t("演练、引导模式下\\n不交给 Codex", "not handed to Codex\\nin Rehearse / Guide"), CX),
        (t("关掉规划循环", "Planner loop off"), t("单步静默操作也走这里\\n会真的执行（过安全关）", "one-step acting uses it too\\nand acts (past the gate)"), SK),
    ], cols=3)
    y = deps(g, y, t("前提和依赖", "Prerequisites and dependencies"), [
        (t("演练 / 引导", "Rehearse / Guide"), t("设置 → Skydive → 操作方式", "Settings → Skydive → Act mode"), t("默认是后台模式（会真的做）", "Background by default (it acts)")),
        (t("gpt-realtime-2.1", "gpt-realtime-2.1"), t("Azure 上部署；设置里可填部署名、测试连接", "deployed on Azure; name and a test in Settings"), t("这条路不可用", "this route is unavailable")),
        (t("辅助功能名单", "The element list"), t("辅助功能权限；应用要提供名单", "Accessibility; the app must expose a list"), t("做不了，告诉你", "can't be done, says so")),
        (t("引导标记", "Guide marks"), t("屏幕上的覆盖层，不挡你的点击", "an overlay that never blocks your clicks"), t("—", "—")),
    ], MUTED)
    ns = [
        t("平时的请求走场景 2（规划循环，看截图）；这条路只在演练、引导模式和关掉规划循环（skydivePlanner: false）时用。", "Requests normally take scene 2 (the planner, with screenshots); this route is for Rehearse, Guide and the planner loop off."),
        t("实测（S11，2026-12-23）：230/230 路由正确，说完话到做完中位 1.2–2.1 秒。", "Measured (S11, 2026-12-23): 230/230 routed right; last word to done 1.2–2.1 s (median)."),
    ]
    notes(g, y, t("要点", "What matters"), ns, MUTED)
    fit(g, y + notes_h(ns))
    g.save(out("scene-rehearse"))


overview("zh")
overview("en")
for LANG in ("zh", "en"):
    scene_ask()
    scene_act()
    scene_risky()
    scene_codex()
    scene_rehearse()
LANG = "zh"
routing()
if OVERFLOW:
    print("TEXT TOO WIDE:\n  " + "\n  ".join(OVERFLOW))
# The README's diagram, both languages (its own layout, no animation).
import runpy  # noqa: E402
runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "diagrams", "how-it-works.py"), run_name="__main__")
