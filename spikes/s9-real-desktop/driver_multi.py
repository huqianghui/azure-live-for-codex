"""Spike S9b: one spoken task, several presses, real Calculator. Can GPT-Live plan and point by itself?

  multi-open  - Live looks once and says every coordinate in order; the app presses them in sequence
  multi-loop  - Live says one coordinate and delegates; the app presses, reports the display back with
                session.commentary.append, and Live looks again before the next step

Usage: python3 -I driver_multi.py <multi-open|multi-loop>
"""
import json
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

MODE = sys.argv[1]
URL = "http://localhost:8767/"
FRAME = (
    "画面是 1280 像素宽、800 像素高，中间是 macOS 计算器窗口：上方是显示区，下方是 5 行 4 列的圆形按键，"
    "有数字 0~9、加减乘除、等号、AC 等。坐标以画面左上角为原点，x 向右，y 向下。"
)
INSTR = {
    "multi-open": FRAME + "用户让你在计算器上算一道题时，看最新画面，按顺序一次说出要依次点击的每个键的中心坐标，"
    "每个写成“坐标 x, y”，用分号隔开；全部说完后说“完成”。不要委派，不说别的。",
    "multi-marks": FRAME + "每个按键左上角有一个黄底黑字的编号。用户让你在计算器上算一道题时，看最新画面，按顺序一次说出要依次点击的每个键的编号，"
    "每个写成“编号 N”，用分号隔开；全部说完后说“完成”。不要说坐标，不要委派，不说别的。",
    "multi-codex": FRAME + "每个按键左上角有一个黄底黑字的编号。你看不到用户电脑上的文件。用户的请求需要读取文件内容时，立刻委派，只简短说“我让后台去读”，不要猜内容。"
    "收到后台结果后，按后台给的要求在计算器上操作：一次说出要依次点击的每个键的编号，每个写成“编号 N”，用分号隔开，说完后说“完成”。不要说坐标。",
    "multi-loop": FRAME + "用户让你在计算器上算一道题时，一步一步来：每次只说下一个要点的键的中心坐标，格式“坐标 x, y”，"
    "说完立刻委派，让应用去点。应用点完会告诉你显示屏内容，你看最新画面再说下一个。不要一次说多个坐标。"
    "全部按完、结果出来后，说“完成，结果是……”。",
}
SESSION = {"model": "gpt-live-1.2", "instructions": INSTR[MODE]}
MARKS = MODE in ("multi-marks", "multi-codex")
if MODE in ("multi-loop", "multi-codex"):
    SESSION["delegation"] = {"type": "client", "acknowledgement_delay_ms": 800}
TASKS = [("t4", "t4.wav", "444", 120000)] if MODE == "multi-codex" else [("t1", "t1.wav", "56", 40000), ("t2", "t2.wav", "46", 60000), ("t3", "t3.wav", "4,857", 150000)]


def post(path):
    return json.loads(urllib.request.urlopen(urllib.request.Request(URL.rstrip("/") + path, method="POST", data=b"")).read())


with sync_playwright() as p:
    b = p.chromium.launch(headless=False, channel="chrome", args=[
        "--auto-select-desktop-capture-source=Entire screen", "--autoplay-policy=no-user-gesture-required",
        "--enable-usermedia-screen-capturing", "--window-position=1260,40", "--window-size=440,320"])
    page = b.new_page()
    page.goto(URL, timeout=60000)
    post("/activate")
    time.sleep(1)
    page.evaluate(f"window.marks = {str(MARKS).lower()}")
    print("capture:", page.evaluate("window.startCapture()"))
    time.sleep(1.5)
    import base64
    open(f"frame-{MODE}.jpg", "wb").write(base64.b64decode(page.evaluate("document.getElementById('c').toDataURL('image/jpeg', 0.85)").split(",")[1]))
    print("live:", page.evaluate("(s) => window.startLive(s)", {"mode": MODE, "session": SESSION}))
    post("/activate")
    time.sleep(3)
    for name, wav, want, tmo in TASKS:
        post("/clear")
        time.sleep(0.5)
        out = page.evaluate("(a) => window.runTask(a)", {"name": f"{MODE}-{name}", "wav": wav, "timeoutMs": tmo})
        keys = " ".join(f"{q['key']}@{q['t']}" for q in out["presses"])
        print(f"{name} heard={out['heard']!r} want={want} final={out['final']} done@{out['doneAt']} deleg={out['delegations']}")
        print(f"   presses: {keys}")
        print(f"   said: {out['said'][:300]!r}")
        if out.get("codex"): print(f"   codex: {out['codex']}")
    page.evaluate("window.stopLive()")
    time.sleep(1)
    b.close()
