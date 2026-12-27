#!/usr/bin/env python3
"""Draws the app icon PNGs (web and Android) with Pillow, from the same
32x32 design as web/app/icons/icon.svg."""
import os
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PTS = [(5, 16), (8, 16), (10, 9), (13, 23), (16, 5), (19, 25), (22, 13), (24, 16), (27, 16)]
BG, FG = (92, 211, 255, 255), (0, 21, 32, 255)

def draw(size, rounded=True, inset=0.0, stroke=2.4):
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    if rounded: d.rounded_rectangle([0, 0, S - 1, S - 1], radius=S * 8 / 32, fill=BG)
    else: d.rectangle([0, 0, S, S], fill=BG)
    k = S / 32 * (1 - 2 * inset); o = S * inset
    pts = [(o + x * k, o + y * k) for x, y in PTS]; w = max(1, int(stroke * k))
    d.line(pts, fill=FG, width=w, joint="curve")
    for p in (pts[0], pts[-1]): d.ellipse([p[0] - w / 2, p[1] - w / 2, p[0] + w / 2, p[1] + w / 2], fill=FG)
    return im.resize((size, size), Image.LANCZOS)

def save(im, path):
    os.makedirs(os.path.dirname(path), exist_ok=True); im.save(path, optimize=True)

web = os.path.join(ROOT, "web", "app", "icons")
for s in (192, 512):
    save(draw(s), f"{web}/icon-{s}.png"); save(draw(s, rounded=False, inset=0.2, stroke=2.6), f"{web}/maskable-{s}.png")
save(draw(180), f"{web}/apple-touch-icon.png")
save(draw(64), os.path.join(ROOT, "web", "site", "favicon-64.png"))
res = os.path.join(ROOT, "android", "app", "src", "main", "res")
for q, s in (("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)):
    save(draw(s), f"{res}/mipmap-{q}/ic_launcher.png")
    save(draw(s, rounded=False, inset=0.0).resize((s, s)), f"{res}/mipmap-{q}/ic_launcher_square.png")
    fg = Image.new("RGBA", (int(s * 2.25), int(s * 2.25)), (0, 0, 0, 0))  # 108dp foreground
    inner = draw(int(s * 2.25), rounded=False, inset=0.27, stroke=2.6)
    px = inner.load()
    for y in range(inner.size[1]):
        for x in range(inner.size[0]):
            if px[x, y][:3] == BG[:3]: px[x, y] = (0, 0, 0, 0)
    save(inner, f"{res}/mipmap-{q}/ic_launcher_foreground.png")
print("icons written")
