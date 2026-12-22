"""Spike S9 driver: real macOS Calculator, real clicks, spoken step-by-step commands.

  speak  - GPT-Live reads the shared screen and says the coordinates (parsed from its transcript)
  direct - client delegation; the app sends the current frame to gpt-6.1-terra with a click tool

Usage: python3 -I driver.py <speak|direct> [rounds] [effort]
"""
import json
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

MODE = sys.argv[1]
ROUNDS = int(sys.argv[2]) if len(sys.argv) > 2 else 1
EFFORT = sys.argv[3] if len(sys.argv) > 3 else "none"
URL = "http://localhost:8767/"
FRAME = (
    "画面是 1280 像素宽、800 像素高，中间是 macOS 计算器窗口：上方是显示区，下方是 5 行 4 列的圆形按键，"
    "有数字 0~9、加减乘除、等号、AC 等。坐标以画面左上角为原点，x 向右，y 向下。"
)
CLICK_TOOL = {
    "type": "function",
    "name": "click",
    "description": "点击画面上的一个位置，坐标是 1280×800 画面里的像素坐标。",
    "parameters": {"type": "object", "properties": {"x": {"type": "integer"}, "y": {"type": "integer"}}, "required": ["x", "y"], "additionalProperties": False},
}
SESSIONS = {
    "speak": {
        "model": "gpt-live-1.2",
        "instructions": FRAME + "用户让你点某个键时，看最新画面，只回答这个键中心的坐标，格式是“坐标 x, y”，用阿拉伯数字，不说别的话。不要委派。",
    },
    "direct": {
        "model": "gpt-live-1.2",
        "instructions": FRAME + "用户让你点某个键时，立刻委派后台去点击，你只简短说“好”。",
        "delegation": {"type": "client", "acknowledgement_delay_ms": 800},
    },
}
DIRECT_CFG = {"model": "gpt-6.1-terra", "effort": EFFORT, "instructions": FRAME + "根据用户的话和这张画面，调用一次 click 点击对应按键的中心。", "tool": CLICK_TOOL}
WAV = {"0": "d0", "1": "d1", "2": "d2", "3": "d3", "4": "d4", "5": "d5", "6": "d6", "7": "d7", "8": "d8", "9": "d9", "+": "plus", "-": "minus", "*": "times", "=": "equals"}
AXID = {"0": "Zero", "1": "One", "2": "Two", "3": "Three", "4": "Four", "5": "Five", "6": "Six", "7": "Seven", "8": "Eight", "9": "Nine", "+": "Add", "-": "Subtract", "*": "Multiply", "=": "Equals"}
TASKS = [("7*8=", "56"), ("9-4=", "5"), ("3+6=", "9")]


def post(path):
    return json.loads(urllib.request.urlopen(urllib.request.Request(URL.rstrip("/") + path, method="POST", data=b"")).read())


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(headless=False, channel="chrome", args=[
            "--auto-select-desktop-capture-source=Entire screen", "--autoplay-policy=no-user-gesture-required",
            "--enable-usermedia-screen-capturing", "--window-position=1260,40", "--window-size=440,320"])
        page = b.new_page()
        page.goto(URL, timeout=60000)
        print("capture:", page.evaluate("window.startCapture()"))
        post("/activate")
        time.sleep(1.5)
        import base64
        open(f"frame-{MODE}.jpg", "wb").write(base64.b64decode(page.evaluate("document.getElementById('c').toDataURL('image/jpeg', 0.85)").split(",")[1]))
        page.evaluate("(c) => { window.directCfg = c }", DIRECT_CFG)
        print("live:", page.evaluate("(s) => window.startLive(s)", {"mode": MODE, "session": SESSIONS[MODE]}))
        post("/activate")
        time.sleep(3)
        for r in range(ROUNDS):
            for expr, want in TASKS:
                post("/clear")
                time.sleep(0.5)
                for ch in expr:
                    out = page.evaluate("(a) => window.step(a)", {"expected": AXID[ch], "wav": WAV[ch] + ".wav"})
                    res = out.get("result") or {}
                    print(f"  {AXID[ch]:9s} heard={out['heard']!r:14} coords={out['ms']['coords']} clicked={out['ms']['clicked']} "
                          f"hit={res.get('hit')} landed={res.get('landedOn')} err={res.get('errPt')}pt display={out['display']}")
                got = page.evaluate("fetch('/display').then(r => r.json())")
                print(f"{expr} -> {got} (want {want})")
        page.evaluate("window.stopLive()")
        time.sleep(1)
        b.close()


main()
