"""Paints the sky pictures of Oli's island: the pastel moon (planet.webp), the Castle of Shadows on the horizon
(hive.webp) and the Enchanted Forest skyline (top half of ruins.webp; the bottom half is kept)."""
import math, os, numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); TEX = os.path.join(ROOT, "public", "textures")
OLD = os.path.join(ROOT, "scripts", "old_models")
rng = np.random.default_rng(7); TAU = 2 * math.pi


def hexc(h): h = h.lstrip("#"); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float) / 255


def moon():
    W, H, S = 1024, 588, 2; w, h = W * S, H * S
    y, x = np.mgrid[0:h, 0:w].astype(float); cx, cy, R = 512 * S, 294 * S, 262 * S
    d = np.hypot(x - cx, y - cy) / R
    # a pearly moon, cream where the light falls, pink then lilac toward the edge
    lx, ly = (x - cx) / R, (y - cy) / R; lit = np.clip(0.55 - 0.45 * lx - 0.5 * ly, 0, 1)
    col = hexc("#C9B6F4")[None, None] * (1 - lit[..., None]) + hexc("#FFE9F4")[None, None] * lit[..., None]
    col = col * (1 - 0.25 * np.clip(d, 0, 1)[..., None] ** 3) + hexc("#F6B8DC")[None, None] * 0.25 * np.clip(d, 0, 1)[..., None] ** 3
    # soft seas and craters
    shade = np.zeros((h, w))
    for k in range(26):
        a, r = rng.uniform(0, 2 * math.pi), math.sqrt(rng.uniform(0, 0.75)); cr = rng.uniform(0.04, 0.16) * (1.4 if k < 5 else 1)
        px, py = cx + math.cos(a) * r * R, cy + math.sin(a) * r * R; dd = np.hypot(x - px, y - py) / (cr * R)
        shade += (0.12 if k < 5 else 0.06) * np.clip(1 - dd, 0, 1) ** 1.5
    col = col * (1 - shade[..., None]) + hexc("#B59BE6")[None, None] * shade[..., None] * 0.35
    alpha = np.clip((1 - d) * R / 1.5, 0, 1)
    # a thin rainbow halo just outside the rim
    ang = (np.arctan2(y - cy, x - cx) / (2 * math.pi) + 0.5)
    hue = np.stack([0.5 + 0.5 * np.cos(2 * math.pi * (ang + t)) for t in (0, 1 / 3, 2 / 3)], -1) * 0.55 + 0.45
    ring = np.exp(-((d - 1.025) / 0.03) ** 2) * 0.5 * (d > 1.0) + 0.5 * (d <= 1.0)
    col = np.where(alpha[..., None] > 0, col, hue); a2 = np.maximum(alpha, ring)
    col = col * alpha[..., None] + hue * (1 - alpha[..., None])
    img = np.dstack([np.clip(col, 0, 1) * 255, a2 * 255]).astype(np.uint8)
    im = Image.fromarray(img, "RGBA")
    dr = ImageDraw.Draw(im)
    for k in range(9):   # sparkles round it
        a = rng.uniform(0, 2 * math.pi); r = rng.uniform(1.15, 1.75) * R; px, py = cx + math.cos(a) * r * 1.6, cy + math.sin(a) * r * 0.95
        if not (30 * S < px < w - 30 * S and 24 * S < py < h - 24 * S): continue
        s = rng.uniform(10, 22) * S
        dr.polygon([(px, py - s), (px + s * 0.22, py - s * 0.22), (px + s, py), (px + s * 0.22, py + s * 0.22), (px, py + s), (px - s * 0.22, py + s * 0.22), (px - s, py), (px - s * 0.22, py - s * 0.22)], fill=(255, 246, 214, 235))
    im = im.resize((W, H), Image.LANCZOS); im.save(os.path.join(TEX, "planet.webp"), "WEBP", quality=92, method=6)


def castle():
    """The Castle of Shadows: towers with thorny roofs, glowing windows, thorn vines; mauve like the old horizon."""
    W, H, S = 1280, 528, 2; w, h = W * S, H * S
    mask = Image.new("L", (w, h), 0); m = ImageDraw.Draw(mask); glow = Image.new("L", (w, h), 0); g = ImageDraw.Draw(glow)
    base = h - 1
    # hills along the bottom
    pts = [(0, base)] + [(x, base - (70 + 40 * math.sin(x / w * 7.1) + 30 * math.sin(x / w * 17.3)) * S) for x in np.linspace(0, w, 60)] + [(w, base)]
    m.polygon(pts, fill=255)
    def tower(cx, top, wd, roof_h, crenel=True):
        cx, top, wd, roof_h = cx * S, top * S, wd * S, roof_h * S
        m.rectangle([cx - wd / 2, top + roof_h * 0.85, cx + wd / 2, base], fill=255)
        m.polygon([(cx - wd * 0.72, top + roof_h), (cx, top), (cx + wd * 0.72, top + roof_h)], fill=255)
        for s in (-1, 1): m.polygon([(cx + s * wd * 0.55, top + roof_h * 0.92), (cx + s * wd * 0.95, top + roof_h * 0.62), (cx + s * wd * 0.62, top + roof_h * 1.02)], fill=255)
        for k in range(int((base - top - roof_h) / (46 * S))):
            yy = top + roof_h + 30 * S + k * 46 * S
            if yy > base - 60 * S: break
            for xx in ((cx,) if wd < 60 * S else (cx - wd * 0.22, cx + wd * 0.22)):
                if rng.random() < 0.7: g.rounded_rectangle([xx - 6 * S, yy, xx + 6 * S, yy + 16 * S], radius=6 * S, fill=255)
    for cx, top, wd, rh in ((640, 18, 120, 120), (520, 110, 80, 90), (760, 100, 84, 95), (395, 190, 64, 70), (885, 180, 66, 72), (250, 270, 52, 60), (1030, 262, 54, 60), (120, 330, 40, 48), (1160, 325, 42, 50)):
        tower(cx, top, wd, rh)
    m.rectangle([470 * S, 250 * S, 810 * S, base], fill=255)   # the keep between the middle towers
    for x0, x1 in ((395, 520), (760, 885), (250, 395), (885, 1030)): m.rectangle([x0 * S, 300 * S, x1 * S, base], fill=255)
    for k in range(12):   # battlements
        for x0, x1, y0 in ((470, 810, 250), (250, 470, 300), (810, 1030, 300)):
            xx = x0 + (x1 - x0) * (k + 0.5) / 12; m.rectangle([(xx - 7) * S, (y0 - 14) * S, (xx + 7) * S, y0 * S], fill=255)
    g.rounded_rectangle([610 * S, 390 * S, 670 * S, 470 * S], radius=28 * S, fill=255)   # the great door, glowing
    # thorn vines arching from the hills up the towers
    for sx in (-1, 1):
        for k in range(3):
            x0 = 640 + sx * (150 + k * 150); pts = [((x0 + sx * 60 * math.sin(t * 2.4) - sx * t * 70) * S, (base / S - t * (260 - k * 60)) * S) for t in np.linspace(0, 1, 24)]
            for i in range(len(pts) - 1):
                wv = (10 - 7 * i / len(pts)) * S; m.line([pts[i], pts[i + 1]], fill=255, width=int(wv))
                if i % 4 == 2: px, py = pts[i]; m.polygon([(px, py), (px + sx * 22 * S, py - 10 * S), (px + 4 * S, py + 6 * S)], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(1.2 * S)); glowb = glow.filter(ImageFilter.GaussianBlur(5 * S))
    M = np.asarray(mask, float) / 255; G = np.clip(np.asarray(glow, float) / 255 * 0.9 + np.asarray(glowb, float) / 255 * 0.7, 0, 1) * M
    yy = np.linspace(0, 1, h)[:, None] * np.ones((1, w))
    body = hexc("#8E5A86")[None, None] * (1 - 0.35 * yy[..., None]) + hexc("#C494BC")[None, None] * 0.35 * yy[..., None]
    col = body * (1 - G[..., None]) + hexc("#FF3FB0")[None, None] * G[..., None]
    img = np.dstack([np.clip(col, 0, 1) * 255, M * 255]).astype(np.uint8)
    Image.fromarray(img, "RGBA").resize((W, H), Image.LANCZOS).save(os.path.join(TEX, "hive.webp"), "WEBP", quality=92, method=6)


def forest():
    """The skyline of the Enchanted Forest, white on black, over the top half of ruins.webp; it tiles left to right."""
    old = os.path.join(OLD, "ruins.webp"); src = Image.open(old if os.path.exists(old) else os.path.join(TEX, "ruins.webp")).convert("L")
    W, H = src.size; half = H // 2; S = 2; w, h = W * S, half * S
    m = Image.new("L", (w, h), 0); d = ImageDraw.Draw(m); ground = h - 30 * S
    d.rectangle([0, ground, w, h], fill=255)
    def round_tree(x, top, r):
        d.rectangle([x - r * 0.12, top + r * 1.6, x + r * 0.12, ground], fill=255)
        for dx, dy, rr in ((0, 0.6, 0.75), (-0.5, 1.0, 0.6), (0.5, 1.05, 0.62), (0, 1.3, 0.55)): d.ellipse([x + dx * r - rr * r, top + dy * r - rr * r, x + dx * r + rr * r, top + dy * r + rr * r], fill=255)
    def fir(x, top, wd):
        for k in range(4):
            y0 = top + k * (ground - top) * 0.2; d.polygon([(x, y0), (x + wd * (0.3 + k * 0.18), y0 + (ground - top) * 0.32), (x - wd * (0.3 + k * 0.18), y0 + (ground - top) * 0.32)], fill=255)
        d.rectangle([x - wd * 0.06, top, x + wd * 0.06, ground], fill=255)
    def mush(x, top, r):
        d.rectangle([x - r * 0.18, top + r * 0.4, x + r * 0.18, ground], fill=255); d.pieslice([x - r, top, x + r, top + r * 1.4], 180, 360, fill=255)
    def castle_tower(x, top, wd):
        d.rectangle([x - wd / 2, top + wd * 1.6, x + wd / 2, ground], fill=255); d.polygon([(x - wd * 0.75, top + wd * 1.65), (x, top), (x + wd * 0.75, top + wd * 1.65)], fill=255)
        d.line([(x, top), (x, top - wd * 0.6)], fill=255, width=int(3 * S)); d.polygon([(x, top - wd * 0.6), (x + wd * 0.55, top - wd * 0.45), (x, top - wd * 0.3)], fill=255)
        for k in range(3): d.ellipse([x - 7 * S, top + wd * 2.2 + k * 60 * S, x + 7 * S, top + wd * 2.2 + k * 60 * S + 22 * S], fill=0)
    # left and right clusters, a low wood across the middle (like the old picture: busy ends, open middle)
    for x, t, r in ((40, 250, 95), (190, 150, 110), (330, 260, 80), (450, 300, 70), (1100, 290, 75), (1230, 200, 100), (1400, 240, 90), (1500, 300, 70)): round_tree(x * S, t * S, r * S)
    for x, t, wd in ((110, 90, 60), (270, 200, 45), (1170, 120, 55), (1330, 170, 50), (560, 330, 30), (980, 320, 34)): fir(x * S, t * S, wd * S)
    for x, t, r in ((600, 380, 55), (690, 400, 40), (930, 370, 60), (1030, 395, 45), (780, 410, 38)): mush(x * S, t * S, r * S)
    castle_tower(1290 * S, 20 * S, 60 * S); castle_tower(1205 * S, 120 * S, 42 * S)
    # a unicorn on the hill in the middle
    hx, hy = 840 * S, 380 * S; u = 1.4 * S
    d.ellipse([hx - 48 * u, hy - 20 * u, hx + 48 * u, hy + 22 * u], fill=255)
    for lx in (-38, -22, 24, 40): d.rectangle([hx + (lx - 5) * u, hy, hx + (lx + 5) * u, ground], fill=255)
    d.polygon([(hx + 30 * u, hy - 8 * u), (hx + 52 * u, hy - 52 * u), (hx + 70 * u, hy - 46 * u), (hx + 50 * u, hy)], fill=255)
    d.ellipse([hx + 48 * u, hy - 66 * u, hx + 86 * u, hy - 40 * u], fill=255)
    d.polygon([(hx + 64 * u, hy - 62 * u), (hx + 80 * u, hy - 98 * u), (hx + 72 * u, hy - 60 * u)], fill=255)
    d.polygon([(hx - 46 * u, hy - 10 * u), (hx - 76 * u, hy + 10 * u), (hx - 62 * u, hy + 30 * u), (hx - 44 * u, hy + 6 * u)], fill=255)
    d.rectangle([0, 470 * S, w, ground], fill=255)
    top = m.resize((W, half), Image.LANCZOS)
    out = src.copy(); out.paste(top, (0, 0))
    out.convert("RGB").save(os.path.join(TEX, "ruins.webp"), "WEBP", quality=92, method=6)


def jelly_cells():
    """The Shadow Jellyfish in place of the Weaver (bottom-left cell of ruins.webp) and a halo of light rings in place of
    her web (bottom-middle cell). The moon (bottom-right) stays."""
    img = Image.open(os.path.join(TEX, "ruins.webp")).convert("L"); W, H = img.size; c = W // 3; top = H // 2; S = 2
    m = Image.new("L", (c * S, (H - top) * S), 0); d = ImageDraw.Draw(m); w, h = m.size; cx = w / 2
    d.pieslice([cx - 190 * S, 40 * S, cx + 190 * S, 380 * S], 180, 360, fill=255)           # the bell
    for k in range(9):                                                                       # its ruffled rim
        x = cx - 190 * S + k * 380 * S / 8; d.ellipse([x - 26 * S, 190 * S, x + 26 * S, 236 * S], fill=255)
    for k in range(8):                                                                       # eight wavy tentacles
        x0 = cx - 160 * S + k * 320 * S / 7; pts = [(x0 + 28 * S * math.sin(t * 7 + k), 220 * S + t * (250 + 30 * (k % 3)) * S) for t in np.linspace(0, 1, 30)]
        for i in range(len(pts) - 1): d.line([pts[i], pts[i + 1]], fill=255, width=int((18 - 14 * i / len(pts)) * S))
    for sx in (-1, 1):                                                                       # eyes and brows cut out of it
        d.ellipse([cx + sx * 70 * S - 30 * S, 120 * S, cx + sx * 70 * S + 30 * S, 185 * S], fill=0)
        d.line([(cx + sx * 30 * S, 112 * S), (cx + sx * 110 * S, 100 * S)], fill=0, width=10 * S)
    img.paste(m.resize((c, H - top), Image.LANCZOS), (0, top))
    a = Image.new("L", (c * S, (H - top) * S), 0); d = ImageDraw.Draw(a); w, h = a.size
    for k in range(7):                                                                       # rings of light, thinner and fainter outward
        r = (40 + k * 34) * S; v = int(255 * (1 - k / 8)); pts = [(w / 2 + (r + 6 * S * math.sin(t * 12 + k)) * math.cos(t), h / 2 + (r + 6 * S * math.sin(t * 12 + k)) * math.sin(t)) for t in np.linspace(0, TAU, 200)]
        d.line(pts + [pts[0]], fill=v, width=max(1, int((5 - k * 0.5) * S)))
    img.paste(a.resize((c, H - top), Image.LANCZOS), (c, top))
    img.convert("RGB").save(os.path.join(TEX, "ruins.webp"), "WEBP", quality=92, method=6)


if __name__ == "__main__":
    import shutil
    for f in ("planet", "hive", "ruins"):
        p = os.path.join(OLD, f + ".webp")
        if not os.path.exists(p): shutil.copy(os.path.join(TEX, f + ".webp"), p)
    moon(); castle(); forest(); jelly_cells()

