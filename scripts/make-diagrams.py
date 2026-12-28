"""Generate the README diagrams as animated SVG:
  docs/images/architecture.svg / .en.svg — who talks to whom and every model, numbered ①–⑤, packets moving in order (both languages: the README shows it)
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


ARCH = {
    "zh": dict(
        out="docs/images/architecture.svg",
        title="Azure Live for Codex 架构",
        desc="声音和画面直连 Azure GPT-Live；Skydive 在应用里做事：即时指令不用模型，其余由规划模型 gpt-6.1-terra 看截图一行一行做，"
             "做完先过完成检查（TypeSafe 的决策模型 jev-latest，拿不准再问 terra）；演练、引导模式用 gpt-realtime-2.1；重活交给本机 Codex。",
        h1="Azure Live for Codex 是怎么工作的",
        sub="声音和画面直连 Azure；在应用里做的事由规划模型一步一步做，做完先检查；重活交给本机 Codex；结果由 Live 用语音告诉你",
        you="你",
        you_items=[("mic", "麦克风", "说话、随时打断"), ("camera", "摄像头", "拿东西给它看"), ("monitor", "窗口 / 桌面", "共享画面"),
                   ("list", "打字", "安静地交代任务"), ("speaker", "扬声器", "听 Live 回答"), ("cursor", "你的应用", "Skydive 在里面做事")],
        app="Azure Live for Codex（你 Mac 上的应用）",
        call=("实时通话（窗口进程）", ["麦克风 / 摄像头 / 屏幕 → WebRTC，固定 1280×800 画面", "Live 的声音从扬声器放出来"]),
        hub=("调度中枢（主进程）", ["Azure 密钥只在这里，界面拿不到", "把 Live 的委托变成任务；插话并入，说“停”就取消", "撤不回的操作先问你（胶囊上点“执行”或说“确认”）"]),
        sky="Skydive：在你的应用里做完",
        sky1="① 即时指令（“打开 X”“下一页”）：不用模型，直接做",
        sky2="② 规划循环（src/main/planner），每一轮：",
        chips=["截图+元素", "写一行", "安全关", "执行", "看结果"],
        sky3="③ 写 done 之前：完成检查（src/main/planner/checker.ts）",
        chk=("决策模型先判断", "拿不准 / 缺什么：问规划模型"),
        sky4="④ 做不完、要读文件跑命令：交给 Codex，附截图和打开的文件",
        sky5="演练、引导模式和关掉规划循环时：gpt-realtime-2.1 单步给出操作",
        helper=("alc-input 执行器（Swift）", ["辅助功能：按元素点击、输入、读界面、截目标窗口", "审过的 AppleScript：日历、备忘录、邮件、访达、Excel、文件", "只在主目录里操作，从不删除、从不发送"]),
        capsule="胶囊：Control+Space 开关 Skydive，显示正在做什么、等你确认什么",
        azure="Azure OpenAI（你的资源）",
        live=("gpt-live-1.2 · 语音", ["边听、边说、边看（全双工，WebRTC）", "自己能答的直接答；要动手的委托给应用"]),
        plan=("gpt-6.1-terra · 规划", ["Skydive 的规划模型：每一轮看截图和元素写操作", "完成检查拿不准时再看一遍，说出缺了什么", "Responses API，带图片；设置里可换部署"]),
        rt=("gpt-realtime-2.1 · 单步", ["演练、引导模式，以及关掉规划循环时：", "读辅助功能名单，单步给出要按的元素和要输入的字"]),
        cxm=["Codex 的推理模型也在这个资源上（按 ~/.codex 的配置，", "如 gpt-6.3-astra），由 Codex 自己调用"],
        ts="TypeSafe（可选）", ts_tag="需要 TYPESAFE_API_KEY",
        jev=("jev-latest · 决策模型", ["完成检查：只回答“做完了吗”的概率，约 0.3 秒；不发截图"]),
        codex="Codex（你本机已安装）",
        srv=("codex app-server · 重活", ["应用启动的子进程 · JSON-RPC", "沿用 ~/.codex 的配置、MCP、技能、线程", "Computer Use 操作应用；要权限时先弹窗问你"]),
        steps=["你说话、共享画面：声音和画面直接连到 Azure 的 gpt-live-1.2，它边听边看，一秒内就能开口；回答从扬声器放出来。",
               "要动手的事，Live 委托给应用；应用从对话转写里拼出完整任务，做完把结论交回 Live 用语音说出。",
               "Skydive：规划模型 gpt-6.1-terra 每一轮看截图和元素写一行，过安全关后由 alc-input 在你的应用里执行，看结果再写下一行。",
               "写 done 之前先检查：决策模型 jev-latest 先判断（约 0.3 秒）；拿不准，或判断没做完时，gpt-6.1-terra 说出缺了什么，回去补上。",
               "做不完、要读代码跑命令、跨应用：交给本机 Codex（app-server），它用自己配置的模型和 Computer Use；完整内容在任务卡片里。"],
        foot="灰色虚线：gpt-realtime-2.1 只在演练、引导模式和关掉规划循环时使用。决策模型可在“设置 → Skydive → 规划与完成检查”里换掉或关掉。",
    ),
    "en": dict(
        out="docs/images/architecture.en.svg",
        title="Azure Live for Codex architecture",
        desc="Voice and screen go straight to Azure GPT-Live; Skydive works in your apps: instant commands use no model, the rest the planner "
             "model gpt-6.1-terra does line by line from screenshots, checked before done (TypeSafe's decision model jev-latest, terra when unclear); "
             "Rehearse and Guide use gpt-realtime-2.1; heavy work goes to Codex on your Mac.",
        h1="How Azure Live for Codex works",
        sub="Voice and screen go straight to Azure; work in an app is done step by step by the planner and checked; heavy work goes to Codex; Live tells you",
        you="You",
        you_items=[("mic", "Microphone", "speak, interrupt"), ("camera", "Camera", "show it things"), ("monitor", "Window / desktop", "share the screen"),
                   ("list", "Typing", "tasks, quietly"), ("speaker", "Speaker", "hear Live answer"), ("cursor", "Your apps", "Skydive works in them")],
        app="Azure Live for Codex (the app on your Mac)",
        call=("Live call (window process)", ["Mic / camera / screen → WebRTC, a fixed 1280×800 frame", "Live's voice plays from the speaker"]),
        hub=("Hub (main process)", ["The Azure key stays here, never in the UI", "Live's delegations become tasks; follow-ups join, \"stop\"", "Can't be undone: asks you first (\"Run\" or \"confirm\")"]),
        sky="Skydive: done in your app",
        sky1="① Instant commands (\"open X\", \"next slide\"): no model",
        sky2="② Planner loop (src/main/planner), each turn:",
        chips=["Screen", "One line", "Gate", "Run", "Look"],
        sky3="③ Before done: the done check (planner/checker.ts)",
        chk=("Decision model first", "Unclear: ask the planner"),
        sky4="④ Can't finish, or files and commands: to Codex",
        sky5="Rehearse, Guide, planner off: gpt-realtime-2.1, one step",
        helper=("alc-input helper (Swift)", ["Accessibility: press, type, read, capture the window", "Vetted AppleScript: Calendar, Notes, Mail, Finder, Excel", "Home folder only; never deletes, never sends"]),
        capsule="Capsule: Control+Space toggles Skydive; shows what it is doing",
        azure="Azure OpenAI (your resource)",
        live=("gpt-live-1.2 · voice", ["Listens, speaks and watches (full duplex, WebRTC)", "Answers what it can; delegates the rest to the app"]),
        plan=("gpt-6.1-terra · planner", ["Skydive's planner: screenshot + elements each turn", "Done check when unclear: names what is missing", "Responses API with images; set in Settings"]),
        rt=("gpt-realtime-2.1 · one step", ["Rehearse and Guide modes, and with the planner off:", "the element to press and the text to type"]),
        cxm=["Codex's reasoning models are here too (from ~/.codex,", "e.g. gpt-6.3-astra), called by Codex itself"],
        ts="TypeSafe (optional)", ts_tag="needs TYPESAFE_API_KEY",
        jev=("jev-latest · decision model", ["Done check: how likely it is done, ~0.3 s; text only"]),
        codex="Codex (installed on your Mac)",
        srv=("codex app-server · heavy work", ["A child process of the app · JSON-RPC", "Your ~/.codex config, MCP, skills, threads", "Computer Use in apps; asks before permissions"]),
        steps=["You speak and share the screen: voice and picture go straight to Azure's gpt-live-1.2, which listens and watches and speaks within a second.",
               "Work to be done: Live delegates it to the app, which builds the task from the transcript and hands the result back for Live to say.",
               "Skydive: the planner model gpt-6.1-terra writes one line per look at the screen; past the gate, alc-input runs it in your app, then it looks again.",
               "Before done, a check: the decision model jev-latest answers first (~0.3 s); when unclear or not done, gpt-6.1-terra names what is missing.",
               "Can't finish, code, commands, across apps: Codex on your Mac (app-server), with its own models and Computer Use; details in the task card."],
        foot="Grey dashed: gpt-realtime-2.1 only in Rehearse and Guide modes and with the planner loop off. Change or turn off the decision model in Settings → Skydive.",
    ),
}


def architecture(lang):
    T = ARCH[lang]
    g = Svg(1200, 1110, T["title"], T["desc"])
    g.text(40, 50, T["h1"], 24, INK, 800)
    g.text(40, 76, T["sub"], 14, SOFT)

    g.card(30, 110, 200, 690, T["you"], "gor", "chat")
    for i, (ic, a, b) in enumerate(T["you_items"]):
        y = 172 + i * 100
        g.icon(ic, 46, y, 24, OR, ORS)
        g.text(86, y + 11, a, 15 if lang == "zh" else 14, INK, 700)
        g.text(86, y + 31, b, 12.5, SOFT)

    g.card(260, 110, 460, 720, T["app"], "gaz", "chip")
    g.block(282, 168, 416, 96, T["call"][0], T["call"][1], AZ, AZS, "mic")
    g.block(282, 280, 416, 116, T["hub"][0], T["hub"][1], AZ, AZS, "list")
    g.block(282, 412, 416, 236, T["sky"], [], SK, SKS, "cursor")
    g.text(298, 466, T["sky1"], 12.5, SOFT)
    g.text(298, 490, T["sky2"], 12.5, SOFT)
    x = 312
    for j, lab in enumerate(T["chips"]):
        col, soft = (OR, ORS) if j == 2 else (SK, "#e9e1ff")
        x = g.chip(x, 500, lab, col, soft, 12, 24)
        if j < len(T["chips"]) - 1:
            g.text(x + 3, 517, "→", 12, MUTED)
            x += 17
    g.text(298, 550, T["sky3"], 12.5, SOFT)
    x = g.chip(312, 560, T["chk"][0], TS, TSS, 12, 24)
    g.text(x + 4, 577, "→", 12, MUTED)
    g.chip(x + 20, 560, T["chk"][1], SK, "#e9e1ff", 12, 24)
    g.text(298, 610, T["sky4"], 12.5, SOFT)
    g.text(298, 632, T["sky5"], 12.5, MUTED)
    g.block(282, 664, 416, 112, T["helper"][0], T["helper"][1], SK, SKS, "bolt")
    g.text(282, 806, T["capsule"], 12.5, SOFT)

    g.card(750, 110, 420, 430, T["azure"], "gaz", "cloud")
    g.block(772, 168, 376, 84, T["live"][0], T["live"][1], AZ, AZS, "chat")
    g.block(772, 266, 376, 104, T["plan"][0], T["plan"][1], SK, SKS, "chip")
    g.block(772, 384, 376, 84, T["rt"][0], T["rt"][1], MUTED, GRS, "bolt")
    g.text(772, 498, T["cxm"][0], 12.5, SOFT)
    g.text(772, 518, T["cxm"][1], 12.5, SOFT)

    g.card(750, 560, 420, 134, T["ts"], "gts", "shield", T["ts_tag"])
    g.block(772, 618, 376, 62, T["jev"][0], T["jev"][1], TS, TSS, "shield")

    g.card(750, 714, 420, 190, T["codex"], "gcx", "terminal")
    g.block(772, 772, 376, 112, T["srv"][0], T["srv"][1], CX, CXS, "terminal")

    p1 = "M230,216 H282"
    p1b = "M698,210 H772"
    p2 = "M772,236 H728 V338 H698"
    pd = "M490,396 V412"
    p3 = "M698,470 H742 V318 H772"
    prt = "M698,440 H772"
    p4 = "M698,572 H736 V649 H772"
    p5 = "M698,620 H724 V828 H772"
    pa = "M490,648 V664"
    p6 = "M282,720 H230"
    g.wire(p1, OR, "mor", both=True)
    g.wire(p1b, AZ, "maz", both=True)
    g.wire(p2, AZ, "maz", both=True)
    g.wire(pd, SK, "msk")
    g.wire(p3, SK, "msk", both=True)
    g.p.append(f'<path d="{prt}" fill="none" stroke="{MUTED}" stroke-width="1.6" stroke-dasharray="4 5" marker-end="url(#mgr)" marker-start="url(#mgr)"/>')
    g.wire(p4, TS, "mts")
    g.wire(p5, CX, "mcx", both=True, slow=True)
    g.wire(pa, SK, "msk")
    g.wire(p6, SK, "msk")
    g.badge(256, 216, "1", OR)
    g.badge(735, 196, "1", AZ)
    g.badge(728, 290, "2", AZ)
    g.badge(742, 394, "3", SK)
    g.badge(256, 720, "3", SK)
    g.badge(736, 610, "4", TS)
    g.badge(724, 740, "5", CX)

    C = 14
    g.dot(p1, OR, C, 0.0, 0.5)
    g.dot(p1b, AZ, C, 0.5, 1.1)
    g.dot(p2, AZ, C, 1.3, 2.2)
    g.dot(pd, SK, C, 2.2, 2.5, r=5)
    g.dot(p3, SK, C, 2.6, 3.6)
    g.dot(p3, SK, C, 3.8, 4.8, reverse=True)
    g.dot(pa, SK, C, 4.9, 5.2, r=5)
    g.dot(p6, SK, C, 5.2, 5.7, r=5)
    g.dot(p4, TS, C, 6.0, 6.6)
    g.dot(p2, AZ, C, 7.0, 7.9, reverse=True)
    g.dot(p1b, AZ, C, 8.0, 8.6, reverse=True)
    g.dot(p1, OR, C, 8.6, 9.1, reverse=True)
    g.dot(p5, CX, C, 10.0, 11.6)
    g.dot(p5, CX, C, 12.0, 13.4, reverse=True)

    for i, (c, s) in enumerate(zip([OR, AZ, SK, TS, CX], T["steps"])):
        y = 948 + i * 26
        g.p.append(f'<circle cx="48" cy="{y - 5}" r="9" fill="{c}"/>')
        g.text(48, y - 1, str(i + 1), 11, "#ffffff", 700, "middle")
        g.text(66, y, s, 13.5 if lang == "zh" else 13, INK)
    g.text(40, 1086, T["foot"], 12.5, MUTED)
    g.save(T["out"])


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


architecture("zh")
architecture("en")
routing()
# The README's diagram, both languages (its own layout, no animation).
import runpy  # noqa: E402
runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "diagrams", "how-it-works.py"), run_name="__main__")
