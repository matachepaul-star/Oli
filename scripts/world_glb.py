"""Oli's island: the scenery of all five chapters, rebuilt as a magic world on the joints and footprints of the old one.

    python3 scripts/world_glb.py [play city ruins port foundry hive]   # default: all

Every module keeps its name, its place (origin on the ground at its base centre), roughly its old size, and the
sockets the game uses (bot_* for the students who wave, rotor_* for the rainbow pinwheels, named moving parts). So
src/render/world.ts and themes.ts lay the new world out exactly as the old one. Machinery with its own animation code
(the Forge, the Great Turbine, the Hive's organs, the Smith's presses) is copied over unchanged.
"""
import math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from world_kit import (GLB, MATS, ROOFS, CRYSTALS, Piece, Rx, Ry, Rz, cloud, cone, crystal, cyl, ellipsoid, lathe, merge, read_old, rock, rot_to,
                       sbox, sockets_of, star, tile, tube, xf, U)

ROOT = os.path.dirname(HERE); MODELS = os.path.join(ROOT, "public", "models"); OLD = os.path.join(ROOT, "scripts", "old_models")
TAU = 2 * math.pi


def rng(seed): return np.random.default_rng(seed)


# ================================================================ building blocks
def windows(P, c, r, y0, y1, n=6, mat="lamp", size=(0.22, 0.34), phase=0.0, rows=None):
    """Arched lit windows round a round tower of radius r."""
    rows = rows or max(1, int((y1 - y0) / 2.6))
    for k in range(rows):
        y = y0 + (k + 0.5) * (y1 - y0) / rows
        for i in range(n):
            a = phase + TAU * (i + 0.5 * (k % 2)) / n; d = np.array((math.cos(a), 0, math.sin(a)))
            P.add(mat, sbox(np.asarray(c) + d * r * 0.98 + (0, y, 0), (size[0], size[1], size[0]), e=0.35, nu=P.n(8), nv=P.n(6)))


def crenels(P, c, r, y, n=10, mat="stone", size=0.34):
    for i in range(n):
        a = TAU * i / n; d = np.array((math.cos(a), 0, math.sin(a)))
        P.add(mat, sbox(np.asarray(c) + d * r + (0, y + size * 0.6, 0), (size * 0.55, size * 0.6, size * 0.55), e=0.3, nu=P.n(8), nv=P.n(6)))


def tower(P, c, r, y0, y1, roof="roofPink", cone_h=None, wall="stone", crenel=True, win=True, crystal_top=None, flag=False):
    c = np.asarray(c, float); cone_h = cone_h if cone_h is not None else r * 2.4
    P.add(wall, lathe([(r * 1.08, y0), (r * 1.04, y0 + 0.6), (r, y0 + 0.9), (r * 0.96, y1 - 0.4), (r * 1.02, y1)], P.n(24), c, cap_top=True))
    P.add("goldTrim", lathe([(r * 1.01, y1 - 0.08), (r * 1.1, y1), (r * 1.1, y1 + 0.16), (r * 1.01, y1 + 0.24)], P.n(24), c))
    if win and y1 - y0 > 2.5: windows(P, c, r, max(y0, 0.6), y1 - 1.0, n=max(3, int(r * 2.2)), phase=0.3)
    top = y1 + 0.24
    if crenel and cone_h < r * 0.3:
        crenels(P, c, r * 1.02, top, n=P.n(max(6, int(r * 5)))); return top + 0.6
    P.add(roof, lathe([(r * 1.28, top), (r * 1.2, top + cone_h * 0.08), (r * 0.62, top + cone_h * 0.5), (r * 0.18, top + cone_h * 0.88), (0.0001, top + cone_h)], P.n(24), c, cap_bottom=True))
    P.add("goldTrim", ellipsoid(c + (0, top + cone_h + 0.12, 0), (0.16, 0.16, 0.16), nu=P.n(10), nv=P.n(8)))
    if crystal_top: P.add(crystal_top, crystal(c + (0, top + cone_h + 0.2, 0), (0, 1, 0), 0.22, 0.9))
    if flag:
        P.add("goldTrim", cyl(0.04, 1.3, P.n(6), c + (0, top + cone_h, 0)))
        P.add(flag, xf(sbox((0, 0, 0), (0.42, 0.22, 0.03), e=0.3, nu=P.n(8), nv=P.n(6)), t=c + (0.46, top + cone_h + 1.05, 0)))
    return top + cone_h


def gable(P, c, w, d, y, h, mat, over=0.35):
    """A pitched roof along X: two slanted slabs and the two triangle ends."""
    c = np.asarray(c, float); a, b = w / 2 + over, d / 2 + over
    for s in (-1, 1):
        R = Rx(s * math.atan2(h, b)); L = math.hypot(h, b)
        P.add(mat, xf(sbox((0, 0, 0), (a, 0.12, L / 2), e=0.25, nu=P.n(10), nv=P.n(6)), R=R, t=c + (0, y + h / 2, s * b / 2)))
    tri = np.array([(-w / 2, y, -d / 2), (-w / 2, y, d / 2), (-w / 2, y + h * 0.98, 0), (w / 2, y, -d / 2), (w / 2, y, d / 2), (w / 2, y + h * 0.98, 0)]) + c
    P.add("stoneWarm", (tri, np.array([(-1, 0, 0)] * 3 + [(1, 0, 0)] * 3, float), np.array([(0, 2, 1), (3, 4, 5)])))


def cottage(P, c, w, d, h, roof="roofPink", wall="stoneWarm", door_z=1):
    c = np.asarray(c, float); wh = h * 0.58
    P.add(wall, sbox(c + (0, wh / 2, 0), (w / 2, wh / 2, d / 2), e=0.18, nu=P.n(14), nv=P.n(10)))
    gable(P, c, w, d, wh, h - wh, roof)
    P.add("wood", sbox(c + (0, 0.75, door_z * d / 2), (0.42, 0.75, 0.08), e=0.3, nu=P.n(8), nv=P.n(6)))
    for sx in (-1, 1):
        for y in ((wh * 0.55,) if wh < 3 else (wh * 0.35, wh * 0.72)):
            P.add("lamp", sbox(c + (sx * w * 0.28, y, door_z * d / 2), (0.32, 0.38, 0.07), e=0.35, nu=P.n(8), nv=P.n(6)))
            P.add("roofBlue" if roof != "roofBlue" else "roofPink", sbox(c + (sx * w * 0.28, y - 0.46, door_z * d / 2 + 0.08), (0.42, 0.07, 0.12), e=0.3, nu=P.n(8), nv=P.n(6)))
    P.add("stone", cyl(0.32, h * 0.4, P.n(10), c + (w * 0.3, h * 0.72, -d * 0.18)))


def terrace(P, c, w, d, y0, mat="stone"):
    """A stone platform reaching down to y0, with a mossy rim and arched niches."""
    if y0 > -0.3: return
    c = np.asarray(c, float); h = -y0
    P.add(mat, sbox(c + (0, y0 / 2 - 0.05, 0), (w / 2, h / 2 + 0.05, d / 2), e=0.12, nu=P.n(16), nv=P.n(10)))
    P.add("grass", sbox(c + (0, -0.02, 0), (w / 2 + 0.06, 0.12, d / 2 + 0.06), e=0.3, nu=P.n(14), nv=P.n(6)))
    for i in range(max(1, int(w / 2.4))):
        x = -w / 2 + (i + 0.5) * w / max(1, int(w / 2.4))
        P.add("ink", sbox(c + (x, y0 * 0.45, d / 2 + 0.02), (0.55, min(1.2, h * 0.25), 0.06), e=0.4, nu=P.n(8), nv=P.n(6)))


def tree(P, c, h, r, seed=0, leaves=("leaf", "leafDeep"), blossom="blossom", lean=(0, 0), fruit=None, trunk="bark"):
    g = rng(seed); c = np.asarray(c, float); top = c + (lean[0], h * 0.62, lean[1])
    P.add(trunk, tube([c, c + (lean[0] * 0.2, h * 0.25, lean[1] * 0.2), c + (lean[0] * 0.6, h * 0.45, lean[1] * 0.6), top], [r * 0.16, r * 0.12, r * 0.1, r * 0.08], n=P.n(12)))
    for k in range(3):   # roots
        a = TAU * k / 3 + seed
        P.add(trunk, tube([c + (0, 0.35, 0), c + (math.cos(a) * r * 0.22, 0.1, math.sin(a) * r * 0.22), c + (math.cos(a) * r * 0.34, -0.1, math.sin(a) * r * 0.34)], [r * 0.08, r * 0.05, r * 0.02], n=P.n(8)))
    for k in range(P.n(5, 2)):
        o = np.array((g.uniform(-1, 1) * r * 0.55, h * 0.62 + g.uniform(-0.1, 0.25) * h, g.uniform(-1, 1) * r * 0.55)) + (lean[0], 0, lean[1])
        P.add(leaves[k % len(leaves)], cloud(c + o, (r * g.uniform(0.42, 0.55), r * g.uniform(0.36, 0.46), r * g.uniform(0.42, 0.55)), puffs=P.n(6, 3), seed=seed * 7 + k, scale=0.4, nu=P.n(14), nv=P.n(9)))
    if blossom:
        for k in range(P.n(9, 3)):
            a = g.uniform(0, TAU); el = g.uniform(0.1, 1.1); d = np.array((math.cos(a) * math.cos(el), math.sin(el), math.sin(a) * math.cos(el)))
            P.add(blossom, ellipsoid(top + (0, h * 0.08, 0) + d * r * 0.78, (r * 0.07,) * 3, nu=P.n(8), nv=P.n(6)))
    if fruit:
        for k in range(P.n(6, 2)):
            a = g.uniform(0, TAU); P.add(fruit, ellipsoid(top + (math.cos(a) * r * 0.6, -r * 0.2 + g.uniform(0, r * 0.3), math.sin(a) * r * 0.6), (r * 0.06,) * 3, nu=P.n(8), nv=P.n(6)))


def mushroom(P, c, h, r, cap="mushCap", stem="mushStem", spots="mushStem", glow=None, tilt=0.0, seed=0):
    c = np.asarray(c, float); R = Rz(tilt)
    P.add(stem, xf(lathe([(r * 0.34, 0), (r * 0.26, h * 0.4), (r * 0.22, h * 0.85), (r * 0.3, h)], P.n(14)), R=R, t=c))
    capm = lathe([(r * 0.2, h * 0.92), (r, h * 0.95), (r * 0.98, h * 1.08), (r * 0.7, h * 1.32), (0.0001, h * 1.42)], P.n(20), cap_bottom=True)
    P.add(cap, xf(capm, R=R, t=c))
    if glow: P.add(glow, xf(lathe([(r * 0.24, h * 0.93), (r * 0.9, h * 0.96)], P.n(18)), R=R, t=c))
    g = rng(seed)
    for k in range(P.n(5, 2)):
        a = g.uniform(0, TAU); el = g.uniform(0.35, 0.9); p = np.array((math.cos(a) * r * 0.82 * math.cos(el), h * 1.02 + r * 0.42 * math.sin(el), math.sin(a) * r * 0.82 * math.cos(el)))
        P.add(spots, xf(ellipsoid(p, (r * 0.12, r * 0.05, r * 0.12), nu=P.n(8), nv=P.n(5)), R=R, t=c))


def rocks(P, c, r, n=4, seed=0, mat="cliff", flat=0.7):
    g = rng(seed); c = np.asarray(c, float)
    for k in range(n):
        o = np.array((g.uniform(-1, 1) * r, 0, g.uniform(-1, 1) * r)); s = r * g.uniform(0.35, 0.7)
        P.add(mat, rock(c + o + (0, s * flat * 0.5, 0), (s, s * flat, s * g.uniform(0.8, 1.1)), seed=seed * 5 + k, nu=P.n(14), nv=P.n(10)))


def flowers(P, c, r, n=8, seed=0, y=0.0, cols=("blossom", "flowerY", "crystalL")):
    g = rng(seed); c = np.asarray(c, float)
    for k in range(P.n(n, 2)):
        p = c + (g.uniform(-r, r), y, g.uniform(-r, r)); hh = g.uniform(0.2, 0.45)
        P.add("leafDeep", cyl(0.025, hh, P.n(5, 4), p, caps=False)); P.add(cols[k % len(cols)], ellipsoid(p + (0, hh, 0), (0.09, 0.06, 0.09), nu=P.n(8), nv=P.n(5)))


def crystals(P, c, r, h, mats=CRYSTALS, n=6, seed=0, base="cliff", spread=0.55):
    g = rng(seed); c = np.asarray(c, float)
    if base: rocks(P, c, r * 0.55, n=3, seed=seed + 11, mat=base, flat=0.5)
    for k in range(P.n(n, 3)):
        a = g.uniform(0, TAU); off = np.array((math.cos(a), 0, math.sin(a))) * r * g.uniform(0, spread); hh = h * g.uniform(0.45, 1.0) if k else h
        d = np.array((off[0] * 0.5, 1.0, off[2] * 0.5)) if k else np.array((0, 1.0, 0))
        P.add(mats[k % len(mats)], crystal(c + off + (0, r * 0.1, 0), d, r * g.uniform(0.18, 0.3) * (1.35 if not k else 1), hh, twist=g.uniform(0, 1)))


def thorns(P, c, r, h, n=7, seed=0, glow=True, spread=1.0):
    g = rng(seed); c = np.asarray(c, float)
    for k in range(P.n(n, 3)):
        a = g.uniform(0, TAU); base = c + np.array((math.cos(a), 0, math.sin(a))) * r * g.uniform(0.1, 0.7) * spread; hh = h * g.uniform(0.5, 1.0)
        bend = np.array((math.cos(a + 1.3), 0, math.sin(a + 1.3))) * hh * 0.18; tip = base + (0, hh, 0) + bend * 1.6
        pts = [base, base + (0, hh * 0.35, 0) + bend * 0.3, base + (0, hh * 0.7, 0) + bend, tip]
        P.add("thorn", tube(pts, [r * 0.16 * (1 - i / 4) + 0.02 for i in range(4)], n=P.n(10)))
        for j in range(2):
            q = pts[1 + j]; s = np.array((math.cos(a + j * 2.3), 0.5, math.sin(a + j * 2.3)))
            P.add("thorn", tube([q, q + s * hh * 0.08, q + s * hh * 0.16], [r * 0.05, r * 0.025, 0.005], n=P.n(6)))
        if glow: P.add("bioGlow", ellipsoid(tip, (r * 0.05 + 0.03,) * 3, nu=P.n(8), nv=P.n(6)))


def arch(P, span, h, thick=0.9, mat="stone", top=None, rainbow=False, y0=0.0, pillar_mat=None, depth=None):
    """An arch over the road: two pillars at ±span reaching a half-circle at height h."""
    depth = depth or thick; spring = h - span
    for s in (-1, 1):
        P.add(pillar_mat or mat, sbox((s * span, (y0 + spring) / 2, 0), (thick * 0.6, (spring - y0) / 2, depth * 0.6), e=0.15, nu=P.n(12), nv=P.n(10)))
        P.add("goldTrim", sbox((s * span, spring, 0), (thick * 0.72, 0.16, depth * 0.72), e=0.3, nu=P.n(10), nv=P.n(6)))
    bands = ["roofPink", "flowerY", "roofTeal", "roofBlue", "roofLilac"] if rainbow else [mat]
    for i, b in enumerate(bands):
        rr = span - (i - (len(bands) - 1) / 2) * thick * (1.0 / len(bands)) * (1.6 if rainbow else 0)
        pts = [(rr * math.cos(t), spring + rr * math.sin(t), 0) for t in np.linspace(0, math.pi, P.n(26))]
        P.add(b, tube(pts, [thick * (0.34 if rainbow else 0.55)] * len(pts), n=P.n(12), caps=False))
    if top: P.add(top, crystal((0, spring + span + thick * 0.2, 0), (0, 1, 0), 0.45, 1.6))


# ================================================================ the common road and its obstacles
LANE_X = (-1.2, 1.2)


def road_slab(P, top, variant=0, glow="lane", inlay="crystalL"):
    """Cobbles in a running bond, a mortar bed under them, and soft lines between the lanes."""
    P.add("mortar", sbox((0, -0.32, 0), (3.8, 0.28, 4.0), e=0.08, nu=P.n(10), nv=P.n(6)))
    g = rng(variant + 3); rows = 8
    for j in range(rows):
        z = -4 + (j + 0.5) * 8 / rows; off = 0.45 if j % 2 else 0
        xs = np.arange(-3.8 + off, 3.8, 0.9)
        for x0 in xs:
            a, b = max(x0, -3.75), min(x0 + 0.9, 3.75)
            if b - a < 0.2: continue
            if any(a < lx < b for lx in LANE_X):   # split a stone that would sit on a lane line
                for lx in LANE_X:
                    if a < lx < b: b2 = lx - 0.07; a2 = lx + 0.07
                for a_, b_ in ((a, b2), (a2, b)):
                    if b_ - a_ > 0.15: P.add(top, tile(((a_ + b_) / 2, -0.06, z), b_ - a_ - 0.06, 8 / rows - 0.06, 0.06 + g.uniform(0, 0.02)))
                continue
            P.add(top, tile(((a + b) / 2, -0.06, z), b - a - 0.06, 8 / rows - 0.06, 0.06 + g.uniform(0, 0.02)))
    for lx in LANE_X:
        P.add(glow, sbox((lx, -0.01, 0), (0.05, 0.03, 4.0), e=0.5, nu=P.n(8), nv=P.n(4)))
    if variant:   # the other slab: a star inlaid in the middle lane
        P.add(inlay, xf(star((0, 0, 0), 0.7, 0.02), R=Rx(-math.pi / 2), t=(0, 0.005, 0)))
    for s in (-1, 1): P.add("goldTrim", sbox((s * 3.76, -0.02, 0), (0.06, 0.05, 4.0), e=0.5, nu=P.n(8), nv=P.n(4)))


def road_edge(P, wall="stone", cap="stone", trim="goldTrim", bloom=("blossom", "flowerY"), kind="balustrade"):
    """A low balustrade along the road, 0.6 m high: a plinth, little columns, a rail; flowers now and then."""
    P.add(wall, sbox((0, -0.5, 0), (0.42, 0.7, 4.0), e=0.1, nu=P.n(8), nv=P.n(8)))
    if kind == "balustrade":
        for k in range(8):
            z = -4 + (k + 0.5) * 8 / 8; P.add(cap, lathe([(0.11, 0.55), (0.07, 0.62), (0.1, 0.72), (0.07, 0.82), (0.11, 0.9)], P.n(10), (0, -0.35, z)))
        P.add(cap, sbox((0, 0.53, 0), (0.24, 0.07, 4.0), e=0.35, nu=P.n(8), nv=P.n(4)))
        P.add(trim, sbox((0, 0.61, 0), (0.1, 0.02, 4.0), e=0.5, nu=P.n(6), nv=P.n(4)))
    else:   # a mossy stone kerb
        P.add(cap, sbox((0, 0.36, 0), (0.36, 0.24, 4.0), e=0.25, nu=P.n(8), nv=P.n(6)))
    if bloom:
        for k, z in enumerate((-2.4, 1.6)):
            P.add("leafDeep", cloud((0.05, 0.62, z), (0.26, 0.14, 0.34), puffs=P.n(4, 2), seed=k + 5, nu=P.n(10), nv=P.n(6)))
            P.add(bloom[k % len(bloom)], ellipsoid((0.05, 0.8, z + 0.1), (0.08,) * 3, nu=P.n(8), nv=P.n(5)))


def lantern_post(P, h, head="lamp", kind="lantern", pole="goldTrim"):
    P.add("stone", lathe([(0.16, 0), (0.12, 0.2), (0.08, 0.25)], P.n(10)))
    P.add(pole, cyl(0.045, h - 0.3, P.n(8), (0, 0.22, 0)))
    if kind == "lantern":
        P.add(pole, lathe([(0.05, h - 0.32), (0.16, h - 0.22), (0.13, h - 0.2)], P.n(10)))
        P.add(head, lathe([(0.1, h - 0.22), (0.12, h - 0.08), (0.08, h + 0.02)], P.n(10), cap_top=True, cap_bottom=True))
        P.add(pole, cone(0.15, 0.2, P.n(10), (0, h + 0.02, 0)))
    elif kind == "crystal":
        P.add(pole, lathe([(0.05, h - 0.35), (0.15, h - 0.28), (0.12, h - 0.24)], P.n(10)))
        P.add(head, crystal((0, h - 0.27, 0), (0, 1, 0), 0.11, 0.6))
    else:   # a flower on a stalk
        P.add("leafDeep", ellipsoid((0.1, h * 0.55, 0), (0.12, 0.03, 0.06), nu=P.n(8), nv=P.n(5)))
        for i in range(5):
            a = TAU * i / 5; P.add(head, ellipsoid((math.cos(a) * 0.12, h, math.sin(a) * 0.12), (0.1, 0.04, 0.1), R=rot_to((math.cos(a) * 0.3, 1, math.sin(a) * 0.3)), nu=P.n(8), nv=P.n(5)))
        P.add("flowerY", ellipsoid((0, h + 0.02, 0), (0.07,) * 3, nu=P.n(8), nv=P.n(6)))


def build_play():
    out = []
    P = Piece(); road_slab(P, "roadCity"); out.append(("road_slab", P))
    P = Piece(); road_slab(P, "roadCity", 1); out.append(("road_slab_b", P))
    P = Piece(); road_edge(P); out.append(("road_edge", P))
    P = Piece(); lantern_post(P, 1.5, "crystalA", "crystal"); out.append(("beacon", P))
    P = Piece(); lantern_post(P, 1.1, "lamp", "lantern"); out.append(("bollard", P))
    P = Piece(); lantern_post(P, 1.3, "blossom", "flower", pole="leafDeep"); out.append(("gearpost", P))
    # creep: the Shadows' thorns climbing the parapet of a lost bank
    P = Piece(); thorns(P, (0, 0.3, -1.2), 0.5, 0.9, n=5, seed=3); thorns(P, (0, 0.3, 1.3), 0.5, 0.8, n=4, seed=4)
    P.add("thorn", tube([(0, 0.5, -2.3), (0.15, 0.65, -0.8), (-0.1, 0.55, 0.6), (0.1, 0.7, 2.3)], [0.08, 0.1, 0.08, 0.06], n=10)); out.append(("creep", P))
    # a section gate over the road: a flowering stone arch with a crystal on top
    P = Piece(); arch(P, 5.9, 9.2, 0.9, "stone", top="crystalP", y0=-4.8)
    for s in (-1, 1): P.add("leafDeep", cloud((s * 5.9, 3.2, 0.55), (0.5, 1.4, 0.3), puffs=4, seed=s + 9)); flowers(P, (s * 5.9, 3.0, 0.75), 0.35, 5, seed=s + 21, y=0)
    out.append(("arch", P))
    P = Piece(); arch(P, 6.6, 10.5, 1.4, "stone", rainbow=True, y0=-6.0, pillar_mat="stone")
    for s in (-1, 1): P.add("cloudWhite", cloud((s * 6.6, 0.8, 0), (1.5, 1.0, 1.2), puffs=6, seed=s + 30))
    P.add("orb", xf(star((0, 0, 0), 1.0, 0.18), t=(0, 10.5 + 1.2, 0))); out.append(("finish_gate", P))
    # a closed wall: thorns the rainbow has to burn away
    P = Piece(); P.add("thorn", sbox((0, 1.5, 0.15), (1.15, 1.5, 0.28), e=0.35, nu=12, nv=10))
    for k, x in enumerate((-0.8, 0, 0.8)): thorns(P, (x, 0.1, 0.2), 0.55, 3.0, n=4, seed=k + 40)
    for k in range(6): P.add("bioGlow", ellipsoid(((k % 3 - 1) * 0.7, 0.7 + (k // 3) * 1.3, 0.45), (0.12, 0.12, 0.05)))
    out.append(("hive_wall", P))
    # slide under: two thorny stumps and, between them, a bramble that snaps (jaw), with waving tendrils
    P = Piece()
    for s in (-1, 1):
        P.add("bark", lathe([(0.32, 0), (0.26, 0.6), (0.22, 2.2), (0.18, 2.75)], 14, (s * 1.0, 0, 0.05), cap_top=True)); thorns(P, (s * 1.0, 2.2, 0.05), 0.25, 0.6, n=3, seed=s + 50)
    J = P.sub("jaw", (0, 2.3, -0.3))
    J.add("thorn", tube([(-0.95, 2.35, 0.1), (-0.4, 2.15, 0.15), (0.4, 2.15, 0.15), (0.95, 2.35, 0.1)], [0.3, 0.34, 0.34, 0.3], n=14))
    for k, x in enumerate(np.linspace(-0.75, 0.75, 7)): J.add("thorn", tube([(x, 1.95, 0.18), (x, 1.6, 0.2), (x + 0.02, 1.18, 0.22)], [0.1, 0.06, 0.01], n=8))
    for s in (-1, 1): J.add("bioGlow", ellipsoid((s * 0.28, 2.32, 0.46), (0.1, 0.11, 0.05)))
    for nm, s in (("tendL", -1), ("tendR", 1)):
        T = P.sub(nm, (s * 0.93, 1.9, 0.2)); T.add("leafDeep", tube([(s * 0.93, 1.9, 0.2), (s * 0.98, 1.6, 0.32), (s * 0.94, 1.25, 0.4)], [0.06, 0.05, 0.02], n=8))
        T.add("bioGlow", ellipsoid((s * 0.94, 1.22, 0.41), (0.05,) * 3))
    out.append(("maw", P))
    P = Piece(); P.add("orb", star((0, 0, 0), 0.34, 0.09)); out.append(("orb", P))
    # go round: a rock crowned with big crystals
    P = Piece(); rocks(P, (0, 0, 0.05), 0.75, n=3, seed=61, mat="cliff", flat=0.6)
    for k, (x, z, h, m) in enumerate(((0, 0.05, 3.0, "crystalL"), (-0.55, 0.15, 2.0, "crystalP"), (0.55, -0.05, 2.3, "crystalA"), (0.1, -0.4, 1.6, "crystalY"))):
        P.add(m, crystal((x, 0.2, z), (x * 0.25, 1, z * 0.2), 0.42 if not k else 0.3, h, twist=k))
    out.append(("pillar", P))
    return out


# ================================================================ chapter 1: the Academy
def foal(P, lost=False):
    """A student of the Academy, sitting up, front hooves free to wave (armL / armR)."""
    coat = "cloudWhite"; mane = ["roofPink", "roofLilac", "roofTeal"]
    P.add(coat, ellipsoid((0, 0.34, 0), (0.24, 0.3, 0.22), nu=16, nv=12))
    P.add(coat, ellipsoid((0, 0.78, 0.04), (0.2, 0.19, 0.19), nu=16, nv=12)); P.add(coat, ellipsoid((0, 0.72, 0.2), (0.11, 0.09, 0.1), nu=12, nv=8))
    for s in (-1, 1):
        P.add("ink", ellipsoid((s * 0.09, 0.82, 0.19), (0.035, 0.05, 0.02), nu=8, nv=6)); P.add(coat, cone(0.05, 0.12, 8, (s * 0.12, 0.93, 0)))
        P.add(coat, ellipsoid((s * 0.13, 0.06, 0.16), (0.08, 0.06, 0.12), nu=10, nv=6))
    P.add("goldTrim", crystal((0, 0.93, 0.1), (0, 1, 0.35), 0.035, 0.2))
    for k, m in enumerate(mane): P.add(m, ellipsoid((0, 0.92 - k * 0.12, -0.15 - k * 0.03), (0.07, 0.1, 0.08), nu=10, nv=6))
    for nm, s in (("armL", 1), ("armR", -1)):
        A = P.sub(nm, (s * 0.19, 0.44, 0)); A.add(coat, tube([(s * 0.19, 0.5, 0.02), (s * 0.26, 0.32, 0.08), (s * 0.27, 0.16, 0.1)], [0.06, 0.055, 0.05], n=8))
        A.add("goldTrim", ellipsoid((s * 0.27, 0.13, 0.1), (0.055, 0.04, 0.055), nu=8, nv=6))


def pinwheel(P):
    """The rainbow pinwheel that turns on the crystal towers (the old turbine rotor)."""
    cols = ["roofPink", "flowerY", "roofTeal", "roofBlue", "roofLilac", "crystalP"]
    for i in range(6):
        a = TAU * i / 6; R = Rz(a)
        blade = np.array([(0.08, 0.06, 0), (0.95, 0.15, 0.05), (0.78, 0.55, 0.02), (0.18, 0.2, 0)])
        tri = np.array([[0, 1, 2], [0, 2, 3]]); Pp = blade @ R.T
        n = np.cross(Pp[1] - Pp[0], Pp[2] - Pp[0]); n /= np.linalg.norm(n)
        Pb = np.vstack([Pp, Pp + (0, 0, -0.04)]); Nb = np.vstack([np.tile(n, (4, 1)), np.tile(-n, (4, 1))])
        P.add(cols[i], (Pb, Nb, np.vstack([tri, tri[:, [0, 2, 1]] + 4])))
    P.add("goldTrim", ellipsoid((0, 0, 0.06), (0.16, 0.16, 0.12), nu=12, nv=8))


def hub(P, M):
    """A little gold mount where a pinwheel turns, facing along the socket's Z."""
    t = M[:3, 3]; d = M[:3, 2]; d = d / np.linalg.norm(d)
    P.add("goldTrim", xf(cyl(0.18, 0.5, P.n(10)), R=rot_to(d), t=t - d * 0.45))


def with_sockets(P, old, name, ledge=True):
    for nm, M in sockets_of(old, name):
        P.socket(nm, M)
        if nm.startswith("rotor_"): hub(P, M)
        elif ledge and nm.startswith("bot_"):
            t = M[:3, 3]; P.add("stone", sbox(t - (0, 0.08, 0), (0.42, 0.08, 0.36), e=0.3, nu=P.n(8), nv=P.n(5)))
            P.add("goldTrim", sbox(t + (0, 0.35, 0.34), (0.42, 0.03, 0.03), e=0.5, nu=P.n(6), nv=P.n(4)))


def academy_house(P, seed=0):
    terrace(P, (0, 0, 0), 7.6, 8.2, -9.0)
    cottage(P, (-0.4, 0, -0.6), 5.6, 4.6, 8.0, roof=ROOFS[seed % 4], door_z=1)
    tower(P, (2.6, 0, 1.6), 1.15, 0, 6.6, roof=ROOFS[(seed + 1) % 4], cone_h=2.0, flag=ROOFS[(seed + 2) % 4])
    P.add("stone", sbox((0, 0.4, 2.7), (3.6, 0.12, 0.9), e=0.3, nu=P.n(10), nv=P.n(5)))   # the balcony the students stand on
    flowers(P, (-2.6, 0.5, 2.9), 0.5, 5, seed=seed + 3)


def crystal_tower(P, seed=0):
    terrace(P, (0, 0, 0), 6.8, 6.8, -4.0)
    tower(P, (0, 0, 0), 2.5, 0, 12.6, roof="roofLilac", cone_h=4.2, crystal_top="crystalP", flag="roofPink")
    for k, a in enumerate((0.6, 2.2, 3.9)): P.add(CRYSTALS[k], crystal((math.cos(a) * 2.7, 0, math.sin(a) * 2.7), (math.cos(a) * 0.3, 1, math.sin(a) * 0.3), 0.32, 1.6 + k * 0.3))
    P.add("crystalA", sbox((0, 6.5, 2.48), (0.5, 0.8, 0.08), e=0.4, nu=P.n(8), nv=P.n(6)))


def observatory(P):
    terrace(P, (0, 0, 0), 7.4, 7.4, -4.0)
    P.add("stone", lathe([(3.1, 0), (3.0, 0.4), (2.9, 2.6), (3.05, 2.9)], P.n(28), cap_top=True))
    windows(P, (0, 0, 0), 2.9, 0.8, 2.4, n=8, rows=1)
    P.add("glass", lathe([(2.85, 2.9), (2.7, 3.9), (2.1, 4.9), (1.2, 5.6), (0.0001, 5.9)], P.n(28)))
    for i in range(6):
        a = TAU * i / 6; P.add("goldTrim", tube([(math.cos(a) * 2.86 * k, 2.9 + 3.0 * math.sin(math.acos(min(1, k))) , math.sin(a) * 2.86 * k) for k in np.linspace(1, 0.05, P.n(8))], [0.06] * P.n(8), n=P.n(6), caps=False))
    P.add("goldTrim", xf(cyl(0.32, 2.4, P.n(12), r2=0.22), R=Rx(-0.8), t=(0.6, 4.3, 0.4)))


def spire(P):
    terrace(P, (0, 0, 0), 3.6, 3.4, -4.0)
    tower(P, (0, 0, 0), 1.35, 0, 8.5, roof="roofBlue", cone_h=5.6, crystal_top="crystalA", flag="roofPink")


def magic_tree(P, seed=3):
    terrace(P, (1.2, 0, 0), 5.2, 3.4, -4.0)
    tree(P, (0.8, 0, 0), 8.4, 4.4, seed=seed, lean=(1.6, 0), fruit="lamp")


def broken_tower(P, seed=5):
    """What the Shadows left of a tower: a broken stump, fallen stones, thorns."""
    terrace(P, (0.4, 0, 0.4), 11.6, 6.4, -3.2, mat="shadowStone")
    P.add("shadowStone", lathe([(2.2, 0), (2.1, 3.5), (2.0, 5.2)], P.n(20), (-2.0, 0, 0)))
    g = rng(seed)
    for k in range(7): P.add("shadowStone", sbox((g.uniform(-1, 5.5), g.uniform(0.3, 0.8), g.uniform(-2, 3)), (g.uniform(0.3, 0.6),) * 3, e=0.3, nu=P.n(8), nv=P.n(6)))
    thorns(P, (1.8, 0, 0.5), 2.6, 4.5, n=8, seed=seed)


def shadow_pods(P):
    for k, (x, z, s) in enumerate(((-0.8, -0.5, 0.75), (0.7, 0.2, 0.9), (-0.1, 0.9, 0.6))):
        P.add("thorn", cloud((x, s * 0.9, z), (s * 0.7, s * 0.9, s * 0.7), puffs=4, seed=k + 70, scale=0.4))
        P.add("bioGlow", ellipsoid((x, s * 1.0, z + s * 0.62), (s * 0.18, s * 0.28, 0.05)))
    thorns(P, (0, -0.2, 0), 1.2, 1.2, n=4, seed=71, glow=False)


def thorn_spire(P, seed=80):
    rocks(P, (0, -1.0, 0), 4.0, n=4, seed=seed, mat="shadowStone", flat=0.5)
    thorns(P, (0, -0.5, 0), 4.6, 16.0, n=9, seed=seed)


def thorn_arch(P, span=9.0, h=14.0, y0=-1.7):
    arch(P, span, h, 1.6, "thorn", y0=y0)
    for s in (-1, 1): thorns(P, (s * span, y0, 0), 2.2, 6.0, n=5, seed=s + 90)
    for k in range(9):
        a = math.pi * (k + 0.5) / 9; P.add("bioGlow", ellipsoid((span * math.cos(a), h - span + span * math.sin(a), 0.85), (0.18,) * 3))


def castle_gate(P):
    """The Academy's gate over the road: two towers and a bridge between them."""
    for s in (-1, 1):
        tower(P, (s * 9.6, 0, -0.4), 2.6, -4.4, 10.6, roof=ROOFS[s + 1], cone_h=5.0, flag="roofPink" if s > 0 else "roofTeal")
    arch(P, 7.0, 12.2, 1.4, "stone", y0=-4.4)
    P.add("stone", sbox((0, 12.4, 0), (8.0, 0.6, 1.5), e=0.2, nu=P.n(16), nv=P.n(8)))
    for i in range(12): P.add("stone", sbox((-7.5 + i * 1.36, 13.3, 1.2), (0.32, 0.35, 0.3), e=0.3, nu=P.n(8), nv=P.n(6)))
    P.add("crystalP", crystal((0, 13.0, 0), (0, 1, 0), 0.55, 2.6))


def skyline(P, seed=0):
    """Far away: the Academy on its hill, towers and roofs against the sky."""
    g = rng(seed)
    P.add("cliff", rock((0, -3.0, 0), (22, 8, 6), seed=seed, rough=0.12, nu=P.n(24), nv=P.n(12)))
    P.add("grass", rock((0, 3.2, 0), (19, 1.6, 5), seed=seed + 1, rough=0.1, nu=P.n(22), nv=P.n(10)))
    for k in range(7):
        x = -16 + k * 5.3 + g.uniform(-1, 1); h = g.uniform(8, 17)
        tower(P, (x, 0, g.uniform(-1.5, 1.5)), g.uniform(1.1, 2.2), 3.5, 3.5 + h, roof=ROOFS[k % 4], cone_h=g.uniform(3, 6), win=True)
    P.add("stone", sbox((0, 7.0, 0), (9, 3.5, 3), e=0.2, nu=P.n(16), nv=P.n(10))); gable(P, (0, 0, 0), 18, 6, 10.5, 3.5, "roofPink")


def build_city(old, lo=False):
    L = 0.42 if lo else 1.0; out = []
    def piece(lost=False): return Piece(L, lost)
    def S(P, name):
        if not lo: with_sockets(P, old, name)
        return P
    if not lo:
        P = piece(); foal(P); out.append(("citizen", P))
        P = piece(); pinwheel(P); out.append(("rotor", P))
        P = piece(); shadow_pods(P); out.append(("eggs", P))
        for nm, sd in (("skyline_a", 1), ("skyline_b", 2)): P = piece(); skyline(P, sd); out.append((nm, S(P, nm)))
    sfx = "_lo" if lo else ""
    P = piece(); castle_gate(P); out.append(("city_gate" + sfx, S(P, "city_gate")))
    P = piece(); magic_tree(P); out.append(("crane" + sfx, P))
    P = piece(); observatory(P); out.append(("dome_lab" + sfx, P))
    P = piece(True); observatory(P); thorns(P, (0, 0, 0), 3.4, 5.5, n=7, seed=99); out.append(("dome_lab_x" + sfx, P))
    P = piece(); thorn_arch(P); out.append(("hive_arch" + sfx, P))
    P = piece(); thorn_spire(P); out.append(("hive_spire" + sfx, P))
    P = piece(); academy_house(P, seed=1); out.append(("house" + sfx, S(P, "house")))
    P = piece(True); academy_house(P, seed=2); thorns(P, (0, 0, 0), 4.2, 6.0, n=8, seed=98); out.append(("house_x" + sfx, P))
    P = piece(); broken_tower(P); out.append(("ruin" + sfx, P))
    P = piece(); spire(P); out.append(("spire" + sfx, P))
    P = piece(); crystal_tower(P); out.append(("turbine_tower" + sfx, S(P, "turbine_tower")))
    P = piece(True); crystal_tower(P); thorns(P, (0, 0, 0), 3.6, 9.0, n=8, seed=97); out.append(("turbine_tower_x" + sfx, P))
    return out


# ================================================================ driver
CHAPTERS = {}


def write(fname, pieces, raw=None):
    g = GLB()
    for name, P in pieces: g.add_piece(name, P)
    for old, names in (raw or []):
        for nm in names: g.add_raw(old["nodes"], nm, old["materials"])
    size = g.write(os.path.join(MODELS, fname + ".glb")); print(f"{fname}.glb: {size / 1024:.0f} KB, {len(g.roots)} modules")


def old(fname): return read_old(os.path.join(OLD, fname + ".glb"))


def run(which):
    if "play" in which: write("play", build_play())
    if "city" in which:
        o = old("city"); write("city", build_city(o)); write("city_lo", build_city(o, lo=True))
    for ch in ("ruins", "port", "foundry", "hive"):
        if ch in which and ch in CHAPTERS: CHAPTERS[ch]()


if __name__ == "__main__":
    os.makedirs(OLD, exist_ok=True)
    import shutil
    for f in os.listdir(MODELS):   # the old files are the source of sockets and kept machinery: keep a copy once
        if f.endswith(".glb") and not os.path.exists(os.path.join(OLD, f)): shutil.copy(os.path.join(MODELS, f), os.path.join(OLD, f))
    run([a for a in sys.argv[1:]] or ["play", "city", "ruins", "port", "foundry", "hive"])
