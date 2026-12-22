"""Spike S8 driver: opens the synthetic keypad page in Chromium, starts a GPT-Live session in one of
three modes and runs spoken "点一下数字N" trials. Results go to results.jsonl via the local server.

  probe  - does a Live session accept top-level `tools`? (one session creation, no trials)
  speak  - Live itself reads the frame and says the coordinates; parsed from its output transcript
  fn     - Responses delegation with a `click(x, y)` function; the backend sees Live's sampled frames

Usage: python3 -I driver.py <mode> [trials] [effort]
"""
import json
import random
import sys
import time

from playwright.sync_api import sync_playwright

MODE = sys.argv[1]
N = int(sys.argv[2]) if len(sys.argv) > 2 else 10
EFFORT = sys.argv[3] if len(sys.argv) > 3 else "low"
HARD = len(sys.argv) > 4 and sys.argv[4] == "hard"
URL = "http://localhost:8766/"
FRAME = ("画面是一个 1280 像素宽、800 像素高的按键盘，深灰色圆角小按键上有白色两位数 10 到 39，按键位置每次都会变。" if HARD else "画面是一个 1280 像素宽、800 像素高的按键盘，深灰色圆角按键上有白色数字 0 到 9，按键位置每次都会变。")

CLICK_TOOL = {
    "type": "function",
    "name": "click",
    "description": "在画面上点击一个位置。坐标是画面像素坐标，原点在左上角，x 向右 0~1280，y 向下 0~800。",
    "parameters": {
        "type": "object",
        "properties": {"x": {"type": "integer"}, "y": {"type": "integer"}},
        "required": ["x", "y"],
        "additionalProperties": False,
    },
}

SESSIONS = {
    "probe": {
        "model": "gpt-live-1.2",
        "instructions": "测试会话。",
        "tools": [CLICK_TOOL],
    },
    "speak": {
        "model": "gpt-live-1.2",
        "instructions": FRAME
        + "用户让你点某个数字键时，看最新画面，只回答这个键中心的坐标，格式是“坐标 x, y”，用阿拉伯数字，不说别的话。"
        "不要委派，不要解释。",
    },
    "fn": {
        "model": "gpt-live-1.2",
        "instructions": FRAME + "用户让你点某个数字键时，立刻委派后台去点击，你只简短说“好”。",
        "delegation": {
            "type": "responses",
            "responses": {
                "model": "gpt-6.3-astra",
                "instructions": FRAME
                + "应用会把当前画面作为图片发给你。还没收到图片时不要输出任何内容，等图片。用户要求点哪个数字键，就调用一次 click，坐标取该键的中心。只调用一次，不要输出文字。",
                "tools": [CLICK_TOOL],
                "tool_choice": "auto",
                "reasoning": {"effort": EFFORT},
            },
        },
    },
    "seq": {
        "model": "gpt-live-1.2",
        "instructions": FRAME + "用户让你依次点几个数字键时，看最新画面，一次说出每个键中心的坐标，每个写成“坐标 x, y”，用分号隔开，全部说完后说“完成”。不要委派，不说别的。",
    },
    "direct": {
        "model": "gpt-live-1.2",
        "instructions": FRAME + "用户让你点某个数字键时，立刻委派后台去点击，你只简短说“好”。",
        "delegation": {"type": "client", "acknowledgement_delay_ms": 800},
    },
}

DIRECT_CFG = {
    "model": (sys.argv[5] if len(sys.argv) > 5 else "gpt-6.3-astra"),
    "effort": EFFORT,
    "instructions": FRAME + "根据用户的话和这张画面，调用一次 click 点击对应数字键的中心。",
    "tool": CLICK_TOOL,
}


import os
if os.environ.get("PROBE_JSON"):
    SESSIONS["probe"] = json.loads(os.environ["PROBE_JSON"])


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            channel="chrome",
            args=["--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream"],
        )
        page = browser.new_page()
        page.on("console", lambda m: print("[console]", m.text[:300]) if m.type == "error" else None)
        page.goto(URL, timeout=60000)
        page.evaluate(f"window.audioDir = '{os.environ.get('AUDIO_DIR', 'sendrecv')}'")
        page.evaluate("window.attachFrame = true")
        page.evaluate(f"window.hard = {str(HARD).lower()}; window.shuffle(1)")
        page.evaluate("(c) => { window.directCfg = c }", DIRECT_CFG)
        started = page.evaluate("(s) => window.startLive(s)", {"mode": MODE, "session": SESSIONS[MODE]})
        print("start:", json.dumps(started, ensure_ascii=False)[:800])
        if MODE == "probe" or not started.get("ok"):
            if started.get("ok"):
                time.sleep(3)
                page.evaluate("window.stopLive()")
            browser.close()
            return
        time.sleep(3)
        rng = random.Random(int(time.time()))
        if MODE == "seq":
            for i in range(N):
                o = page.evaluate("(a) => window.runSeq(a)", {"seed": rng.randrange(1, 10**6)})
                gaps = [o["pairs"][j]["t"] - o["pairs"][j-1]["t"] for j in range(1, len(o["pairs"]))]
                print(f"#{i+1} {o['audioDir']} first={o['firstDelta']} last={o['lastDelta']} deltas={o['nDeltas']} pairs={[p['t'] for p in o['pairs']]} gaps={gaps} hits={o['hits']} out={o['out'][:90]!r}")
            page.evaluate("window.stopLive()"); time.sleep(1); browser.close(); return
        for i in range(N):
            label = str(rng.randrange(10, 40)) if HARD else str(rng.randrange(10))
            out = page.evaluate(
                "(a) => window.runTrial(a)", {"label": label, "seed": rng.randrange(1, 10**6), "wav": (f"h{label}.wav" if HARD else f"d{label}.wav")}
            )
            r = out.get("result") or {}
            print(
                f"#{i+1} key {label} heard={out['inText']!r} out={out['outText'][:40]!r} "
                f"act={out['ms']['act']}ms deleg={out['ms']['delegation']} call={out['ms']['call']} "
                f"hit={r.get('hit')} err={r.get('err')} landed={r.get('landedOn')} video={out['video']}"
            )
        page.screenshot(path=f"last-{MODE}{'-hard' if HARD else ''}.png")
        page.evaluate("window.stopLive()")
        time.sleep(1)
        browser.close()


main()
