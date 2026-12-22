"""Spike S10: gpt-realtime-2.1 / -mini with a still frame and a click function, text-only output.

GPT-Live streams video but can only "say" coordinates at speech pace. The Realtime API takes images
(one item per frame, not a video track), can call functions and can answer in text only. How fast and
how precise is one click on the same synthetic keypad as S8?

  voice - the frame is sent as an image item, then the spoken command is streamed in real time;
          server VAD ends the turn. Latency from the end of speech to the completed click(x, y).
  text  - image + text command in one item, then response.create. Latency from the send.

Usage: python3 -I driver.py <deployment> <voice|text> [trials] [easy|hard]
"""
import asyncio
import base64
import json
import os
import random
import ssl
import sys
import time
import tomllib
import wave
from pathlib import Path

import websockets
from playwright.async_api import async_playwright

DEPLOY, MODE = sys.argv[1], sys.argv[2]
N = int(sys.argv[3]) if len(sys.argv) > 3 else 10
HARD = len(sys.argv) > 4 and sys.argv[4] == "hard"
HERE = Path(__file__).parent
S8 = HERE.parent / "s8-direct-action"
cfg = tomllib.loads((Path.home() / ".codex/config.toml").read_text())
BASE = cfg["model_providers"]["azure"]["base_url"].rstrip("/")
WSS = BASE.replace("https://", "wss://") + f"/realtime?model={DEPLOY}"
KEY = os.environ["AZURE_OPENAI_API_KEY"]
SSL = ssl.create_default_context(cafile="/etc/ssl/cert.pem")  # python.org builds ship without system roots
FRAME = (
    "图片是一个 1280 像素宽、800 像素高的按键盘，深灰色圆角小按键上有白色两位数 10 到 39，按键位置每次都会变。"
    if HARD else
    "图片是一个 1280 像素宽、800 像素高的按键盘，深灰色圆角按键上有白色数字 0 到 9，按键位置每次都会变。"
)
TOOL = {
    "type": "function", "name": "click",
    "description": "点击图片上的一个位置，坐标是 1280×800 图片里的像素坐标，原点在左上角。",
    "parameters": {"type": "object", "properties": {"x": {"type": "integer"}, "y": {"type": "integer"}}, "required": ["x", "y"]},
}
SESSION = {
    "type": "realtime",
    "output_modalities": ["text"],
    "instructions": FRAME + "用户要求点哪个键，就根据最新的图片调用一次 click，坐标取该键的中心。不要输出文字。",
    "tools": [TOOL],
    "tool_choice": "required",
    "audio": {"input": {"turn_detection": {"type": "server_vad", "silence_duration_ms": 300, "create_response": True}}},
}


def pcm(path):
    with wave.open(str(path)) as w:
        assert w.getframerate() == 24000 and w.getsampwidth() == 2 and w.getnchannels() == 1
        return w.readframes(w.getnframes())


async def trial(ws_url, image, label, wav):
    async with websockets.connect(ws_url, extra_headers={"api-key": KEY}, max_size=2**24, ssl=SSL) as ws:
        await ws.send(json.dumps({"type": "session.update", "session": SESSION}))
        while True:
            ev = json.loads(await ws.recv())
            if ev["type"] == "session.updated":
                break
            if ev["type"] == "error":
                return {"error": ev["error"]}
        img = {"type": "input_image", "image_url": image}
        if MODE == "text":
            await ws.send(json.dumps({"type": "conversation.item.create", "item": {"type": "message", "role": "user", "content": [img, {"type": "input_text", "text": f"点一下数字{label}"}]}}))
            t0 = time.perf_counter()
            await ws.send(json.dumps({"type": "response.create"}))
        else:
            await ws.send(json.dumps({"type": "conversation.item.create", "item": {"type": "message", "role": "user", "content": [img]}}))
            audio = pcm(wav)
            chunk = 24000 * 2 * 40 // 1000  # 40 ms

            async def stream():
                for i in range(0, len(audio), chunk):
                    await ws.send(json.dumps({"type": "input_audio_buffer.append", "audio": base64.b64encode(audio[i:i + chunk]).decode()}))
                    await asyncio.sleep(0.04)
                end = time.perf_counter()
                silence = base64.b64encode(b"\0" * chunk).decode()
                for _ in range(40):  # keep the stream alive while VAD decides
                    await ws.send(json.dumps({"type": "input_audio_buffer.append", "audio": silence}))
                    await asyncio.sleep(0.04)
                return end

            streamer = asyncio.create_task(stream())
            t0 = None
        events, args, t_args, t_first = [], None, None, None
        deadline = time.perf_counter() + 25
        while time.perf_counter() < deadline:
            try:
                ev = json.loads(await asyncio.wait_for(ws.recv(), timeout=deadline - time.perf_counter()))
            except asyncio.TimeoutError:
                break
            now = time.perf_counter()
            events.append((ev["type"], now))
            if ev["type"] == "error":
                return {"error": ev["error"]}
            if ev["type"] == "response.created":
                t_first = t_first or now
            if ev["type"] == "response.function_call_arguments.done":
                args, t_args = json.loads(ev["arguments"]), now
            if ev["type"] == "response.done" and args:
                break
        if MODE == "voice":
            if t0 is None:
                t0 = await streamer
        transcript = next((e for e in events if e[0] == "conversation.item.input_audio_transcription.completed"), None)
        speech_stopped = next((t for k, t in events if k == "input_audio_buffer.speech_stopped"), None)
        return {
            "args": args,
            "ms": round((t_args - t0) * 1000) if t_args else None,
            "vad_ms": round((speech_stopped - t0) * 1000) if speech_stopped else None,
            "response_created_ms": round((t_first - t0) * 1000) if t_first else None,
        }


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True, channel="chrome")
        page = await b.new_page()
        await page.set_content((S8 / "page.html").read_text())
        await page.evaluate(f"window.hard = {str(HARD).lower()}")
        rng = random.Random(int(time.time()))
        out = HERE / f"results-{DEPLOY}-{MODE}{'-hard' if HARD else ''}.jsonl"
        out.write_text("")
        for i in range(N):
            seed = rng.randrange(1, 10**6)
            label = str(rng.randrange(10, 40)) if HARD else str(rng.randrange(10))
            await page.evaluate(f"window.shuffle({seed})")
            await asyncio.sleep(0.1)
            image = await page.evaluate("document.getElementById('c').toDataURL('image/jpeg', 0.85)")
            wav = S8 / "wav" / (f"h{label}.wav" if HARD else f"d{label}.wav")
            r = await trial(WSS, image, label, wav)
            if r.get("args"):
                s = await page.evaluate("([l, x, y]) => window.score(l, x, y)", [label, r["args"]["x"], r["args"]["y"]])
                r.update(hit=s["hit"], err=s["err"], landed=s["landedOn"])
            r.update(label=label, seed=seed)
            with out.open("a") as f:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
            print(f"#{i+1} key {label} ms={r.get('ms')} vad={r.get('vad_ms')} hit={r.get('hit')} err={r.get('err')} {r.get('error', '')}")
        await b.close()


asyncio.run(main())
