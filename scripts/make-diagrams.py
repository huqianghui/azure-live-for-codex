"""Generate the README diagrams as animated SVG:
  docs/images/architecture.svg  — who talks to whom, numbered ①–⑥, packets moving in order
  docs/images/routing.svg       — four routes with example sentences; dots move at each route's real speed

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
        for name, (a, b) in {"gaz": (AZ, AZ2), "gcx": (CX, CX2), "gsk": (SK, SK2), "gor": (OR, "#ffb84d")}.items():
            self.p.append(f'<linearGradient id="{name}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>')
        self.p.append('<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#f4f8fc"/></linearGradient>')
        self.p.append('<filter id="sh" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#0b2545" flood-opacity="0.10"/></filter>')
        for name, c in {"maz": AZ, "mcx": CX, "msk": SK, "mor": OR, "mgr": MUTED}.items():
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

    def chip(self, x, y, s, color, soft, size: float = 13):
        w = width_of(s, size) + 26
        self.p.append(f'<rect x="{x}" y="{y}" width="{w:.0f}" height="34" rx="17" fill="{soft}" stroke="{color}" stroke-opacity="0.5"/>')
        self.text(x + 13, y + 22, s, size, INK, 600)
        return x + w

    def save(self, path):
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" width="{self.w}" height="{self.h}" role="img">\n' + "\n".join(self.p) + "\n</svg>\n"
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, "w", encoding="utf-8").write(svg)
        print("wrote", path)


def architecture():
    g = Svg(1200, 960, "Azure Live for Codex 架构", "你的声音和画面直连 Azure GPT-Live；需要本机能力时交给应用，应用转给本机 Codex 执行，结论再由 Live 说出；Skydive 快速点击由应用直接点。")
    g.text(40, 50, "Azure Live for Codex 是怎么工作的", 24, INK, 800)
    g.text(40, 76, "声音和画面直连 Azure；要动你电脑的事交给本机 Codex；结果再由 Live 用语音告诉你", 14, SOFT)

    # 你
    g.card(30, 110, 210, 420, "你", "gor", "chat")
    for i, (ic, a, b) in enumerate([("mic", "麦克风", "说话、随时打断"), ("camera", "摄像头", "拿东西给它看"), ("monitor", "窗口 / 整个桌面", "共享画面"), ("speaker", "扬声器", "听 Live 回答")]):
        y = 172 + i * 86
        g.icon(ic, 48, y, 26, OR, ORS)
        g.text(92, y + 12, a, 15, INK, 700)
        g.text(92, y + 32, b, 13, SOFT)

    # app
    g.card(290, 110, 440, 620, "Azure Live for Codex（你 Mac 上的应用）", "gaz", "chip")
    g.block(312, 168, 396, 118, "实时通话", ["麦克风 / 摄像头 / 屏幕 → WebRTC", "固定 1280×800 画面，切换来源不卡旧画面", "画面全黑时提醒你，也告诉 Live"], AZ, AZS, "mic")
    g.block(312, 306, 396, 178, "调度中枢（主进程）", ["Azure 密钥只在这里，界面拿不到", "把 Live 的委托变成 Codex 任务", "插话并入同一任务，说停就取消", "审批弹窗：拒绝 / 允许一次 / 本次会话都允许", "结论压缩到 500 token，交回 Live"], AZ, AZS, "list")
    g.block(312, 504, 188, 204, "Skydive 胶囊", ["Control+Space 开关", "屏幕顶部悬浮", "不会录进共享画面", "整个会话只登记一次", "桌面租约"], SK, SKS, "cursor")
    g.block(520, 504, 188, 204, "快速点击执行器", ["alc-input（Swift）", "Live 说出坐标", "应用约 2 秒点下去", "需要辅助功能权限"], SK, SKS, "bolt")

    # Azure
    g.card(790, 110, 380, 310, "Azure OpenAI（你的资源）", "gaz", "cloud")
    g.block(812, 168, 336, 104, "gpt-live-1.2", ["边听、边说、边看（全双工）", "判断：自己回答，还是交给后台"], AZ, AZS, "chat")
    g.block(812, 290, 336, 110, "gpt-6.3-astra · gpt-6.1-terra", ["推理与执行（Responses API）", "推理强度可选，Auto 按任务选"], AZ, AZS, "chip")

    # Codex
    g.card(790, 460, 380, 270, "Codex（你本机已安装）", "gcx", "terminal")
    g.block(812, 518, 336, 104, "codex app-server", ["应用自己启动的子进程 · JSON-RPC", "复用 ~/.codex 的配置、MCP、技能、线程"], CX, CXS, "terminal")
    g.block(812, 636, 336, 76, "@oai/sky · Codex Computer Use", ["打开、点击、输入、读界面"], CX, CXS, "cursor")

    # wires (and the same paths for the moving packets)
    p1 = "M240,230 H312"
    p1b = "M708,212 H812"
    p2 = "M812,250 H760 V360 H708"
    p3 = "M708,430 H760 V560 H812"
    p4a = "M1148,560 H1170 V345 H1148"
    p4b = "M980,622 V636"
    p6a = "M610,484 V504"
    p6b = "M614,708 V760 H135 V530"
    g.wire(p1, OR, "mor", both=True)
    g.wire(p1b, AZ, "maz", both=True)
    g.wire(p2, AZ, "maz", both=True)
    g.wire(p3, CX, "mcx", both=True, slow=True)
    g.wire(p4a, CX, "mcx", both=True, slow=True)
    g.wire(p4b, CX, "mcx")
    g.wire(p6a, SK, "msk")
    g.wire(p6b, SK, "msk")
    g.badge(276, 230, "1", OR)
    g.badge(760, 212, "1", AZ)
    g.badge(760, 305, "2", AZ)
    g.badge(760, 495, "3", CX)
    g.badge(1170, 452, "4", CX)
    g.badge(734, 360, "5", AZ)
    g.badge(374, 760, "6", SK)
    g.text(392, 787, "点到你的屏幕上", 12, SK, 600)

    # packets in order: ① → ② → ③ → ④ → ⑤ → ① back; ⑥ separately
    C = 12
    g.dot(p1, OR, C, 0.0, 0.6)
    g.dot(p1b, AZ, C, 0.6, 1.3)
    g.dot(p2, AZ, C, 1.6, 2.6)
    g.dot(p3, CX, C, 2.8, 4.2)
    g.dot(p4a, CX, C, 4.3, 5.8)
    g.dot(p3, CX, C, 6.0, 7.2, reverse=True)
    g.dot(p2, AZ, C, 7.3, 8.2, reverse=True)
    g.dot(p1b, AZ, C, 8.3, 8.9, reverse=True)
    g.dot(p1, OR, C, 8.9, 9.4, reverse=True)
    g.dot(p6a, SK, C, 10.0, 10.3, r=5)
    g.dot(p6b, SK, C, 10.3, 11.6, r=5)

    # plain-language steps
    steps = [
        ("1", OR, "你说话、共享画面：声音和画面直接连到 Azure 的 gpt-live-1.2，它边听边看，一秒内就能开口。"),
        ("2", AZ, "要动你电脑的事（读代码、跑命令、操作应用），Live 交给应用；应用从对话转写里拼出完整的任务。"),
        ("3", CX, "应用把任务交给本机 Codex：新建任务；你中途插话就并进同一个任务；说“停”就取消。"),
        ("4", CX, "Codex 用 Azure 推理模型思考，用 @oai/sky 操作应用；需要权限时先弹窗问你。"),
        ("5", AZ, "结论压缩后交回 Live，用语音告诉你；完整内容显示在任务卡片里。"),
        ("6", SK, "Skydive 快速点击：画面里看得见的按钮，Live 直接说出坐标，应用约 2 秒点下去，不经过 Codex。"),
    ]
    for i, (n, c, s) in enumerate(steps):
        y = 822 + i * 22
        g.p.append(f'<circle cx="48" cy="{y - 5}" r="9" fill="{c}"/>')
        g.text(48, y - 1, n, 11, "#ffffff", 700, "middle")
        g.text(66, y, s, 13.5, INK)
    g.save("docs/images/architecture.svg")


def routing():
    g = Svg(1200, 1000, "一句话进来之后走哪条路", "四条路线：Live 直接回答约 1 秒；Codex 任务约 30–60 秒；Skydive 快速点击约 2 秒；Skydive 多步操作每步约 6–15 秒。")
    g.text(40, 50, "你说一句话，应用走哪条路", 24, INK, 800)
    g.text(40, 76, "每条路线下面的小光点按真实速度在跑：越快的路线跑得越快", 14, SOFT)

    # entry
    x = 40
    x = g.chip(x, 100, "你说了一句话", OR, ORS) + 16
    g.wire(f"M{x - 14},117 H{x + 4}", MUTED, "mgr")
    x = g.chip(x + 10, 100, "gpt-live-1.2 实时转写，边听边看", AZ, AZS) + 16
    g.wire(f"M{x - 14},117 H{x + 4}", MUTED, "mgr")
    g.chip(x + 10, 100, "按下面四种情况分流", AZ, AZS)

    lanes = [
        ("A", "Live 直接回答", "不经过 Codex", AZ, AZS, "gaz", "chat",
         "“画面里这个报错是什么意思？”",
         ["Live 听懂", "看共享画面", "直接用语音回答"], "约 1 秒", 1.2,
         "闲聊、解释概念、读画面上能看清的内容"),
        ("B", "交给 Codex（Live Agent）", "普通模式", CX, CXS, "gcx", "terminal",
         "“帮我检查当前项目，先不要改代码”",
         ["Live 委托", "应用拼出任务 + 截图", "Codex 只读执行", "Live 说出结论"], "约 30–60 秒", 7.0,
         "中途说“等一下，先查 API 版本”→ 并入同一任务；说“停”→ 取消（已做的不回滚）"),
        ("C", "Skydive 快速点击", "画面里看得见的单个目标", SK, SKS, "gsk", "bolt",
         "“点一下保存按钮”",
         ["Live 看画面定位", "说“点击 x, y”", "应用换算到屏幕", "alc-input 点下去"], "约 2 秒", 2.2,
         "需要辅助功能权限；同一句话不会再交给 Codex"),
        ("D", "Skydive 多步操作", "目标不在画面里或要好几步", OR, ORS, "gor", "cursor",
         "“打开计算器，算一下十二乘以三十四”",
         ["应用直接转交", "预热的执行线程", "Codex + @oai/sky 操作", "读结果，Live 说出"], "每步 6–15 秒", 5.0,
         "每句话都由应用转交，不依赖 Live 是否委托；整个会话只登记一次桌面租约"),
    ]
    top = 160
    lane_h = 168
    bus_x = 40
    g.wire(f"M{bus_x + 20},134 V{top + 3 * lane_h + 70}", MUTED, "mgr")
    for i, (key, name, tag, c, soft, grad, ic, example, steps, latency, secs, note) in enumerate(lanes):
        y = top + i * lane_h
        g.p.append(f'<g filter="url(#sh)"><rect x="80" y="{y}" width="1090" height="{lane_h - 20}" rx="16" fill="#ffffff"/></g>')
        g.p.append(f'<rect x="80" y="{y}" width="10" height="{lane_h - 20}" rx="5" fill="url(#{grad})"/>')
        g.wire(f"M{bus_x + 20},{y + 40} H80", c, {AZ: "maz", CX: "mcx", SK: "msk", OR: "mor"}[c])
        g.icon(ic, 106, y + 18, 26, c, soft)
        g.text(150, y + 30, f"{key}. {name}", 18, c, 800)
        g.text(150, y + 52, tag, 13, MUTED)
        # example bubble
        bw = width_of(example, 14) + 30
        g.p.append(f'<rect x="420" y="{y + 14}" width="{bw:.0f}" height="38" rx="19" fill="{soft}"/>')
        g.text(435, y + 39, example, 14, INK, 600)
        # latency badge
        lw = width_of(latency, 15) + 30
        g.p.append(f'<rect x="{1150 - lw:.0f}" y="{y + 14}" width="{lw:.0f}" height="38" rx="19" fill="url(#{grad})"/>')
        g.text(1150 - lw / 2, y + 39, latency, 15, "#ffffff", 800, "middle")
        # steps
        sx = 106
        sy = y + 72
        xs = []
        for j, s in enumerate(steps):
            nx = g.chip(sx, sy, s, c, soft)
            xs.append((sx, nx))
            if j < len(steps) - 1:
                g.wire(f"M{nx + 4},{sy + 17} H{nx + 28}", c, {AZ: "maz", CX: "mcx", SK: "msk", OR: "mor"}[c])
            sx = nx + 34
        # a dot that runs the steps at the route's speed
        # a thin track under the steps; the dot runs it at the route's real speed
        ty = sy + 44
        path = f"M{xs[0][0] + 8},{ty} H{xs[-1][1] - 8}"
        g.p.append(f'<path d="{path}" stroke="{c}" stroke-opacity="0.18" stroke-width="4" stroke-linecap="round" fill="none"/>')
        g.dot(path, c, secs + 0.8, 0.0, secs, r=6)
        g.text(106, y + 136, note, 13, SOFT)

    # guard rails
    gy = top + 4 * lane_h + 4
    g.p.append(f'<g filter="url(#sh)"><rect x="40" y="{gy}" width="1130" height="148" rx="16" fill="#ffffff"/></g>')
    g.icon("shield", 58, gy + 16, 24, AZ, AZS)
    g.text(96, gy + 34, "任何一条路都适用的保护", 17, INK, 800)
    rails = [
        ("要执行命令、改文件、用工具", "先弹窗问你：拒绝 / 允许一次 / 本次会话都允许"),
        ("桌面正被别的代理占用", "Skydive 不开始，胶囊上写明是谁占着"),
        ("共享的画面是黑的", "提醒你，并告诉 Live 看不到，不许它猜"),
        ("Azure 限流（429）", "提示“请 N 秒后再试”"),
        ("想马上停下", "连按两次 Esc、点停止键，或再按 Control+Space"),
    ]
    for i, (a, b) in enumerate(rails):
        col, row = i % 2, i // 2
        x0 = 64 + col * 560
        y0 = gy + 66 + row * 28
        g.p.append(f'<circle cx="{x0}" cy="{y0 - 5}" r="4" fill="{AZ}"/>')
        g.text(x0 + 14, y0, a, 13.5, INK, 700)
        g.text(x0 + 14 + width_of(a, 13.5) + 12, y0, b, 13.5, SOFT)
    g.save("docs/images/routing.svg")


architecture()
routing()
