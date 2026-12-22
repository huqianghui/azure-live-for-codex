"""Draw the app icon (rounded square, blue gradient, a sound wave over a terminal prompt) as PNGs
and assemble build/icon.icns with iconutil. Pure standard library, run with python3 -I."""
import math, os, struct, subprocess, sys, zlib

def png(path, size, px):
    raw = b"".join(b"\x00" + bytes(px[y * size * 4:(y + 1) * size * 4]) for y in range(size))
    def chunk(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    open(path, "wb").write(data)

def render(size):
    px = bytearray(size * size * 4)
    s = size / 1024.0
    r = 185 * s; pad = 100 * s
    for y in range(size):
        for x in range(size):
            # rounded-rect mask (macOS icon grid: 824 px body inside 1024)
            cx = min(max(x, pad + r), size - pad - r); cy = min(max(y, pad + r), size - pad - r)
            d = math.hypot(x - cx, y - cy)
            a = max(0.0, min(1.0, r - d + 0.5)) if (x < pad + r or x > size - pad - r) and (y < pad + r or y > size - pad - r) else (1.0 if pad <= x <= size - pad and pad <= y <= size - pad else 0.0)
            if a <= 0: continue
            t = (x + y) / (2 * size)
            R = int(18 + 30 * t); G = int(92 + 60 * t); B = int(230 - 40 * t)
            # sound wave: vertical bars across the middle
            u = (x - pad) / (size - 2 * pad); v = (y - size * 0.40) / (size * 0.20)
            bars = 9; bi = int(u * bars); bu = u * bars - bi
            h = [0.25, 0.45, 0.7, 0.95, 0.6, 0.9, 0.65, 0.4, 0.22][min(bi, 8)] if 0 <= u < 1 else 0
            if 0.25 < bu < 0.75 and abs(v) < h and 0.12 < u < 0.88:
                R, G, B = 255, 255, 255
            # prompt chevron and cursor near the bottom
            yy = (y - size * 0.73) / s; xx = (x - size * 0.30) / s
            if abs(abs(yy) - ((90 - xx) * 0.8)) < 18 and 0 < xx < 90 and abs(yy) < 72:
                R, G, B = 220, 235, 255
            if 0.42 * size < x < 0.62 * size and abs(y - size * 0.79) < 14 * s:
                R, G, B = 220, 235, 255
            i = (y * size + x) * 4
            px[i:i + 4] = bytes((R, G, B, int(255 * a)))
    return px

out = sys.argv[1] if len(sys.argv) > 1 else "build"
iconset = os.path.join(out, "icon.iconset"); os.makedirs(iconset, exist_ok=True)
base = render(1024)
png(os.path.join(out, "icon.png"), 1024, base)
for sz in (16, 32, 128, 256, 512):
    for scale in (1, 2):
        n = sz * scale
        subprocess.run(["sips", "-z", str(n), str(n), os.path.join(out, "icon.png"), "--out", os.path.join(iconset, f"icon_{sz}x{sz}{'@2x' if scale == 2 else ''}.png")], check=True, capture_output=True)
subprocess.run(["iconutil", "-c", "icns", iconset, "-o", os.path.join(out, "icon.icns")], check=True)
print("wrote", os.path.join(out, "icon.icns"))
