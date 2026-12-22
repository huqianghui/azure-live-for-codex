"""Spike S10c: gpt-realtime-2.1 as a silent pointer on the real macOS Calculator.

Same three spoken tasks, same Calculator, same AXPress tool and same clock as S9's GPT-Live runs
(spikes/s9-real-desktop, read-only here): time 0 is the end of the user's speech, every press and the
finish are measured from there, and the Calculator display is read back as ground truth.

The model never sees pixels. It gets the Calculator's accessibility element names (AXIdentifier)
and answers with one silent function call carrying the whole key sequence; the app presses them.

  voice - the task WAV is streamed in real time; server VAD ends the turn (realtime as a second
          listener next to GPT-Live).
  text  - the task as text, i.e. what GPT-Live's input transcript would hand over. The clock
          starts when the text is sent, so GPT-Live's transcript delay is NOT included.

Needs Accessibility for the terminal (System Events + AXPress) and the desktop lease.
Usage: python3 -I driver.py <deployment> <voice|text> [rounds]
"""
import asyncio
import base64
import json
import os
import ssl
import subprocess
import sys
import time
import tomllib
import wave
from pathlib import Path

import websockets

DEPLOY, MODE = sys.argv[1], sys.argv[2]
ROUNDS = int(sys.argv[3]) if len(sys.argv) > 3 else 5
HERE = Path(__file__).parent
S9 = HERE.parent / "s9-real-desktop"
cfg = tomllib.loads((Path.home() / ".codex/config.toml").read_text())
WSS = cfg["model_providers"]["azure"]["base_url"].rstrip("/").replace("https://", "wss://") + f"/realtime?model={DEPLOY}"
KEY = os.environ["AZURE_OPENAI_API_KEY"]
SSL = ssl.create_default_context(cafile="/etc/ssl/cert.pem")
TASKS = [
    ("t1", "帮我在计算器上算七乘八。", "56"),
    ("t2", "帮我在计算器上算十二加三十四。", "46"),
    ("t3", "帮我在计算器上算一百二十三乘四十五,再减去六百七十八。", "4,857"),
]
KEYPAD = "group 1 of group 1 of splitter group 1 of group 1 of window 1"
SCROLL = "of group 1 of group 1 of splitter group 1 of group 1 of window 1"


def osa(*lines):
    return subprocess.run(["osascript", *sum((["-e", l] for l in lines), [])], capture_output=True, text=True).stdout.strip()


def se(cmd):
    return f'tell application "System Events" to tell process "Calculator" to {cmd}'


def layout():
    ids = osa(se(f'get value of attribute "AXIdentifier" of every button of {KEYPAD}')).split(", ")
    pos = list(map(float, osa(se(f"get position of every button of {KEYPAD}")).split(", ")))
    size = list(map(float, osa(se(f"get size of every button of {KEYPAD}")).split(", ")))
    return {i: (pos[2 * k] + size[2 * k] / 2, pos[2 * k + 1] + size[2 * k + 1] / 2) for k, i in enumerate(ids)}


def display():
    e = osa(se(f"get value of static text 1 of scroll area 1 {SCROLL}"))
    r = osa(se(f"get value of static text 1 of scroll area 2 {SCROLL}"))
    return {"expression": e, "result": r}


def ensure_window():
    for _ in range(3):
        if osa(se("count windows")) not in ("", "0"):
            return
        subprocess.run(["open", "-a", "Calculator"]); time.sleep(2)
    raise SystemExit("Calculator has no window")


def clear():
    ensure_window()
    osa('tell application "Calculator" to activate', "delay 0.2",
        'tell application "System Events" to key code 53', 'tell application "System Events" to key code 53')


def press(xy):
    out = subprocess.run([str(S9 / "press"), str(round(xy[0])), str(round(xy[1]))], capture_output=True, text=True).stdout.strip()
    return out


def session(ids):
    return {
        "type": "realtime",
        "output_modalities": ["text"],
        "instructions": (
            "你在帮用户操作 macOS 计算器（基本模式）。按键的元素名（AXIdentifier）是：" + "、".join(ids) + "。"
            "用户让你算一道题时，调用一次 click，targets 按顺序列出要依次按下的元素名，最后按 Equals。"
            "多位数按位逐个输入。不要输出文字，不要自己算出结果。"
        ),
        "tools": [{
            "type": "function", "name": "click", "description": "按顺序按下计算器按键。",
            "parameters": {"type": "object", "properties": {"targets": {"type": "array", "items": {"type": "string"}, "description": "元素名，取自给出的列表"}}, "required": ["targets"]},
        }],
        "tool_choice": "required",
        "audio": {"input": {"turn_detection": {"type": "server_vad", "silence_duration_ms": 300, "create_response": True} if MODE == "voice" else None}},
    }


def pcm(path):
    with wave.open(str(path)) as w:
        return w.readframes(w.getnframes())


async def run_task(ids, name, text):
    async with websockets.connect(WSS, extra_headers={"api-key": KEY}, max_size=2**24, ssl=SSL) as ws:
        await ws.send(json.dumps({"type": "session.update", "session": session(ids)}))
        while True:
            ev = json.loads(await ws.recv())
            if ev["type"] == "session.updated":
                break
            if ev["type"] == "error":
                return {"error": ev["error"]}
        if MODE == "text":
            await ws.send(json.dumps({"type": "conversation.item.create", "item": {"type": "message", "role": "user", "content": [{"type": "input_text", "text": text}]}}))
            t0 = time.perf_counter()
            await ws.send(json.dumps({"type": "response.create"}))
            streamer = None
        else:
            audio, chunk = pcm(S9 / "wav" / f"{name}.wav"), 24000 * 2 * 40 // 1000

            speech = {}

            async def stream():
                for i in range(0, len(audio), chunk):
                    await ws.send(json.dumps({"type": "input_audio_buffer.append", "audio": base64.b64encode(audio[i:i + chunk]).decode()}))
                    await asyncio.sleep(0.04)
                speech["end"] = end = time.perf_counter()  # the clock starts here, as in S9
                silence = base64.b64encode(b"\0" * chunk).decode()
                for _ in range(50):
                    await ws.send(json.dumps({"type": "input_audio_buffer.append", "audio": silence}))
                    await asyncio.sleep(0.04)
                return end

            streamer = asyncio.create_task(stream())
            t0 = None
        args, t_call, heard = None, None, None
        deadline = time.perf_counter() + 30
        while time.perf_counter() < deadline and not args:
            try:
                ev = json.loads(await asyncio.wait_for(ws.recv(), timeout=deadline - time.perf_counter()))
            except asyncio.TimeoutError:
                break
            if ev["type"] == "error":
                return {"error": ev["error"]}
            if ev["type"] == "conversation.item.input_audio_transcription.completed":
                heard = ev.get("transcript")
            if ev["type"] == "response.function_call_arguments.done":
                args, t_call = json.loads(ev["arguments"]), time.perf_counter()
        if streamer:
            t0 = speech.get("end") or await streamer  # do not wait for the trailing silence
            streamer.cancel()
        return {"targets": (args or {}).get("targets"), "t0": t0, "t_call": t_call, "heard": heard}


async def main():
    clear()
    keys = layout()
    ids = list(keys)
    if len(ids) < 18:  # an empty list would make every run invalid (the model then guesses names)
        raise SystemExit(f"could not read the keypad: {ids}")
    print("keys:", ", ".join(ids))
    out = HERE / f"results-{DEPLOY}-{MODE}.jsonl"
    out.write_text("")
    for rnd in range(ROUNDS):
        for name, text, want in TASKS:
            clear()
            await asyncio.sleep(0.3)
            r = await run_task(ids, name, text)
            rec = {"round": rnd + 1, "task": name, "want": want, "targets": r.get("targets"), "error": r.get("error")}
            if r.get("targets"):
                t0 = r["t0"]
                rec["callMs"] = round((r["t_call"] - t0) * 1000)
                presses = []
                for tgt in r["targets"]:
                    xy = keys.get(tgt)
                    res = press(xy) if xy else "unknown-id"
                    presses.append({"t": round((time.perf_counter() - t0) * 1000), "key": tgt, "pressed": res})
                rec["presses"] = presses
                rec["doneMs"] = presses[-1]["t"] if presses else None
                d = display()
                rec["display"] = d
                rec["ok"] = d["result"] == want
            else:
                rec["ok"] = False
            with out.open("a") as f:
                f.write(json.dumps(rec, ensure_ascii=False) + "\n")
            print(f"r{rnd+1} {name} ok={rec['ok']} call={rec.get('callMs')} done={rec.get('doneMs')} n={len(rec.get('presses', []))} display={rec.get('display')} {rec.get('error') or ''}")
    clear()


asyncio.run(main())
