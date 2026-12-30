"""One README use-case picture: the SkyLive capsule above the target app's window, on a soft background,
with a one-line caption. Used by scripts/readme-screenshots.mjs.

    python3 -I scripts/compose-shot.py out.png capsule.png window.png "caption"
"""
import sys

from PIL import Image, ImageDraw, ImageFont

out, capsule_path, window_path, caption = sys.argv[1:5]
overlay_path = sys.argv[5] if len(sys.argv) > 5 and sys.argv[5] else None
capsule = Image.open(capsule_path).convert("RGBA")
window = Image.open(window_path).convert("RGBA")
if overlay_path:
    # Guide marks: the app's own overlay window over the same rectangle, laid on the window picture.
    overlay = Image.open(overlay_path).convert("RGBA").resize(window.size)
    window.alpha_composite(overlay)

# The capsule page is wider than the pill and has a soft shadow: crop to the solid pixels.
solid = capsule.getchannel("A").point(lambda a: 255 if a > 160 else 0)
bbox = solid.getbbox()
if bbox:
    capsule = capsule.crop(bbox)

W = 1600
pad = 56
max_window_w = W - 2 * pad
if window.width > max_window_w:
    window = window.resize((max_window_w, round(window.height * max_window_w / window.width)), Image.Resampling.LANCZOS)
max_cap_w = min(capsule.width, W - 2 * pad)
if capsule.width > max_cap_w:
    capsule = capsule.resize((max_cap_w, round(capsule.height * max_cap_w / capsule.width)), Image.Resampling.LANCZOS)

font = None
# An English caption in the system's Latin font (PingFang sets curly quotes full width); Chinese in PingFang.
latin = all(ord(c) < 0x2E80 for c in caption)
for f in (["/System/Library/Fonts/SFNS.ttf", "/System/Library/Fonts/Helvetica.ttc"] if latin else []) + ["/System/Library/Fonts/PingFang.ttc", "/System/Library/Fonts/STHeiti Medium.ttc", "/System/Library/Fonts/Hiragino Sans GB.ttc"]:
    try:
        font = ImageFont.truetype(f, 34)
        break
    except OSError:
        continue
font = font or ImageFont.load_default()

caption_h = 72
H = pad + capsule.height + 36 + window.height + 28 + caption_h + pad // 2
img = Image.new("RGBA", (W, H), (236, 241, 247, 255))
# A gentle vertical gradient, like a desktop.
grad = ImageDraw.Draw(img)
for y in range(H):
    t = y / H
    grad.line([(0, y), (W, y)], fill=(int(226 + 14 * t), int(234 + 10 * t), int(246 + 4 * t), 255))

y = pad
img.alpha_composite(capsule, ((W - capsule.width) // 2, y))
y += capsule.height + 36

shadow = Image.new("RGBA", (window.width + 40, window.height + 40), (0, 0, 0, 0))
ImageDraw.Draw(shadow).rounded_rectangle([20, 24, window.width + 20, window.height + 24], radius=22, fill=(0, 0, 0, 40))
img.alpha_composite(shadow, ((W - window.width) // 2 - 20, y - 20))
img.alpha_composite(window, ((W - window.width) // 2, y))
y += window.height + 28

d = ImageDraw.Draw(img)
tw = d.textlength(caption, font=font)
d.text(((W - tw) / 2, y + 12), caption, font=font, fill=(40, 48, 60, 255))
img.convert("RGB").save(out, optimize=True)
