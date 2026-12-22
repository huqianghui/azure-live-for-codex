"""Spike S10b: can gpt-realtime-2.1 point silently if it never has to estimate pixels?

S10 asked gpt-realtime-2.1 for pixel coordinates and it missed often (4/10 with a text command).
GPT-Live can point precisely but only by speaking the coordinates. In the app the user talks to
GPT-Live, so what we could hand a text-only realtime model is the user's transcript plus the
current frame. This spike measures that: one text command + one frame in, a silent function call out.

  marks  - every key gets a letter badge (A, B, ...) drawn on the frame (Set-of-Marks); the model
           answers with letters, the app owns the geometry.
  names  - no badges; the model gets the element list (as an accessibility tree would give) and
           answers with element names. Easy by construction on this keypad: it measures the
           text path and latency, not vision.
  multi  - marks, but the command asks for three keys in order; one call must carry the sequence.

Same synthetic keypad as S8/S10 (spikes/s8-direct-action/page.html, read-only here).
Latency: from response.create to the completed function-call arguments.

Usage: python3 -I driver.py <deployment> <marks|names|multi> [trials] [easy|hard]
"""
import asyncio
import json
import os
import random
import ssl
import string
import sys
import time
import tomllib
from pathlib import Path

import websockets
from playwright.async_api import async_playwright

DEPLOY, MODE = sys.argv[1], sys.argv[2]
N = int(sys.argv[3]) if len(sys.argv) > 3 else 10
HARD = not (len(sys.argv) > 4 and sys.argv[4] == "easy")
HERE = Path(__file__).parent
S8 = HERE.parent / "s8-direct-action"
cfg = tomllib.loads((Path.home() / ".codex/config.toml").read_text())
BASE = cfg["model_providers"]["azure"]["base_url"].rstrip("/")
WSS = BASE.replace("https://", "wss://") + f"/realtime?model={DEPLOY}"
KEY = os.environ["AZURE_OPENAI_API_KEY"]
SSL = ssl.create_default_context(cafile="/etc/ssl/cert.pem")  # python.org builds ship without system roots

LETTERS = list(string.ascii_uppercase) + [a + b for a in "AB" for b in string.ascii_uppercase]
FRAME = (
    "图片是一个 1280×800 的按键盘，深灰色按键上有白色两位数 10 到 39，按键位置每次都会变。"
    if HARD else
    "图片是一个 1280×800 的按键盘，深灰色按键上有白色数字 0 到 9，按键位置每次都会变。"
)
if MODE == "names":
    TOOL_DESC, ITEM = "按顺序点击界面元素。targets 是元素名，必须取自给出的元素列表。", "元素名"
    RULE = "用户要点哪个键，就调用一次 click，targets 填元素名。不要输出文字。"
else:
    TOOL_DESC, ITEM = "按顺序点击界面元素。targets 是元素左上角黄色标签里的字母。", "标签字母"
    RULE = ("每个按键左上角有一个黄色字母标签。用户要点哪个键（按键上的数字），就找到那个键的标签字母，"
            "调用一次 click，targets 按顺序填标签字母。不要输出文字，不要猜坐标。")
TOOL = {
    "type": "function", "name": "click", "description": TOOL_DESC,
    "parameters": {"type": "object", "properties": {"targets": {"type": "array", "items": {"type": "string"}, "description": ITEM}}, "required": ["targets"]},
}
SESSION = {
    "type": "realtime",
    "output_modalities": ["text"],
    "instructions": FRAME + RULE,
    "tools": [TOOL],
    "tool_choice": "required",
    "audio": {"input": {"turn_detection": None}},
}

# Badges are drawn on a copy of the page canvas so page.html stays untouched.
EXPORT_JS = """([withMarks, letters]) => {
  const src = document.getElementById('c');
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d'); g.drawImage(src, 0, 0);
  if (withMarks) window.keys.forEach((k, i) => {
    g.fillStyle = '#facc15'; g.fillRect(k.x, k.y, 26, 20);
    g.fillStyle = '#000'; g.font = 'bold 15px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(letters[i], k.x + 13, k.y + 10);
  });
  return c.toDataURL('image/jpeg', 0.85);
}"""


async def trial(image, command, elements):
    async with websockets.connect(WSS, extra_headers={"api-key": KEY}, max_size=2**24, ssl=SSL) as ws:
        await ws.send(json.dumps({"type": "session.update", "session": SESSION}))
        while True:
            ev = json.loads(await ws.recv())
            if ev["type"] == "session.updated":
                break
            if ev["type"] == "error":
                return {"error": ev["error"]}
        content = [{"type": "input_image", "image_url": image}] if image else []
        text = command if not elements else f"界面元素列表：{'、'.join(elements)}。\n{command}"
        content.append({"type": "input_text", "text": text})
        await ws.send(json.dumps({"type": "conversation.item.create", "item": {"type": "message", "role": "user", "content": content}}))
        t0 = time.perf_counter()
        await ws.send(json.dumps({"type": "response.create"}))
        args, t_args, calls, texts = None, None, 0, ""
        deadline = time.perf_counter() + 25
        while time.perf_counter() < deadline:
            try:
                ev = json.loads(await asyncio.wait_for(ws.recv(), timeout=deadline - time.perf_counter()))
            except asyncio.TimeoutError:
                break
            if ev["type"] == "error":
                return {"error": ev["error"]}
            if ev["type"] == "response.function_call_arguments.done":
                calls += 1
                args = args or json.loads(ev["arguments"])
                t_args = t_args or time.perf_counter()
            if ev["type"] in ("response.output_text.delta", "response.text.delta"):
                texts += ev.get("delta", "")
            if ev["type"] == "response.done":
                break
        return {"targets": (args or {}).get("targets"), "calls": calls, "text": texts or None,
                "ms": round((t_args - t0) * 1000) if t_args else None}


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True, channel="chrome")
        page = await b.new_page()
        await page.set_content((S8 / "page.html").read_text())
        await page.evaluate(f"window.hard = {str(HARD).lower()}")
        rng = random.Random(int(time.time()))
        out = HERE / f"results-{DEPLOY}-{MODE}{'' if HARD else '-easy'}.jsonl"
        out.write_text("")
        ok = 0
        for i in range(N):
            seed = rng.randrange(1, 10**6)
            await page.evaluate(f"window.shuffle({seed})")
            await asyncio.sleep(0.1)
            keys = await page.evaluate("window.keys.map(k => k.label)")
            want = rng.sample(keys, 3) if MODE == "multi" else [rng.choice(keys)]
            command = ("依次点" + "、".join(want)) if MODE == "multi" else f"点一下{want[0]}"
            image = None if MODE == "names" else await page.evaluate(EXPORT_JS, [True, LETTERS])
            elements = [f"按键{k}" for k in sorted(keys, key=lambda _: rng.random())] if MODE == "names" else None
            if image and i == 0:
                import base64
                (HERE / f"frame-{MODE}.jpg").write_bytes(base64.b64decode(image.split(",", 1)[1]))
            r = await trial(image, command, elements)
            got = r.get("targets") or []
            if MODE == "names":
                pressed = [t.removeprefix("按键") for t in got]
            else:
                by_mark = {LETTERS[j]: k for j, k in enumerate(keys)}
                pressed = [by_mark.get(str(t).strip().upper()) for t in got]
            r.update(want=want, pressed=pressed, hit=pressed == want, seed=seed)
            ok += r["hit"]
            with out.open("a") as f:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
            print(f"#{i+1} want={want} got={got} pressed={pressed} hit={r['hit']} ms={r.get('ms')} calls={r.get('calls')} {r.get('error', '')}")
        print(f"\n{DEPLOY} {MODE}{'' if HARD else ' easy'}: {ok}/{N}")
        await b.close()


asyncio.run(main())
