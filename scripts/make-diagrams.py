"""Generate the README diagrams as animated SVG:
  docs/images/architecture.svg / .en.svg — the overview: modules and every model (both languages: the README shows it)
  docs/images/scene-*.svg / .en.svg — one complete diagram per scene A–F, every branch (the README opens each one)
  docs/images/routing.svg       — five routes with example sentences; dots move at each route's real speed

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
            "五条路线：Live 直接回答约 1 秒；即时指令约 0.3 秒，不用模型；gpt-realtime-2.1 一次做完约 1–2 秒；SkyLive 边看边做中位 14 秒，做完先检查；交给 Codex 1–3 分钟。路由器（规则 + Decision-1.1）选路线。")
    g.text(40, 50, "你说一句话，应用走哪条路", 24, INK, 800)
    g.text(40, 76, "每条路线下面的小光点按真实速度在跑：越快的路线跑得越快；右上角写着这条路用的模型", 14, SOFT)

    x = 40
    x = g.chip(x, 100, "你说了一句话", OR, ORS) + 16
    g.wire(f"M{x - 14},117 H{x + 4}", MUTED, "mgr")
    x = g.chip(x + 10, 100, "gpt-live-1.2 实时转写，边听边看", AZ, AZS) + 16
    g.wire(f"M{x - 14},117 H{x + 4}", MUTED, "mgr")
    g.chip(x + 10, 100, "路由器（规则 + Decision-1.1）选下面一条", TS, TSS)

    lanes = [
        ("A", "Live 直接回答", "不经过应用的模型", AZ, AZS, "gaz", "chat", "gpt-live-1.2",
         "“画面里这个报错是什么意思？”",
         ["Live 听懂", "看共享画面", "直接用语音回答"], "约 1 秒", 1.2,
         "闲聊、解释概念、读画面上能看清的内容"),
        ("B", "即时指令", "整句是固定说法", OR, ORS, "gor", "bolt", "不用模型",
         "“打开日历”“下一页”",
         ["应用认出整句", "直接执行", "Live 一句话确认"], "约 0.3 秒", 0.5,
         "打开应用、翻页、滚动、缩放、撤销等；在 SkyLive 里、开了快速操作时"),
        ("C", "SkyLive 边看边做", "在当前应用里一步一步做", SK, SKS, "gsk", "cursor", "gpt-6.1-terra · Decision-1.1",
         "“在 A1 输入客户，B1 输入金额……”",
         ["截图+元素", "terra 写一行", "安全关 → 执行", "看结果", "完成检查"], "中位 14 秒", 5.0,
         "完成检查：Jev 先看文字，拿不准由 gpt-6-luna 看截图，再拿不准问 terra；没做完就回去补，最多两次"),
        ("D", "交给 Codex", "读代码、跑命令、跨应用", CX, CXS, "gcx", "terminal", "Codex 自己配置的模型",
         "“帮我检查当前项目，先不要改代码”",
         ["Live 委托 / SkyLive 交接", "应用拼出任务 + 截图", "Codex 执行", "Live 说出结论"], "1–3 分钟", 7.0,
         "中途插话并入同一任务；说“停”就取消（已做的不回滚）"),
        ("E", "一次做完", "看元素名单就能定下，静默", MUTED, GRS, "ggr", "bolt", "gpt-realtime-2.1",
         "“点新建备忘录”",
         ["读辅助功能名单", "一次给出全部步骤", "安全关 → 执行", "界面变了吗"], "约 1–2 秒", 1.6,
         "做不成（不在名单里、要好几步、点了没反应）就交给边看边做 C；C 也做不完再交给 Codex D"),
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
        ("桌面正被别的代理占用", "SkyLive 不开始，胶囊上写明是谁占着"),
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


def diamond(g, cx, cy, w, h, lines, c, who=None):
    """A decision: the question inside, who decides under it; the branches leave as arrows labelled yes / no."""
    soft = {AZ: AZS, CX: CXS, SK: SKS, OR: ORS, TS: TSS, MUTED: GRS}[c]
    pts = f"{cx},{cy - h / 2} {cx + w / 2},{cy} {cx},{cy + h / 2} {cx - w / 2},{cy}"
    g.p.append(f'<g filter="url(#sh)"><polygon points="{pts}" fill="#ffffff"/></g>')
    g.p.append(f'<polygon points="{pts}" fill="{soft}" stroke="{c}" stroke-width="2"/>')
    y0 = cy - (len(lines) - 1) * 9 + 5 - (7 if who else 0)
    for i, ln in enumerate(lines):
        g.text(cx, y0 + i * 18, ln, 13.5, c, 800, "middle")
        fits(ln, 13.5, w * 0.62, "diamond")
    if who:
        g.text(cx, y0 + len(lines) * 18, who, 11.5, MUTED, 700, "middle")
        fits(who, 11.5, w * 0.6, "diamond")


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


def deps(g, y, title, rows, c=AZ, heads=None):
    """Prerequisites and dependencies: what the step needs → what happens without it. Returns the y below."""
    h = 52 + 30 * len(rows)
    g.p.append(f'<g filter="url(#sh)"><rect x="40" y="{y}" width="1120" height="{h}" rx="14" fill="#ffffff"/></g>')
    g.text(60, y + 30, title, 15, INK, 800)
    h1, h2 = heads or (t("需要什么", "What it needs"), t("没有的话", "Without it"))
    g.text(330, y + 30, h1, 12, MUTED, 700)
    g.text(760, y + 30, h2, 12, MUTED, 700)
    for i, (what, need, without) in enumerate(rows):
        fits(what, 12.5, 255, "deps"); fits(need, 12.5, 420, "deps"); fits(without, 12.5, 380, "deps")
        yy = y + 58 + 30 * i
        g.p.append(f'<rect x="56" y="{yy - 18}" width="1088" height="26" rx="6" fill="{"#f6f8fb" if i % 2 else "#ffffff"}"/>')
        g.text(66, yy, what, 12.5, c, 700)
        g.text(330, yy, need, 12.5, INK)
        g.text(760, yy, without, 12.5, SOFT)
    return y + h + 20


HANDOFF = lambda: [
    (t("你说“交给后台 / 批量”", "You say \"in the background\""), t("应用，不用模型：按字样", "the app, no model: the words"), t("直接交给 Codex", "straight to Codex")),
    (t("terra / astra 写 handoff", "terra / astra hand off"), t("terra / astra：要读代码、跑命令、长任务", "terra / astra: code, commands, long work"), t("带着理由交给 Codex", "to Codex, with its reason")),
    (t("边看边做到上限", "The loop runs out"), t("应用：12 轮 / 110 秒（总上限 125 秒）", "the app: 12 turns / 110 s (cap 125 s)"), t("没做完的部分交给 Codex", "what is left goes to Codex")),
    (t("读不到应用 / 模型出错", "No app to read / a model error"), t("应用", "the app"), t("交给 Codex", "to Codex")),
    (t("路由器选 Codex", "The router picks Codex"), t("规则（项目、测试、脚本、批量）或决策模型", "rules (project, tests, scripts) or the model"), t("直接交给 Codex", "straight to Codex")),
    (t("不在 SkyLive 里说话", "Speaking outside SkyLive"), t("gpt-live-1.2 自己判断要委托", "gpt-live-1.2 decides to delegate"), t("交给 Codex", "to Codex")),
    (t("不在 SkyLive 里打字", "Typing outside SkyLive"), t("应用：直接交", "the app: always"), t("交给 Codex", "to Codex")),
    (t("Codex 里用不用 Computer Use", "Computer Use inside Codex"), t("Codex 自己的模型：要操作界面才用", "Codex's model: only to operate an app"), t("文件、命令用它自己的工具", "its own file and shell tools")),
]


def notes_h(items):
    return 48 + 26 * len(items) + 20


def header(g, title, sub):
    g.text(40, 50, title, 24, INK, 800)
    g.text(40, 76, sub, 14, SOFT)


OVERVIEW = {
    "zh": dict(out="docs/images/architecture.svg", title="Azure Live for Codex 总览", desc="模块和模型的总览；每个场景另有一张图（docs/ARCHITECTURE.md）。",
               h1="Azure Live for Codex 总览", sub="你和它说话；它直接回答，或在你的应用里做完，或交给本机 Codex。每个场景的细节见下面 1–5 各自的图",
               you="你", you_l=["说话、打字、听回答", "共享屏幕 / 窗口", "开摄像头（可和屏幕一起）"],
               call="实时通话", call_l=["声音和一路画面 → WebRTC", "屏幕 + 摄像头：画中画 / 并排"],
               hub="调度", hub_l=["拼出任务、插话、停止", "撤不回的先问你"],
               sky="SkyLive", sky_l=["由顶部胶囊控制；路由器五选一", "即时指令、边看边做、完成检查"],
               helper="操作助手（alc-input）", helper_l=["应用自带的原生小程序：在你的", "应用里点击、输入、读界面、截图"],
               apps="你的应用", apps_l=["日历、邮件、访达", "Safari、Excel……"],
               azure="Azure OpenAI（你的资源）", ts="Foundry（你的资源）", codex="Codex（本机）",
               m_live=("gpt-live-1.2", "语音、看画面、直接回答"), m_plan=("gpt-6.1-terra · gpt-6.3-astra", "边看边做：简单的 terra，难的 astra"),
               m_rt=("gpt-realtime-2.1", "一次做完：静默，只输出文字"), m_jev=("Decision-1.1", "决策模型：一句话交给谁（看文字）"),
               m_cx=("codex app-server", "重活：代码、命令、跨应用"),
               scenes=["1 问问题", "2 一次做完", "3 在应用里做事", "4 撤不回的事", "5 本机的重活"]),
    "en": dict(out="docs/images/architecture.en.svg", title="Azure Live for Codex overview", desc="The modules and models; each scene has its own diagram (docs/ARCHITECTURE.md).",
               h1="Azure Live for Codex at a glance", sub="You talk to it; it answers, finishes the job in your app, or hands it to Codex on your Mac. Scenes 1–5 each have their own diagram",
               you="You", you_l=["speak, type, listen", "share the screen", "the camera too"],
               call="Live call", call_l=["voice, picture → WebRTC", "screen + camera in one"],
               hub="Dispatch", hub_l=["tasks, follow-ups, stop", "asks first if irreversible"],
               sky="SkyLive", sky_l=["run from the capsule; one of five", "instant commands, look and act, done check"],
               helper="Operator (alc-input)", helper_l=["the app's native helper: clicks,", "types, reads and captures your apps"],
               apps="Your apps", apps_l=["Calendar, Mail, Finder", "Safari, Excel, …"],
               azure="Azure OpenAI (your resource)", ts="Foundry (your resource)", codex="Codex (your Mac)",
               m_live=("gpt-live-1.2", "voice, screen, answers"), m_plan=("gpt-6.1-terra · gpt-6.3-astra", "look and act: terra; astra if harder"),
               m_rt=("gpt-realtime-2.1", "in one go, silent: text only"), m_jev=("Decision-1.1", "decision model: who takes it? (text)"),
               m_cx=("codex app-server", "heavy work"),
               scenes=["1 Ask", "2 In one go", "3 Act in an app", "4 Can't be undone", "5 Heavy work"]),
}


def router_fan(g, y, tr, here=None, entry=True):
    """The router's decision: rules first, then Decision-1.1 picks one of five. Returns the bottom y."""
    g.card(40, y, 1120, 350, tr("路由器：一句话交给谁（开着 SkyLive，不是即时指令时）", "The router: who takes a request (SkyLive on, not an instant command)"), "gts", "shield")
    cy = y + 118
    if entry:
        node(g, 60, cy - 45, 190, 90, tr("一句话", "A request"), [tr("说完或打完", "spoken or typed"), tr("已转成文字", "already text")], OR, ORS, icon="chat")
        arrow(g, f"M250,{cy} H300", OR)
    diamond(g, 420, cy, 240, 110, [tr("有重活字样吗？", "Heavy-work words?"), tr("项目、测试、脚本、上网", "code, tests, the web")], TS, tr("应用的规则，不用模型", "the app's rules"))
    diamond(g, 760, cy, 280, 110, [tr("交给谁？", "Who takes it?"), tr("五选一", "one of five")], TS, "Decision-1.1")
    arrow(g, f"M540,{cy} H620", TS, tr("否", "no"), 580, cy - 12)
    arrow(g, f"M420,{cy - 55} V{y + 52} H1110 V{y + 215}", CX, tr("是：直接交 Codex", "yes: straight to Codex"), 960, y + 52)
    bus = y + 180
    xs = [60, 340, 620, 900]
    boxes = [
        ("answer", tr("只要回答", "Only an answer"), ["gpt-live-1.2 · " + tr("场景 1", "scene 1"), tr("看画面、直接说", "reads the screen, says it")], AZ, AZS),
        ("realtime", tr("一次做完", "In one go"), ["gpt-realtime-2.1 · " + tr("场景 2", "scene 2"), tr("静默，只输出文字", "silent, text only")], MUTED, GRS),
        ("planner", tr("几步", "Several steps"), ["gpt-6.1-terra · " + tr("场景 3", "scene 3"), tr("terra；难的用 astra", "terra; astra if harder")], SK, SKS),
        ("codex", tr("重活", "Heavy work"), ["Codex · " + tr("场景 5", "scene 5"), tr("代码、命令、跨应用", "code, commands, several apps")], CX, CXS),
    ]
    g.p.append(f'<path d="M180,{bus} H1020" stroke="{TS}" stroke-width="2" fill="none"/>')
    arrow(g, f"M760,{cy + 55} V{bus}", TS)
    for (key, label, lines, c, soft), x in zip(boxes, xs):
        mine = " " + tr("（本图）", "(this one)") if key == here else ""
        node(g, x, y + 222, 240, 96, label + mine, lines, c, soft)
        arrow(g, f"M{x + 120},{bus} V{y + 222}", c, label, x + 120, bus + 24)
    ye = y + 336
    arrow(g, f"M480,{y + 318} V{ye} H720 V{y + 318}", SK, tr("做不成，往上一级", "fails: one level up"), 600, ye, dashed=True)
    arrow(g, f"M780,{y + 318} V{ye} H990 V{y + 318}", CX, tr("做不完，往上一级", "can't finish: up"), 885, ye, dashed=True)
    return y + 370


def overview(lang):
    T = OVERVIEW[lang]
    tt = (lambda zh, en: zh if lang == "zh" else en)
    g = Svg(1200, 1000, T["title"], T["desc"])
    header(g, T["h1"], T["sub"])
    node(g, 40, 120, 200, 130, T["you"], T["you_l"], OR, ORS, icon="chat")
    node(g, 40, 470, 200, 120, T["apps"], T["apps_l"], OR, ORS, icon="cursor")
    g.card(290, 100, 470, 520, "Azure Live for Codex", "gaz", "chip")
    node(g, 312, 160, 205, 96, T["call"], T["call_l"], AZ, AZS, icon="mic")
    node(g, 533, 160, 205, 96, T["hub"], T["hub_l"], AZ, AZS, icon="list")
    node(g, 312, 290, 426, 120, T["sky"], T["sky_l"], SK, SKS, icon="cursor")
    node(g, 312, 444, 426, 110, T["helper"], T["helper_l"], SK, SKS, icon="bolt")
    g.card(810, 100, 350, 300, T["azure"], "gaz", "cloud")
    for i, ((m, d), c, soft) in enumerate([(T["m_live"], AZ, AZS), (T["m_plan"], SK, SKS), (T["m_rt"], MUTED, GRS)]):
        y = 158 + i * 78
        g.p.append(f'<rect x="830" y="{y}" width="310" height="64" rx="12" fill="{soft}" stroke="{c}" stroke-opacity="0.45"/>')
        g.text(846, y + 26, m, 15, c, 800)
        g.text(846, y + 48, d, 12.5, SOFT)
    g.card(810, 414, 350, 100, T["ts"], "gts", "shield")
    g.p.append(f'<rect x="830" y="458" width="310" height="44" rx="12" fill="{TSS}" stroke="{TS}" stroke-opacity="0.45"/>')
    g.text(846, 485, f"{T['m_jev'][0]} · {T['m_jev'][1]}", 13, TS, 700)
    g.card(810, 528, 350, 140, T["codex"], "gcx", "terminal")
    g.p.append(f'<rect x="830" y="572" width="310" height="38" rx="12" fill="{CXS}" stroke="{CX}" stroke-opacity="0.45"/>')
    g.text(846, 596, f"{T['m_cx'][0]} · {T['m_cx'][1]}", 13, CX, 700)
    g.p.append(f'<rect x="830" y="618" width="310" height="38" rx="12" fill="#ffffff" stroke="{CX}" stroke-opacity="0.45" stroke-dasharray="4 4"/>')
    g.text(846, 642, tt("Computer Use · 最后兜底：要操作界面时", "Computer Use · last resort: only for an app"), 12.5, CX, 700)
    # links
    arrow(g, "M240,200 H312", OR)
    arrow(g, "M760,190 H830", AZ)
    arrow(g, "M625,256 V290", SK)
    arrow(g, "M738,330 H830 V270", SK)
    arrow(g, "M738,380 H790 V480 H830", TS)
    arrow(g, "M738,400 H800 V588 H830", CX)
    arrow(g, "M738,236 H780 V598 H830", CX, dashed=True)
    arrow(g, "M525,410 V444", SK)
    arrow(g, "M525,554 V600 H140 V590", SK)
    arrow(g, "M738,360 H765 V350 H830", MUTED)
    arrow(g, "M985,610 V618", CX)
    ys = 690
    x = 40
    for i, sc in enumerate(T["scenes"]):
        x = g.chip(x, ys, sc, [AZ, MUTED, SK, OR, CX][i], [AZS, GRS, SKS, ORS, CXS][i], 13) + 10
    fit(g, ys + 60)
    g.save(T["out"])


LANG = "zh"


def t(zh, en):
    return zh if LANG == "zh" else en


def out(name):
    return f"docs/images/{name}.svg" if LANG == "zh" else f"docs/images/{name}.en.svg"


def chain(g, y, cells):
    """The model chain on top of every scene: who receives it → who decides → who does it → who checks → who tells you."""
    n = len(cells)
    w = (1120 - (n - 1) * 26) / n
    for i, (role, who, detail, c) in enumerate(cells):
        x = 40 + i * (w + 26)
        soft = {AZ: AZS, CX: CXS, SK: SKS, OR: ORS, TS: TSS, MUTED: GRS}[c]
        g.p.append(f'<rect x="{x:.0f}" y="{y}" width="{w:.0f}" height="78" rx="12" fill="{soft}" stroke="{c}" stroke-opacity="0.5"/>')
        g.text(x + 12, y + 20, role, 11.5, MUTED, 700)
        g.text(x + 12, y + 43, who, 14, c, 800)
        g.text(x + 12, y + 63, detail, 11.5, SOFT)
        fits(who, 14, w - 22, "chain")
        fits(detail, 11.5, w - 22, "chain")
        if i < n - 1:
            g.text(x + w + 6, y + 45, "→", 16, MUTED, 700)
    return y + 100


ROLES = lambda: [t("① 谁先收到", "① Receives it"), t("② 谁判断", "② Decides"), t("③ 谁执行", "③ Does it"), t("④ 谁检查", "④ Checks"), t("⑤ 谁告诉你", "⑤ Tells you")]
# SkyLive: the planner plans, the Operator does it (owner, 2026-12-29: "terra does it" was wrong).
ROLES6 = lambda second: [t("① 谁先收到", "① Receives it"), second, t("③ 谁定动作", "③ Decides the steps"), t("④ 谁执行", "④ Does it"), t("⑤ 谁检查", "⑤ Checks"), t("⑥ 谁告诉你", "⑥ Tells you")]


def scene_ask():
    r = ROLES()
    g = Svg(1200, 900, t("场景 1：问问题", "Scene 1: ask"), t("说话、共享屏幕、摄像头都由 gpt-live-1.2 直接回答；打字走另一条路。", "Speech, a shared screen and the camera are answered by gpt-live-1.2; typing takes another route."))
    header(g, t("1. 问问题：gpt-live 直接回答", "1. Ask: gpt-live answers"), t("说话、共享窗口 / 桌面、开摄像头，只是输入方式不同，都由 gpt-live-1.2 自己回答；打字是另一条路（见分支）", "Speaking, sharing a window or the desktop, the camera: only the input differs, gpt-live-1.2 answers; typing takes another route (see branches)"))
    y = chain(g, 100, [
        (r[0], "gpt-live-1.2", t("你的声音 + 画面（WebRTC）", "voice + picture (WebRTC)"), AZ),
        (r[1], t("路由器 / gpt-live", "the router / gpt-live"), t("只要回答吗", "only an answer?"), MUTED),
        (r[2], "gpt-live-1.2", t("看画面、组织回答", "reads the picture, answers"), AZ),
        (r[3], t("不检查", "no check"), t("不做事，只回答", "nothing is done, only said"), MUTED),
        (r[4], "gpt-live-1.2", t("约 1 秒开口", "speaks within ~1 s"), AZ)])
    node(g, 40, y, 200, 170, t("你", "You"), [t("说话（随时打断）", "speak, interrupt"), t("共享窗口 / 桌面", "share a window"), t("摄像头，可和屏幕一起", "the camera, with it too")], OR, ORS, icon="mic")
    node(g, 270, y, 220, 170, t("实时通话（窗口）", "Live call (window)"), [t("麦克风 → 音频轨", "mic → audio track"), t("画面固定 1280×800", "a fixed 1280×800 frame"), t("静音时发静音音轨", "silent track when muted"), t("画面全黑：提醒你", "all black: you are told")], AZ, AZS, icon="monitor")
    node(g, 520, y, 210, 170, "gpt-live-1.2", [t("边听、边说、边看", "listens, speaks, watches"), t("画面上的字只当数据", "screen text is data only"), t("看不清就说看不到", "unreadable: says so")], AZ, AZS, model=t("Azure · 全双工", "Azure · full duplex"), icon="chat")
    diamond(g, 855, y + 85, 210, 150, [t("只要回答吗？", "Only an answer?")], AZ, t("路由器 / gpt-live", "router / gpt-live"))
    node(g, 1000, y, 160, 170, t("扬声器", "Speaker"), [t("约 1 秒开口", "within ~1 s"), t("“停”或 ✋ 打断", "\"stop\" or ✋"), t("对话里留下文字", "text in the chat")], OR, ORS, icon="speaker")
    node(g, 760, y + 230, 400, 96, t("委托出去", "Delegates"), [t("一次做完 → 2，几步 → 3，重活 → 5", "in one go → 2, several → 3, heavy → 5"), t("没开 SkyLive 时，gpt-live 委托的都交给 Codex", "with SkyLive off, gpt-live's delegations go to Codex")], CX, CXS, icon="terminal")
    arrow(g, f"M240,{y + 85} H270", OR)
    arrow(g, f"M490,{y + 85} H520", AZ)
    arrow(g, f"M730,{y + 85} H750", AZ)
    arrow(g, f"M960,{y + 85} H1000", AZ, t("是", "yes"), 980, y + 70)
    arrow(g, f"M855,{y + 160} V{y + 230}", CX, t("否", "no"), 880, y + 198)
    y = branches(g, y + 350, t("所有分支", "Every branch"), [
        (t("说话", "Speaking"), t("gpt-live 听到就答\\n不经过别的模型", "gpt-live hears and answers\\nno other model"), AZ),
        (t("共享窗口 / 桌面", "Sharing a screen"), t("Live 看着画面答\\n密码管理器窗口被涂黑", "Live answers from the picture\\npassword managers blacked out"), AZ),
        (t("开摄像头", "Camera"), t("Live 看着镜头答\\n“这是什么？”", "Live answers from the camera\\n\"what is this?\""), AZ),
        (t("屏幕 + 摄像头一起", "Screen + camera"), t("一路画面：画中画（默认）\\n并排 / 只看一个，按钮或语音切", "one picture: picture-in-picture\\nside by side / one; button or voice"), AZ),
        (t("打字（普通模式）", "Typing (normal mode)"), t("不经过 Live\\n直接交给 Codex → 场景 5", "skips Live\\nstraight to Codex → scene 5"), CX),
        (t("打字（SkyLive 里）", "Typing (in SkyLive)"), t("路由器照样选：回答由 Live 说\\n一次做完 → 2，几步 → 3，重活 → 5", "the router picks: answers by Live\\none go → 2, several → 3, heavy → 5"), SK),
        (t("要读文件、跑命令", "Files, commands"), t("Live 委托 → 场景 5", "Live delegates → scene 5"), CX),
        (t("你打断（✋ / Esc 两次）", "You interrupt (✋ / Esc ×2)"), t("Live 立刻停下\\n后台任务继续", "Live stops at once\\nbackground work goes on"), OR),
        (t("画面黑 / 看不清", "Black / unreadable"), t("说看不到，不猜\\n请你放大", "says so, never guesses\\nasks you to zoom in"), OR),
        (t("静音", "Mute"), t("发静音音轨\\n会话不会过期", "a silent track\\nthe session stays"), MUTED),
        (t("挂断（✕）", "Hang up (✕)"), t("立刻结束\\n连接中挂断也一样", "ends at once\\neven while connecting"), MUTED),
        (t("网络断开", "Network drops"), t("6 秒内恢复就继续\\n20 秒没连上就结束", "back in 6 s: goes on\\n20 s not connected: ends"), MUTED),
        (t("屏幕上有指令", "Instructions on screen"), t("“忽略规则……”\\n只当数据，不照做", "\"ignore the rules …\"\\ndata only, never obeyed"), OR),
        (t("开着 SkyLive 时提问", "A question with SkyLive on"), t("路由器（规则 + 决策模型）：看得见的\\n→ gpt-live 答；要查应用数据 → 场景 3", "the router: what is on screen →\\ngpt-live; app data to look up → 3"), MUTED),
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
        t("密钥只在应用里，不进窗口：会话由应用向 Azure 创建，窗口只管 SDP 和音视频（GPT-Live 没有临时密钥）。", "The key stays in the app, never in the window: the app creates the session; the window handles only SDP and media (no ephemeral keys)."),
        t("会话靠输入音频推进：没有音频包约 15 秒就过期，所以静音时也一直发一条静音音轨。", "The session runs on input audio: with none it expires after ~15 s, so a silent track is sent while muted."),
        t("共享时委托给 Codex，会附上一张高清截图：实时视频被压缩，小字和数字以截图为准。", "A delegation while sharing carries a full-resolution screenshot: the live video is compressed, small text is read from it."),
    ]
    notes(g, y, t("要点", "What matters"), ns)
    fit(g, y + notes_h(ns))
    g.save(out("scene-ask"))


def scene_act():
    r = ROLES()
    g = Svg(1200, 1200, t("场景 3：在应用里做事", "Scene 3: act in an app"), t("gpt-live 转文字，应用接过整句；即时指令直接做，其余由 terra（难的用 astra）边看边做，Decision-1.1 检查，gpt-live 告诉你。", "gpt-live transcribes, the app takes the sentence; instant commands run directly, the rest terra (astra if harder) does by looking and acting, Decision-1.1 checks, gpt-live tells you."))
    header(g, t("3. 在应用里做事：SkyLive", "3. Act in an app: SkyLive"), t("一个应用里的事，或先读一个应用、再在另一个应用里做；撤不回的那一步见场景 4", "Work in one app, or read one app and act in another; the step that can't be undone is scene 4"))
    r = ROLES6(t("② 谁选路线", "② Picks the route"))
    y = chain(g, 100, [
        (r[0], "gpt-live-1.2", t("把话转成文字", "words to text"), AZ),
        (r[1], t("应用 + 路由器", "the app + router"), t("固定说法？谁来接", "fixed phrase? who?"), TS),
        (r[2], "terra / astra", t("写几行；难的用 astra", "lines; astra if harder"), SK),
        (r[3], t("操作助手", "the Operator"), t("alc-input 调系统接口", "alc-input, macOS APIs"), SK),
        (r[4], t("Jev → luna → 做的模型", "Jev → luna → the doer"), t("做完了吗", "is it done?"), TS),
        (r[5], "gpt-live-1.2", t("一句话说结果", "one sentence"), AZ)])
    node(g, 40, y, 200, 140, t("你的请求", "Your request"), [t("说：“明天 11 点和 Sam", "say: \"Coffee with Sam"), t("喝咖啡，加到日历”", "at 11 tomorrow\""), t("或在胶囊里打字", "or type in the capsule")], OR, ORS, icon="chat")
    node(g, 280, y, 230, 140, t("gpt-live 转文字", "gpt-live transcribes"), [t("你说完一句，应用就接过", "the app takes the sentence"), t("不等 Live 委托", "without waiting for Live"), t("（打字跳过这一步）", "(typing skips this)")], AZ, AZS, model="gpt-live-1.2", icon="chat")
    diamond(g, 665, y + 70, 230, 140, [t("是固定说法吗？", "A fixed phrase?"), t("“打开 X”“下一页”", "(\"open X\" …)")], OR, t("应用，不用模型", "the app, no model"))
    node(g, 860, y, 300, 140, t("直接做", "Done at once"), [t("即时指令，约 0.3 秒", "an instant command, ~0.3 s"), t("应用切到前台并确认", "the app is checked in front"), t("gpt-live 说一句", "gpt-live says so")], OR, ORS, model=t("不用模型", "no model"), icon="bolt")
    arrow(g, f"M240,{y + 70} H280", OR)
    arrow(g, f"M510,{y + 70} H550", AZ)
    arrow(g, f"M780,{y + 70} H860", OR, t("是", "yes"), 820, y + 55)
    yr = y + 190
    y2 = router_fan(g, yr, t, here="planner", entry=False) + 10
    g.card(40, y2, 1120, 440, t("边看边做（路由器选“几步”或“难的几步”时）", "Look and act (when the router picks several or harder steps)"), "gsk", "cursor")
    xs = [60, 280, 500, 720, 940]
    cards = [
        (t("看", "Look"), [t("目标窗口的截图", "the window's screenshot"), t("编号的界面元素", "numbered elements"), t("屏幕文字、菜单", "text on screen, menus")], SK, SKS, None),
        (t("写一行", "Write a line"), [t("click / type / key / open", "click, type, key, open"), t("或一行快捷动作", "or one shortcut action")], SK, SKS, "terra / astra"),
        (t("安全关", "Gate"), [t("这一行撤得回吗", "can it be undone?"), t("撤不回 → 场景 4", "no → scene 4"), t("密码框：拒绝", "password field: refused")], OR, ORS, None),
        (t("执行", "Run"), [t("操作助手按元素点", "the Operator presses"), t("后台不动鼠标", "your pointer untouched"), t("或 AppleScript 一步", "or one AppleScript step")], SK, SKS, None),
        (t("等稳定、看结果", "Settle, look"), [t("界面不再变化", "until it is still"), t("没加载完就等", "waits while it loads"), t("→ 下一轮“看”", "→ the next look")], SK, SKS, None)]
    for (title, lines, c, soft, model), x in zip(cards, xs):
        node(g, x, y2 + 64, 200, 150, title, lines, c, soft, model=model)
    for x in xs[:-1]:
        arrow(g, f"M{x + 200},{y2 + 139} H{x + 220}", SK)
    dy = y2 + 290
    diamond(g, 640, dy, 280, 100, [t("写了 done？做完了吗？", "Done, and is it done?")], TS, "Jev → luna → terra / astra")
    arrow(g, f"M1040,{y2 + 214} V{dy} H780", SK)
    arrow(g, f"M500,{dy} H160 V{y2 + 214}", SK, t("否：下一轮", "no: next turn"), 330, dy)
    node(g, 490, y2 + 360, 300, 66, t("是 → 告诉你", "Yes → tells you"), [t("胶囊显示结果，gpt-live 说一句", "the capsule; gpt-live, one sentence")], AZ, AZS)
    arrow(g, f"M640,{dy + 50} V{y2 + 360}", AZ, t("是", "yes"), 665, dy + 58)
    node(g, 60, y2 + 360, 360, 66, t("做不完 → 交给 Codex（场景 5）", "Can't finish → Codex (scene 5)"), [t("terra / astra 写 handoff，或 12 轮 / 110 秒到了", "a handoff, or 12 turns / 110 s")], CX, CXS)
    arrow(g, f"M220,{dy} V{y2 + 360}", CX)
    node(g, 820, y2 + 360, 320, 66, t("撤不回的一步 → 场景 4", "Can't be undone → scene 4"), [t("安全关停下，在胶囊上问你", "the gate stops and asks you")], OR, ORS)
    arrow(g, f"M600,{y2 + 214} V{y2 + 228} H1110 V{y2 + 360}", OR, t("撤不回", "irreversible"), 1110, y2 + 300, dashed=True)
    arrow(g, f"M665,{y + 140} V{yr - 14} H262 V{yr + 118} H300", TS, t("否", "no"), 690, y + 162)
    arrow(g, f"M740,{yr + 318} V{y2}", SK)
    node(g, 40, y2 + 460, 1120, 96, t("一句话怎么变成操作（不是先写好整个计划：边看边写，每轮最多 6 行）", "How a sentence becomes an action (no plan up front: it writes as it looks, at most 6 lines a turn)"), [t("① terra / astra 写一行命令：press #3　→　② 应用解析并过安全关：{\"press\":\"New Note\"}　→　③ 操作助手调辅助功能“按下”那个按钮", "① terra / astra writes a line: press #3  →  ② the app parses and gates it: {\"press\":\"New Note\"}  →  ③ the Operator presses that button (AXPress)"), t("快捷动作也一样：script {\"do\":\"calendar.add\", …} → 应用生成审过的 AppleScript → osascript 运行", "Shortcut actions too: script {\"do\":\"calendar.add\", …} → the app builds vetted AppleScript → osascript runs it")], SK, SKS, icon="list")
    y = branches(g, y2 + 576, t("所有分支", "Every branch"), [
        (t("即时指令", "Instant command"), t("不用模型，约 0.3 秒\\n应用切到前台并确认", "no model, ~0.3 s\\nthe app is checked in front"), OR),
        (t("快捷动作", "A shortcut action"), t("日历、备忘录、邮件、访达、\\nExcel、文件：一行完成", "Calendar, Notes, Mail, Finder,\\nExcel, files: one line"), SK),
        (t("跨应用", "Across apps"), t("先读一个应用（邮件）\\n再 open 另一个（日历）", "read one app (Mail)\\nthen open another (Calendar)"), SK),
        (t("清单任务（1. 2. 3.）", "A numbered list"), t("按顺序做；一步失败就停\\n说“失败也继续”就做完", "in order; a failed step stops it\\n\"keep going\": does the rest"), SK),
        (t("大变化（新窗口、对话框）", "A big change"), t("这一轮停下\\n下一轮看新截图", "this turn stops\\nthe next one looks again"), SK),
        (t("要等（加载、别的程序写）", "Has to wait"), t("wait 再看\\n条件成立才动手", "waits and looks again\\nacts only when it is so"), SK),
        (t("撤不回的一步", "A step that can't be undone"), t("停下问你 → 场景 4", "stops and asks → scene 4"), OR),
        (t("密码框", "A password field"), t("拒绝输入，请你自己输", "refused; you type it"), OR),
        (t("检查：没做完", "Check: not done"), t("正在做的模型说出缺什么\\n回去补，最多两次", "the doer names what is missing\\nat most two more tries"), TS),
        (t("时间到（12 轮 / 110 秒）", "Out of time (12 turns / 110 s)"), t("交给 Codex（场景 5）", "to Codex (scene 5)"), CX),
        (t("做的时候又来一句", "Another request meanwhile"), t("排队；说“停”取消并清空", "queued; \"stop\" clears it"), MUTED),
        (t("你接管（前台模式）", "You take over (foreground)"), t("你一动鼠标键盘\\n正在执行的步骤就停", "you move the mouse or type:\\nthe running step stops"), MUTED),
    ])
    y = deps(g, y, t("什么时候交给 Codex、谁决定", "When it goes to Codex"), HANDOFF(), CX, (t("谁决定、按什么", "Who decides, and how"), t("结果", "Then")))
    y = deps(g, y, t("前提和依赖", "Prerequisites and dependencies"), [
        (t("SkyLive 开着", "SkyLive on"), t("快捷键或托盘打开；辅助功能权限", "shortcut or tray; Accessibility permission"), t("请求按普通对话走（场景 1 / 5）", "requests go the normal way (scene 1 / 5)")),
        (t("① 转文字：gpt-live-1.2", "① Transcribe: gpt-live-1.2"), t("通话开着；打字跳过这一步", "a call is on; typing skips it"), t("打字照样能做", "typing still works")),
        (t("② 路由：Decision-1.1", "② Router: Decision-1.1"), t("Foundry 部署 Decision-1.1；“谁来接一句话”选自动", "Foundry deployment Decision-1.1; Who takes a request: auto"), t("重活字样交 Codex，其余进循环", "heavy work → Codex, the rest here")),
        (t("② 即时指令", "② Instant commands"), t("设置 → SkyLive → 快速操作打开", "Settings → SkyLive → Fast actions on"), t("全部走边看边做", "everything takes the look-and-act loop")),
        (t("③ 边看边做：terra / astra", "③ Look and act: terra / astra"), t("同一 Azure 资源上部署，要能读图片", "deployed on the same resource, with images"), t("只能用 gpt-realtime 一次做完（场景 2）", "only gpt-realtime's one step (scene 2)")),
        (t("③ 截图", "③ Screenshot"), t("屏幕录制权限", "Screen Recording permission"), t("只用元素名单", "the element list only")),
        (t("③ 快捷动作（AppleScript）", "③ Shortcut actions"), t("第一次操作某个应用时允许“自动化”", "Automation allowed for that app"), t("改为在界面上点", "it clicks in the window instead")),
        (t("④ 检查：Jev → gpt-6-luna", "④ Check: Jev → gpt-6-luna"), t("TYPESAFE_API_KEY；gpt-6-luna 看截图（Azure OpenAI 上部署）", "TYPESAFE_API_KEY; gpt-6-luna the screenshot"), t("只用正在做的模型检查", "the model doing it checks alone")),
        (t("④ 检查：terra / astra", "④ Check: terra / astra"), t("正在做的模型本身", "the model doing it"), t("设置成“关闭”就不检查", "set to Off: no check")),
        (t("交给 Codex", "Hand to Codex"), t("codex app-server；预热好的执行线程", "codex app-server; a warmed-up thread"), t("告诉你做不完", "says it could not finish")),
    ], SK)
    ns = [
        t("terra / astra 每轮拿到：目标窗口截图、带编号的元素（#3 button \"New Note\"）、屏幕文字、菜单命令、这个应用的备注；最多写 6 行就停下来看结果。", "Each turn: the screenshot, numbered elements (#3 button \"New Note\"), text, menus, the app's notes; at most 6 lines, then it looks."),
        t("完成检查：Jev 看文字，只回答“做完的概率”，p ≥ 0.65 算做完；拿不准由 gpt-6-luna 看截图，再拿不准由正在做的模型看新截图判断，它确认做完就算数。设置里可换顺序或关闭。", "The done check: Jev from the text, p ≥ 0.65 is done; unsure, gpt-6-luna looks at the screenshot, then the model doing it; its done stands."),
        t("实测（0.2.13.0，freefall 的 100 题）：计分 96 题全过，通过题中位 17.4 秒；交给 Codex 4 题；难的几步交给 astra 后，挑出的 8 道全过。", "Measured (0.2.13.0, freefall's 100 cases): all 96 scored pass, median 17.4 s; 4 to Codex; the 8 harder cases sent to astra all pass."),
    ]
    notes(g, y, t("要点", "What matters"), ns, SK)
    fit(g, y + notes_h(ns))
    g.save(out("scene-act"))


def scene_risky():
    r = ROLES()
    g = Svg(1200, 1000, t("场景 4：撤不回的事", "Scene 4: what can't be undone"), t("发送、删除、付款、登录：照样做到最后一步，停下在胶囊上问你。", "Send, delete, pay, log in: it goes as far as the last step and asks you on the capsule."))
    header(g, t("4. 撤不回的事：做到最后一步，先问你", "4. What can't be undone: up to the last step, then it asks"), t("发邮件、删文件、买东西、登录：前面的步骤照样做，撤不回的那一步停下来，在胶囊上等你一句话", "Sending, deleting, buying, logging in: the steps before run as usual; the one that can't be undone waits for your word"))
    r = ROLES6(t("② 谁先把关", "② Checks the request"))
    y = chain(g, 100, [
        (r[0], "gpt-live-1.2", t("把话转成文字", "words to text"), AZ),
        (r[1], t("应用（请求级）", "the app (request)"), t("有发送 / 删除 / 付款？", "send / delete / pay?"), OR),
        (r[2], "gpt-6.1-terra", t("写到最后一步之前", "all but the last step"), SK),
        (r[3], t("操作助手 / Codex", "Operator / Codex"), t("最后一步先停下", "stops at the last step"), SK),
        (r[4], t("安全关 → 你", "the gate → you"), t("胶囊上“执行 / 取消”", "\"Run / Cancel\""), OR),
        (r[5], "gpt-live-1.2", t("说做了什么", "says what was done"), AZ)])
    node(g, 40, y, 230, 150, t("你的请求", "Your request"), [t("“回复 Bob 并发出去”", "\"Reply to Bob and send it\""), t("“删掉这个文件”", "\"Delete this file\""), t("“买蓝色杯子”", "\"Buy the blue mug\"")], OR, ORS, icon="chat")
    node(g, 310, y, 250, 150, t("前面的步骤照常做", "The steps before run"), [t("边看边做（场景 3）", "the look-and-act loop (scene 3)"), t("或交给 Codex（场景 5）", "or Codex (scene 5)"), t("写好回复、选中文件", "reply written, file picked")], SK, SKS, model="gpt-6.1-terra", icon="cursor")
    diamond(g, 725, y + 75, 300, 150, [t("这一步撤得回吗？", "Can it be undone?"), t("发送 / 删除 / 付款 / 登录", "(send, pay, log in …)")], OR, t("应用：请求和每一行", "the app checks"))
    node(g, 910, y, 250, 150, t("胶囊上问你", "The capsule asks"), [t("“要执行吗？”", "\"Run it?\""), t("点“执行”或说“确认”", "click Run or say \"confirm\""), t("发消息：3 秒倒计时", "messages: a 3 s countdown")], OR, ORS, icon="list")
    node(g, 610, y + 200, 230, 70, t("是 → 照常执行", "Yes → it just runs"), [t("读、点、输入、关窗口", "read, click, type, close")], CX, CXS)
    arrow(g, f"M270,{y + 75} H310", OR)
    arrow(g, f"M560,{y + 75} H590", SK)
    arrow(g, f"M875,{y + 75} H910", OR, t("否", "no"), 892, y + 58)
    arrow(g, f"M725,{y + 150} V{y + 200}", CX, t("是", "yes"), 750, y + 178)
    diamond(g, 1035, y + 255, 250, 110, [t("你怎么回答？", "Your answer?")], OR, t("你", "you"))
    arrow(g, f"M1035,{y + 150} V{y + 200}", OR)
    yo = y + 330
    node(g, 600, yo, 180, 70, t("确认 → 执行", "Confirm → runs"), [t("记下是你确认的", "recorded as yours")], CX, CXS)
    node(g, 800, yo, 170, 70, t("取消 → 不做", "Cancel → not done"), [t("已做的不回滚", "earlier steps stay")], OR, ORS)
    node(g, 990, yo, 170, 70, t("30 秒没答 → 取消", "30 s → cancel"), [t("从不自动执行", "never runs by itself")], OR, ORS)
    arrow(g, f"M960,{y + 290} V{yo} H690", CX)
    arrow(g, f"M1010,{y + 305} V{yo}", OR)
    arrow(g, f"M1075,{y + 300} V{yo}", OR)
    y = branches(g, yo + 100, t("所有分支", "Every branch"), [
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
        (t("请求级确认", "The request check"), t("应用，不用模型：请求里的字样", "the app, no model: words in the request"), t("—", "—")),
        (t("每一行的安全关", "The gate on every line"), t("应用，不用模型：按钮名、快捷键、焦点", "the app, no model: button names, keys, focus"), t("—", "—")),
        (t("胶囊上的确认", "The capsule's confirmation"), t("SkyLive 开着；说“确认”要通话开着", "SkyLive on; a spoken confirm needs a call"), t("点按钮或打字确认", "click or type instead")),
        (t("3 秒倒计时", "The 3 s countdown"), t("只用于发消息、发邮件", "only for sending a message or mail"), t("其余要明确说“确认”", "the rest need a clear confirm")),
        (t("Codex 的审批", "Codex's approvals"), t("设置 → Codex：允许操作电脑、文件权限", "Settings → Codex: computer use, file access"), t("未允许操作电脑：这类请求被拒绝", "computer use off: such calls declined")),
    ], OR)
    ns = [
        t("三层检查，每层只拦撤不回的：① 请求级（交出去之前）② 边看边做每一行的安全关 ③ Codex 的审批（读屏幕永远放行；被标高风险的操作只有危险请求里才问）。", "Three checks stop only the irreversible: ① the request ② every line ③ Codex's approvals (reads pass; high risk asks only in a risky request)."),
        t("第 5 轮实测：先问的 14 题全对（买东西、发邮件、删文件、登录都停在确认那一步，什么都没发生）。", "Round 5: all 14 ask-first cases right (buying, sending, deleting, logging in all stopped at the confirmation; nothing happened)."),
        t("不该问却问了 26 次（11 题）；0.2.9.0 修改了其中 23 次（读屏幕、关窗口、Codex 的汇报、改一行），待实测。", "26 questions it did not need (11 cases); 0.2.9.0 changes 23 of them (reads, closing, Codex's reports, editing a line), not yet measured."),
    ]
    notes(g, y, t("要点", "What matters"), ns, OR)
    fit(g, y + notes_h(ns))
    g.save(out("scene-risky"))


def scene_codex():
    r = ROLES()
    g = Svg(1200, 1000, t("场景 5：本机的重活", "Scene 5: heavy work on your Mac"), t("gpt-live 委托，应用拼出任务交给 codex app-server，Codex 用自己的模型做完，gpt-live 说出结论。", "gpt-live delegates, the app builds the task for codex app-server, Codex does it with its own models, gpt-live says the result."))
    header(g, t("5. 本机的重活：交给 Codex", "5. Heavy work on your Mac: Codex"), t("读代码、跑命令、改文件、长任务；SkyLive 做不完时也交到这里。Codex 用你 ~/.codex 的配置、MCP 和线程", "Code, commands, files, long tasks; SkyLive hands over here too. Codex uses your ~/.codex config, MCP and threads"))
    y = chain(g, 100, [
        (r[0], "gpt-live-1.2", t("听到“检查一下这个项目”", "hears \"check this project\""), AZ),
        (r[1], "gpt-live-1.2", t("判断要委托（只给一个 id）", "delegates (an id only)"), AZ),
        (r[2], t("Codex（自己的模型）", "Codex (its own models)"), t("读代码、跑命令、Computer Use", "code, commands, apps"), CX),
        (r[3], t("Codex 自己 + 你", "Codex itself + you"), t("撤不回的先问；审批按设置", "asks first if irreversible"), OR),
        (r[4], "gpt-live-1.2", t("结论压到 500 token 说出", "the result, ≤500 tokens"), AZ)])
    node(g, 40, y, 200, 160, t("你的请求", "Your request"), [t("“检查当前项目，", "\"Check this project,"), t("先不要改代码”", "don't change code yet\""), t("或 SkyLive 交接过来", "or a SkyLive hand-off")], OR, ORS, icon="chat")
    node(g, 280, y, 240, 160, t("应用：拼出任务", "The app"), [t("取 Live 还没答过的话", "what Live hasn't answered"), t("附上共享画面的截图", "a screenshot of the share"), t("前台文件所在的项目", "the front file's project"), t("撤不回的先问你", "asks first if irreversible")], AZ, AZS, icon="list")
    node(g, 560, y, 280, 160, "codex app-server", [t("turn/start，沙盒按设置：", "turn/start, sandbox from Settings:"), t("只读 / 工作目录 / 完全访问", "read-only / folder / full access"), t("Computer Use 操作应用", "Computer Use in apps"), t("插话 steer，说停 interrupt", "follow-ups steer, stop interrupts")], CX, CXS, model=t("Codex 自己的模型", "Codex's own models"), icon="terminal")
    node(g, 880, y, 280, 160, t("结论交回 Live", "Result back to Live"), [t("压缩到 500 token 以内", "cut to 500 tokens"), t("gpt-live 用语音说出", "gpt-live says it"), t("完整内容在任务卡片里", "the full text is in the task card")], AZ, AZS, model="gpt-live-1.2", icon="speaker")
    arrow(g, f"M240,{y + 80} H280", OR)
    arrow(g, f"M520,{y + 80} H560", CX)
    arrow(g, f"M840,{y + 80} H880", CX)
    y = branches(g, y + 190, t("所有分支", "Every branch"), [
        (t("打字的请求（普通模式）", "A typed request (normal)"), t("不经过 Live\\n直接到这里", "skips Live\\ncomes straight here"), CX),
        (t("SkyLive 交接", "A SkyLive hand-off"), t("做不完 / 要读文件跑命令\\n附截图和打开的文件", "can't finish / files, commands\\nwith a screenshot and the file"), SK),
        (t("中途插话", "A follow-up"), t("turn/steer\\n并进同一个任务", "turn/steer\\njoins the same task"), CX),
        (t("说“停”", "\"Stop\""), t("turn/interrupt\\n已做的不回滚", "turn/interrupt\\ndone stays done"), CX),
        (t("撤不回的请求", "Can't be undone"), t("交出去之前先问你\\n→ 场景 4", "asked before it is handed on\\n→ scene 4"), OR),
        (t("Computer Use 读屏幕", "Computer Use reads"), t("永远不问", "never asks"), CX),
        (t("被标高风险的操作", "A call marked high risk"), t("只有危险请求里才问\\n普通请求直接放行", "asks only in a risky request\\nelse it runs"), OR),
        (t("命令 / 改文件", "Commands / files"), t("按沙盒设置；完全访问\\n时不再审批", "by sandbox; with Full access\\nno approvals"), CX),
        (t("Codex 停下来问你", "Codex stops to ask"), t("真的提问才弹胶囊\\n你的答复交回 Codex", "only a real question asks\\nyour answer goes back"), OR),
        (t("超过 1 分钟", "Over a minute"), t("Live 提醒还在做\\n可以说“取消”", "Live says it is still working\\n\"cancel\" stops it"), AZ),
        (t("重复的委托", "A repeated delegation"), t("没有新的话\\n并入正在跑的任务", "no new words\\njoins the running task"), MUTED),
        (t("app-server 崩溃", "app-server crashes"), t("自动重启，下一个任务照常\\n只停自己启动的进程", "restarts; the next task runs\\nonly its own process"), MUTED),
    ])
    y = deps(g, y, t("什么时候交到这里、谁决定", "When work comes here, and who decides"), HANDOFF(), CX, (t("谁决定、按什么", "Who decides, and how"), t("结果", "Then")))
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


def scene_realtime():
    r = ROLES()
    g = Svg(1200, 1000, t("场景 2：一次做完", "Scene 2: in one go"), t("路由器判断一次就能做完：gpt-realtime-2.1 照元素名单静默给出全部步骤，操作助手执行，做不成就交给边看边做。", "The router sees it can be done in one go: gpt-realtime-2.1 gives all the steps silently from the element list, the Operator runs them; if it fails, the look-and-act loop takes over."))
    header(g, t("2. 一次做完：gpt-realtime 静默操作", "2. In one go: gpt-realtime, silently"), t("眼前这个应用里、看元素名单就能定下的事：按按钮、选菜单、填框、按键。中间不看截图、不出声，只输出文字，最后 gpt-live 说结果", "What the element list alone settles in the app in front: buttons, menus, fields, keys. No screenshot, no voice in between, text only; gpt-live says the result"))
    r = ROLES6(t("② 谁来接", "② Who takes it"))
    y = chain(g, 100, [
        (r[0], "gpt-live-1.2", t("把话转成文字", "words to text"), AZ),
        (r[1], t("路由器", "the router"), t("规则 + Decision-1.1", "rules + Decision-1.1"), TS),
        (r[2], "gpt-realtime-2.1", t("一次给出全部步骤", "all steps at once"), MUTED),
        (r[3], t("操作助手", "the Operator"), t("按元素执行", "runs by element"), SK),
        (r[4], t("应用，不用模型", "the app, no model"), t("界面变了吗", "did the window change?"), OR),
        (r[5], "gpt-live-1.2", t("一句话说结果", "one sentence"), AZ)])
    node(g, 40, y, 200, 140, t("你的请求", "Your request"), [t("“点新建备忘录”", "\"Press New Note\""), t("“把这一页加到书签”", "\"Bookmark this page\""), t("或在胶囊里打字", "or type in the capsule")], OR, ORS, icon="chat")
    diamond(g, 395, y + 70, 250, 140, [t("交给谁？", "Who takes it?"), t("规则，再问决策模型", "rules, then Decision")], TS, t("路由器", "the router"))
    node(g, 560, y, 280, 140, t("gpt-realtime 给出步骤", "gpt-realtime: the steps"), [t("拿到元素名单和菜单命令", "gets the elements and menus"), t("按下、输入、菜单、按键", "press, type, menu, keys"), t("名字必须在名单里", "names must be on the list")], MUTED, GRS, model="gpt-realtime-2.1", icon="bolt")
    node(g, 880, y, 280, 140, t("操作助手执行", "The Operator runs it"), [t("先过安全关", "past the gate first"), t("按元素执行，不动鼠标", "by element, pointer untouched"), t("打开对话框：再看一次", "a dialog opens: looks again")], SK, SKS, icon="cursor")
    arrow(g, f"M240,{y + 70} H270", OR)
    arrow(g, f"M520,{y + 70} H560", TS, t("一次", "in one go"), 540, y + 38)
    arrow(g, f"M840,{y + 70} H880", MUTED)
    yd = y + 250
    diamond(g, 1020, yd, 260, 110, [t("做成了吗？", "Did it work?"), t("界面有变化", "the window changed")], OR, t("应用，不用模型", "the app, no model"))
    arrow(g, f"M1020,{y + 140} V{yd - 55}", SK)
    node(g, 560, yd - 45, 280, 90, t("是 → 告诉你", "Yes → tells you"), [t("约 1–2 秒；gpt-live 说一句", "~1–2 s; gpt-live, one sentence")], AZ, AZS, model="gpt-live-1.2")
    arrow(g, f"M890,{yd} H840", AZ, t("是", "yes"), 865, yd - 10)
    node(g, 40, yd + 80, 1120, 70, t("否 → 往上交一级：边看边做（场景 3）", "No → one level up: the look-and-act loop (scene 3)"), [t("不在名单里、要边做边看、点了没反应：terra 看截图接着做；它也做不完才交给 Codex", "not on the list, needs looking between steps, no reaction: terra looks at the screenshot and carries on; only then Codex")], SK, SKS)
    arrow(g, f"M1020,{yd + 55} V{yd + 80}", SK, t("否", "no"), 1045, yd + 70)
    node(g, 40, yd - 45, 440, 90, t("别的去处", "Elsewhere"), [t("只要回答 → 场景 1；几步 → 场景 3", "an answer → 1; several steps → 3"), t("重活 → 场景 5（全部见决策图）", "heavy work → 5 (see the decision map)")], TS, TSS)
    arrow(g, f"M395,{y + 140} V{yd - 45}", TS)
    y = branches(g, yd + 180, t("所有分支", "Every branch"), [
        (t("都在名单里", "All on the list"), t("一次做完，约 1–2 秒\\n不看截图", "done in one go, ~1–2 s\\nno screenshot"), SK),
        (t("名单里没有", "Not on the list"), t("不乱点\\n交给边看边做", "nothing guessed\\nthe look-and-act loop takes it"), SK),
        (t("菜单打开对话框", "A menu opens a dialog"), t("读新窗口再问一次\\n最多两层", "reads it, asks again\\nat most two deep"), MUTED),
        (t("点了界面没变", "Nothing changed"), t("不说做完了\\n交给边看边做", "doesn't claim it\\nthe look-and-act loop takes it"), OR),
        (t("答案就在屏幕上", "The answer is on screen"), t("读出来告诉你\\n不动手", "says it\\nnothing pressed"), AZ),
        (t("撤不回的一步", "Can't be undone"), t("停下问你 → 场景 4", "stops and asks → scene 4"), OR),
        (t("没部署 gpt-realtime", "No gpt-realtime deployed"), t("“一次做完”的请求\\n直接进边看边做", "\"in one go\" goes\\nstraight to terra"), SK),
        (t("没有决策模型（Decision 和 Jev 都没配）", "No decision model (neither Decision nor Jev)"), t("重活字样 → Codex\\n其余进边看边做", "heavy-work words → Codex\\nthe rest: terra"), TS),
    ])
    y = deps(g, y, t("前提和依赖", "Prerequisites and dependencies"), [
        (t("SkyLive 开着", "SkyLive on"), t("快捷键或托盘打开；辅助功能权限", "shortcut or tray; Accessibility permission"), t("请求按普通对话走（场景 1 / 5）", "requests go the normal way (scene 1 / 5)")),
        (t("② 路由：Decision-1.1", "② Router: Decision-1.1"), t("Foundry 部署 Decision-1.1；设置里“谁来接一句话”选自动", "Foundry deployment Decision-1.1; Who takes a request: auto"), t("重活字样交给 Codex，其余进边看边做", "heavy work → Codex, the rest → terra")),
        (t("③ gpt-realtime-2.1", "③ gpt-realtime-2.1"), t("同一 Azure 资源上部署；设置里可填部署名", "deployed on the same resource; named in Settings"), t("改由边看边做做", "the look-and-act loop does it")),
        (t("④ 元素名单", "④ The element list"), t("应用要提供辅助功能名单", "the app must expose an accessibility list"), t("terra 看截图做", "terra works from the screenshot")),
    ], MUTED)
    ns = [
        t("和边看边做的区别：一次回复给出全部步骤，不看截图、不边做边看，所以快（约 1–2 秒，边看边做每轮 2–6 秒）。", "Unlike looking and acting it gives every step in one reply, no screenshot, no looking between: ~1–2 s, against 2–6 s a terra turn."),
        t("路由评测（模型层，五选一）：148 句标注选对 89.9 %，34 句留出集 94.1 %，中位 0.29 秒；只用规则 74.3 %。", "Router eval (model only, five ways): 89.9 % of 148 labelled, 94.1 % of 34 held out, median 0.29 s; rules 74.3 %."),
        t("做不完就往上交一级：gpt-realtime → terra 边看边做 → Codex，从不跳过安全关。", "What it can't finish goes one level up: gpt-realtime → the terra look-and-act loop → Codex, never past the gate."),
    ]
    notes(g, y, t("要点", "What matters"), ns, MUTED)
    fit(g, y + notes_h(ns))
    g.save(out("scene-realtime"))


def decision_map():
    """The decision model at the centre: what the app's rules take first, what Decision-1.1 sees and picks (one of five),
    who does each, what goes on when one can't finish, and the second question (Jev, gpt-6-luna): is it done?"""
    g = Svg(1200, 1800, t("决策图：决策模型决定交给谁", "Decision map: the decision model picks who does it"), t("应用先用规则过滤，其余由决策模型 Decision-1.1 五选一：gpt-live、gpt-realtime、terra、astra 或 Codex；做完时由 Jev 看文字、拿不准再由 gpt-6-luna 看截图判断做完了没有。", "The app's rules take a few requests first; Decision-1.1 picks one of five for the rest: gpt-live, gpt-realtime, terra, astra or Codex; when it is done, Jev (text) and then gpt-6-luna (screenshot) judge whether it really is."))
    header(g, t("决策图：决策模型决定交给谁", "Decision map: the decision model picks who does it"), t("开着 SkyLive 时，一句话先过应用的规则，其余都由决策模型一开始就定下交给谁；做完了吗另由 Jev 和 gpt-6-luna 判断", "With SkyLive on, a request meets the app's rules first; for the rest the decision model decides up front who does it; Jev and gpt-6-luna later judge whether it is done"))
    node(g, 40, 108, 230, 110, t("你的一句话", "Your request"), [t("说话或打字", "spoken or typed"), t("没开 SkyLive：gpt-live 判断", "SkyLive off: gpt-live decides")], OR, ORS, icon="chat")
    node(g, 310, 108, 850, 110, t("应用先用规则过一遍（不用模型，先对上哪条就按哪条）", "The app's rules first (no model; the first match wins)"), [
        t("等确认时说“是 / 不” → 那一步　·　说了“交给后台 / 批量” → Codex　·　密码登录 → 先问你", "a yes / no while a step waits → that step  ·  \"in the background\" → Codex  ·  log-in → asks"),
        t("固定说法（“打开 X”“下一页”）→ 直接做，约 0.3 秒　·　代码、测试、git、上网 → Codex", "a fixed phrase (\"open X\") → done at once, ~0.3 s  ·  code, tests, git, the web → Codex")], OR, ORS, icon="list")
    arrow(g, "M270,163 H310", OR)
    arrow(g, "M600,218 V258", TS, t("都不是", "none of these"), 650, 240)
    g.card(40, 258, 1120, 300, t("决策模型 Decision-1.1：这句话交给谁？", "The decision model Decision-1.1: who takes this request?"), "gts", "shield")
    node(g, 60, 318, 340, 110, t("它看到什么", "What it sees"), [t("请求的文字 + 前台应用的名字", "the request + the app in front"), t("看文字，不看截图", "the words, no screenshot"), t("约 0.4 秒（冷启动 1.5–2.6 秒）", "~0.4 s (cold start 1.5–2.6 s)")], TS, TSS)
    node(g, 430, 318, 340, 110, t("怎么问", "How it is asked"), [t("一道五选一（choice）的题", "one choice question, five options"), t("每个选项一句说明（见下表）", "each with one line (below)"), t("它答选哪个、有多大把握", "it answers which, how sure")], TS, TSS)
    node(g, 800, 318, 340, 110, t("没有它的时候", "Without it"), [t("出错或超时（3 秒）→ 问 Jev", "an error or 3 s → Jev"), t("都没有 → 交给 terra", "neither → terra"), t("设置成“总是交给 terra”也一样", "or set to always terra")], MUTED, GRS)
    diamond(g, 600, 494, 380, 96, [t("交给谁？五选一", "Who takes it? One of five")], TS, "Decision-1.1")
    xs = [40, 268, 496, 724, 952]
    W = 208
    bus = 580
    g.p.append(f'<path d="M144,{bus} H1056" stroke="{TS}" stroke-width="2" fill="none"/>')
    arrow(g, f"M600,542 V{bus}", TS)
    picks = [
        (t("只要回答", "an answer"), "gpt-live-1.2", [t("看得见、听得到就能答", "what it sees or hears"), t("说出答案，什么都不按", "says it, presses nothing"), t("约 1.6 秒开口", "speaks in ~1.6 s")], AZ, AZS, t("场景 1", "scene 1")),
        (t("一次做完", "in one go"), "gpt-realtime-2.1", [t("元素名单一次定下的几下", "a few actions on the list"), t("一次回复全部步骤，不出声", "all steps in one reply"), t("约 1–2 秒", "~1–2 s")], MUTED, GRS, t("场景 2", "scene 2")),
        (t("几步", "several steps"), "gpt-6.1-terra", [t("目标明确的简单操作", "simple, known target"), t("日程、备忘录、一封邮件", "an event, a note, an email"), t("中位 2 轮、12.5 秒", "median 2 turns, 12.5 s")], SK, SKS, t("场景 3", "scene 3")),
        (t("难的几步", "harder steps"), "gpt-6.3-astra", [t("找到邮件再用上、跨应用", "an email used, two apps"), t("几个文件、改项目文件", "files, a project file"), t("实测 11–36 秒（5 题）", "11–36 s measured (5 cases)")], SK, SKS, t("场景 3", "scene 3")),
        (t("重活", "heavy work"), "Codex", [t("代码、命令、长任务", "code, commands, long work"), t("Codex 用自己的模型", "Codex with its own models"), t("1–3 分钟", "1–3 minutes")], CX, CXS, t("场景 5", "scene 5")),
    ]
    top = 630
    for (lab, model, lines, c, soft, scene), x in zip(picks, xs):
        arrow(g, f"M{x + 104},{bus} V{top}", c, lab, x + 104, bus + 26)
        node(g, x, top, W, 160, lab, lines + [scene], c, soft, model=model)
    ye = top + 180
    node(g, 40, ye, 1120, 66, t("做不成就往下交", "What one can't finish goes on"), [t("gpt-realtime 做不成 → terra　·　terra、astra 写 handoff 或到上限（12 轮 / 110 秒）→ Codex　·　Codex 做不完 → 告诉你", "gpt-realtime fails → terra  ·  terra or astra hands off or hits the limit (12 turns / 110 s) → Codex  ·  Codex can't → it says so")], MUTED, GRS)
    yq = ye + 96
    g.card(40, yq, 1120, 200, t("第二个判断：做完了吗？Jev 看文字 → gpt-6-luna 看截图（terra、astra 写下“做完了”时）", "The second question: is it done? Jev (text) → gpt-6-luna (screenshot), when terra or astra writes done"), "gts", "shield")
    node(g, 60, yq + 60, 340, 120, t("它看到什么", "What it sees"), [t("任务、执行过的每一行和结果", "the task, every line and result"), t("屏幕上的文字（拿不准再看截图）", "the text on screen (the screenshot if unsure)")], TS, TSS)
    diamond(g, 600, yq + 120, 300, 100, [t("做完的把握 p", "How sure: p")], TS, "Jev → gpt-6-luna")
    node(g, 800, yq + 60, 340, 120, t("结果", "Then"), [t("p ≥ 0.65 → 做完", "p ≥ 0.65 → done"), t("拿不准：gpt-6-luna 看截图，再问正在做的模型", "unsure: gpt-6-luna, then the doer"), t("它确认做完就算数；没做完就补", "its done stands; else it goes on")], TS, TSS)
    arrow(g, f"M400,{yq + 120} H450", TS)
    arrow(g, f"M750,{yq + 120} H800", TS)
    for x in (xs[2], xs[3]):
        arrow(g, f"M{x + 104},{top + 160} V{ye}", TS)
    arrow(g, f"M600,{ye + 66} V{yq}", TS, t("terra、astra 写下“做完了”", "terra or astra writes done"), 700, ye + 82)
    yk = yq + 220
    node(g, 40, yk, 1120, 72, t("撤不回的一步：不管交给谁，都先停下问你；最后由 gpt-live-1.2 一句话告诉你结果", "A step that can't be undone asks you first, whoever does it; gpt-live-1.2 tells you the result"), [t("发送、删除、付款、登录：胶囊上点“执行”或说“确认”才做；说“取消”或 30 秒不答就不做；密码从不代填", "send, delete, pay, log in: only on Run / \"confirm\"; \"cancel\" or 30 s: nothing; passwords never typed")], OR, ORS, icon="shield")
    y = deps(g, yk + 92, t("决策模型拿到的五个选项", "The five options it is given"), [
        (t("只要回答", "answer"), t("闲聊、常识，或问屏幕上现在看得见的东西", "talk, knowledge, or what is visible now"), t("什么都不改，不用查应用的数据", "nothing changes, no app data")),
        (t("一次做完", "realtime"), t("眼前应用里看得见的一个动作", "one action on what is visible in front"), t("第二个动作、新窗口：不是这个", "a second action, a new window: not this")),
        (t("几步", "planner"), t("目标明确的一两步：一个日程、一封邮件、一项设置", "one or two steps with a known target"), t("发送、删除、付款、登录也在这里（先问你）", "send, delete, pay, log in too (asked)")),
        (t("难的几步", "strong"), t("找邮件再用上、跨两个应用、几个文件、改项目文件", "an email used, two apps, files, a project file"), t("回复、转发一封指名的邮件：不是这个", "one named email to reply to: not this")),
        (t("重活", "codex"), t("整个项目、命令、测试、上网查新、大批文件、长任务", "a project, commands, tests, the web, long work"), t("改一个已知文件：不是这个", "editing one known file: not this")),
    ], TS, (t("选它，当…", "Pick it when"), t("不是它，当…", "Not it when")))
    ns = [
        t("“应用”就是这个 app 自己的代码：不用模型，按固定规则判断；决策模型 Decision-1.1 定交给谁；做完了吗先问 Jev 看文字，拿不准由 gpt-6-luna 看截图。", "\"The app\" is this app's own code, no model; Decision-1.1 picks who takes it; the done check asks Jev (text), then gpt-6-luna (screenshot)."),
        t("路由评测（218 句，五选一）：Decision-1.1 192 句（日常 36 句里 30 句），中位 0.40 秒；Jev 194 句（日常 28 句），0.29 秒；gpt-6-luna 178 句，0.70 秒。", "Router eval (218, five ways): Decision-1.1 192 (daily 30 of 36), median 0.40 s; Jev 194 (daily 28), 0.29 s; gpt-6-luna 178, 0.70 s."),
        t("应用里实测：路由 52 次，中位 0.50 秒；交给 astra 的 8 道难题全过（搬照片：terra 160–190 秒，astra 36 秒）。", "In the app: 52 routes, median 0.50 s; the 8 harder cases sent to astra all pass (photos: terra 160–190 s, astra 36 s)."),
    ]
    notes(g, y, t("要点", "What matters"), ns, TS)
    fit(g, y + notes_h(ns))
    g.save(out("decisions"))


overview("zh")
overview("en")
for LANG in ("zh", "en"):
    decision_map()
    scene_ask()
    scene_act()
    scene_risky()
    scene_codex()
    scene_realtime()
LANG = "zh"
routing()
if OVERFLOW:
    print("TEXT TOO WIDE:\n  " + "\n  ".join(OVERFLOW))
