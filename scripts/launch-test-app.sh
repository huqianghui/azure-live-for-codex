#!/bin/bash
# The installed app for a hand-run test, the way the suite runner starts it: its own instance on the test port, and
# SILENCE as the microphone (--alc-e2e-audio), never the real one. Started once without it (2027-01-02), the test
# app heard a video playing in the person's browser, took its words for requests and GPT-Live answered aloud.
#   scripts/launch-test-app.sh            # then drive it over CDP on port ${ALC_CDP_PORT:-9340}
set -euo pipefail
PORT="${ALC_CDP_PORT:-9340}"
W=/tmp/alc-e2e-silence.wav
[ -f "$W" ] || python3 -I -c '
import struct, sys
n = 24000 * 4
sys.stdout.buffer.write(b"RIFF" + struct.pack("<I", 36 + n * 2) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, 24000, 48000, 2, 16) + b"data" + struct.pack("<I", n * 2) + bytes(n * 2))' > "$W"
pgrep -f -- "--remote-debugging-port=$PORT" >/dev/null && { echo "a test app already runs on port $PORT" >&2; exit 1; }
open -g -n "/Applications/Azure Live for Codex.app" --args "--remote-debugging-port=$PORT" --alc-lang=zh "--alc-e2e-audio=$W"
echo "started on port $PORT with silence as the microphone"
