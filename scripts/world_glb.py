"""Oli's island: the scenery of all five chapters, rebuilt as a magic world on the joints and footprints of the old one.

    python3 scripts/world_glb.py [play city ruins port foundry hive]   # default: all

Every module keeps its name, its place (origin on the ground at its base centre), roughly its old size, and the
sockets the game uses (bot_* for the students who wave, rotor_* for the rainbow pinwheels, named moving parts). So
src/render/world.ts and themes.ts lay the new world out exactly as the old one. Machinery with its own animation code
(the Forge, the Great Turbine, the Hive's organs, the Smith's presses) is copied over unchanged.
"""
import json, math, os, struct, sys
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
            P.add(mat, xf(sbox((0, 0, 0), (size[0], size[1], 0.07), e=0.35, nu=P.n(8), nv=P.n(6)), R=Ry(math.pi / 2 - a), t=np.asarray(c) + d * r * 0.965 + (0, y, 0)))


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


# ================================================================ chapter 2: the Enchanted Forest (night)
def statue_geo(scale, R=None, t=(0, 0, 0)):
    """Oli's shape in stone: the body, and the horn apart so it can glow."""
    rig = U.build(); body, horn = [], []
    for name in rig.order:
        for m, parts in rig.nodes[name]["geo"].items():
            (horn if name == "horn" else body).extend(parts)
    f = lambda parts: xf(xf(merge(parts), s=U.SCALE * scale), R=R, t=t)
    return f(body), f(horn)


def big_tree(P, c, h, r, seed=0, lean=(0, 0), leaves=("leafNight", "leaf"), fruit="glowMush", blossom=None):
    tree(P, c, h, r, seed=seed, leaves=leaves, blossom=blossom, lean=lean, fruit=fruit)
    g = rng(seed + 3)
    for k in range(P.n(3, 1)):
        a = g.uniform(0, TAU); mushroom(P, np.asarray(c) + (math.cos(a) * r * 0.3, 0, math.sin(a) * r * 0.3), g.uniform(0.5, 1.1), g.uniform(0.3, 0.55), glow="glowMush", seed=seed + k, tilt=g.uniform(-0.2, 0.2))


def stump_house(P, seed=0):
    rocks(P, (0, -6.0, 0), 5.5, n=3, seed=seed, mat="moss", flat=0.5)
    P.add("bark", lathe([(5.2, -9.3), (4.6, -1), (4.2, 0), (3.9, 3.5), (4.1, 6.8), (3.6, 7.1)], P.n(24), cap_top=True))
    P.add("moss", lathe([(3.7, 6.9), (3.0, 7.3), (1.5, 7.5), (0.0001, 7.55)], P.n(20)))
    P.add("wood", sbox((0, 1.0, 4.0), (0.6, 1.0, 0.2), e=0.3))
    for a, y in ((0.7, 3.2), (2.2, 4.6), (-0.9, 5.0)): P.add("lamp", sbox((math.sin(a) * 4.0, y, math.cos(a) * 4.0), (0.35, 0.45, 0.2), e=0.4))
    for k in range(4): mushroom(P, (math.cos(k * 1.7) * 4.6, 0, math.sin(k * 1.7) * 4.6), 0.9 + k * 0.2, 0.55, glow="glowMush", seed=seed + k)
    P.add("mushCap", cone(1.0, 1.6, P.n(14), (1.6, 7.4, 0.5)))


def stone_bridge(P, broken=False):
    """An old stone bridge in the forest, 14 m long along X, ivy on it and a thread of water on top."""
    for x in (-7, 0, 7):
        if broken and x == 7: continue
        P.add("mossStone", sbox((x, -2.6, 0), (1.1, 6.9, 1.5), e=0.12, nu=P.n(10), nv=P.n(12)))
    for x0 in (-3.5, 3.5):
        if broken and x0 > 0:
            P.add("mossStone", sbox((x0 - 1.5, 7.6, 0), (2.0, 1.2, 1.5), e=0.15)); continue
        pts = [(x0 + 3.5 * math.cos(t), 4.0 + 3.0 * math.sin(t), 0) for t in np.linspace(0, math.pi, P.n(16))]
        P.add("mossStone", tube(pts, [0.9] * len(pts), n=P.n(10), caps=False))
        P.add("mossStone", sbox((x0, 8.2, 0), (3.6, 1.3, 1.5), e=0.12, nu=P.n(12), nv=P.n(8)))
    P.add("water" if not broken else "ink", sbox((-1.75 if broken else 0, 9.6, 0), (5.2 if broken else 7.0, 0.12, 0.7), e=0.3, nu=P.n(12), nv=P.n(4)))
    g = rng(5 + broken)
    for k in range(P.n(8, 3)):
        x = g.uniform(-7, 3 if broken else 7); P.add("moss", cloud((x, g.uniform(3, 9), 1.5), (0.7, 1.1, 0.3), puffs=P.n(4, 2), seed=k, nu=P.n(10), nv=P.n(6)))
        P.add("glowMush", ellipsoid((x + 0.2, g.uniform(3, 9), 1.75), (0.12,) * 3, nu=P.n(8), nv=P.n(5)))
    if broken: thorns(P, (3.5, -0.5, 0), 2.5, 8.0, n=6, seed=31)


def fallen_statue(P):
    """The statue of the first unicorn of the forest, on a round plinth overgrown with moss."""
    P.add("mossStone", lathe([(4.2, -8.0), (3.8, -0.5), (4.1, 0.0), (4.1, 0.6), (3.5, 0.9), (3.2, 1.6), (3.6, 2.0), (0.0001, 2.05)], P.n(24), cap_top=True))
    if P.lod < 1:
        P.add("mossStone", ellipsoid((0, 6.5, 0), (1.7, 2.2, 3.2), nu=12, nv=8)); P.add("mossStone", ellipsoid((0, 10.0, -2.6), (1.1, 1.4, 1.5), nu=10, nv=6))
        P.add("crystalA", xf(cone(0.3, 2.2, 8), R=Rx(-0.5), t=(0, 11.2, -3.2)))
    else:
        body, horn = statue_geo(5.8, R=Ry(0.5), t=(0, 1.9, 0)); P.add("mossStone", body); P.add("crystalA", horn)
    rocks(P, (0, -3, 0), 7, n=3, seed=3, mat="moss", flat=0.4)
    g = rng(12)
    for k in range(P.n(6, 3)):
        a = k * TAU / 6 + 0.3; P.add("moss", cloud((math.cos(a) * 3.9, g.uniform(-0.5, 1.4), math.sin(a) * 3.9), (1.0, 0.7, 0.5), puffs=3, seed=k, nu=P.n(10), nv=P.n(6)))
    flowers(P, (0, 2.1, 0), 3.0, P.n(12, 5), seed=4, cols=("glowMush", "blossom", "crystalL"))


def statue_head(P):
    if P.lod < 1:
        P.add("mossStone", ellipsoid((0, 2.4, 0), (2.2, 2.4, 2.6), nu=12, nv=8)); P.add("crystalA", xf(cone(0.35, 2.6, 8), R=Rx(-0.5), t=(0, 4.6, -1.2)))
        rocks(P, (0, -2.5, 0), 6, n=3, seed=8, mat="moss", flat=0.4); return
    rig = U.build()
    part = lambda nm: xf(xf(merge([q for pp in rig.nodes[nm]["geo"].values() for q in pp]), t=(0, -1.55, 0.7)), s=U.SCALE * 14.0)
    head, hornp = part("head"), part("horn")
    R = Rx(-0.35)
    P.add("mossStone", xf(head, R=R, t=(0, 1.0, 0))); P.add("crystalA", xf(hornp, R=R, t=(0, 1.0, 0)))
    rocks(P, (0, -2.5, 0.5), 4, n=4, seed=8, mat="moss", flat=0.4)


def canopy(P, h=13.0):
    """Two trunks leaning over the road and their branches meeting above it, leaves and glowing fruit up high."""
    for s in (-1, 1):
        P.add("bark", tube([(s * 9.2, -9.4, 0), (s * 8.8, 0, 0.3), (s * 7.6, 6.0, 0.2), (s * 4.5, 10.5, 0), (0, h - 1.5, 0)], [1.0, 0.8, 0.6, 0.45, 0.3], n=P.n(12)))
        P.add("leafNight", cloud((s * 5.5, h - 1.0, 0), (3.6, 1.4, 2.4), puffs=P.n(7, 3), seed=s + 7, nu=P.n(14), nv=P.n(8)))
        for k in range(3): P.add("glowMush", ellipsoid((s * (2.5 + k * 2), h - 2.4 - k * 0.3, 0.6 * (k - 1)), (0.18,) * 3, nu=P.n(8), nv=P.n(6)))
    P.add("leaf", cloud((0, h, 0), (3.0, 1.0, 2.0), puffs=P.n(5, 2), seed=11, nu=P.n(14), nv=P.n(8)))


def tree_gate(P):
    """The section gate of the forest: two great trees whose branches cross over the road."""
    for s in (-1, 1): big_tree(P, (s * 8.5, -7.2, 0), 22, 7.0, seed=s + 20, lean=(-s * 1.5, 0))
    P.add("bark", tube([(-8, 8, 0), (-3, 13, 0), (3, 13, 0), (8, 8, 0)], [0.7, 0.5, 0.5, 0.7], n=P.n(12)))
    for k, x in enumerate(np.linspace(-5, 5, 6)):
        P.add("silk", tube([(x, 12.5, 0), (x + 0.2, 10.5, 0.2), (x, 8.8, 0)], [0.12, 0.09, 0.05], n=P.n(8)))
        P.add("glowMush", ellipsoid((x, 8.7, 0), (0.2,) * 3, nu=P.n(8), nv=P.n(6)))


def dead_tree(P):
    P.add("thorn", tube([(0, -4.5, 0), (0.5, 4, 0), (-0.5, 10, 0.5), (0.8, 16, 0)], [1.6, 1.0, 0.6, 0.15], n=P.n(12)))
    thorns(P, (0, 6, 0), 5, 9, n=7, seed=41); thorns(P, (0, -1, 0), 6, 5, n=5, seed=42)


def mushroom_grove(P):
    rocks(P, (0, -5, 0), 6, n=4, seed=51, mat="moss", flat=0.5)
    for k, (x, z, h, r) in enumerate(((0, -0.5, 13.5, 5.0), (-5.5, 1.5, 8, 3.0), (5.0, -1.5, 9.5, 3.2), (3.5, 2.5, 5, 2.0), (-4, -2.0, 6, 2.2))):
        mushroom(P, (x, -1.0, z), h, r, cap=("mushCap", "roofLilac", "roofTeal")[k % 3], glow="glowMush", seed=k + 60)


def forest_skyline(P, seed=0):
    g = rng(seed); P.add("moss", rock((0, -8, 0), (23, 8, 6), seed=seed, rough=0.1, nu=P.n(22), nv=P.n(10)))
    for k in range(P.n(9, 5)):
        x = g.uniform(-19, 19); z = g.uniform(-3, 3); h = g.uniform(18, 30)
        P.add("bark", cyl(0.8, h * 0.5, P.n(8), (x, -2, z)))
        P.add(("leafNight", "moss", "leaf")[k % 3], cloud((x, h * 0.55, z), (g.uniform(4, 6), g.uniform(5, 8), g.uniform(2.5, 3.5)), puffs=P.n(5, 3), seed=seed * 10 + k, nu=P.n(12), nv=P.n(8)))


def build_ruins(old, lo=False):
    L = 0.42 if lo else 1.0; out = []; sfx = "_lo" if lo else ""
    def piece(lost=False): return Piece(L, lost)
    if not lo:
        P = piece(); road_slab(P, "roadForest", 0, inlay="glowMush"); out.append(("road_slab_r", P))
        P = piece(); road_slab(P, "roadForest", 1, inlay="glowMush"); out.append(("road_slab_r2", P))
        P = piece(); road_edge(P, wall="mossStone", cap="moss", bloom=("glowMush", "blossom"), kind="kerb"); out.append(("road_edge_r", P))
        P = piece(); rocks(P, (0.3, -5, -0.5), 3.6, n=4, seed=71, mat="mossStone", flat=0.5)
        for k in range(4): mushroom(P, (k * 1.2 - 1.8, 0, (k % 2) * 1.6 - 1), 1.0 + k * 0.4, 0.6, glow="glowMush", seed=k)
        out.append(("rubble_a", P))
        P = piece(); rocks(P, (-0.5, -3.5, 1.0), 3.0, n=4, seed=72, mat="mossStone", flat=0.5); flowers(P, (-0.5, 0.4, 1.0), 2.0, 10, seed=73, cols=("glowMush", "blossom")); out.append(("rubble_b", P))
        for nm, sd in (("ruin_skyline_a", 1), ("ruin_skyline_b", 2)): P = piece(); forest_skyline(P, sd); out.append((nm, P))
        P = piece(); P.add("silk", cloud((1.2, 0.2, 0.6), (1.0, 0.5, 1.6), puffs=4, seed=81)); P.add("moss", cloud((0.6, 0.0, 0), (0.7, 0.35, 1.9), puffs=4, seed=82))
        for k in range(3): P.add("glowMush", ellipsoid((1.0 + k * 0.6, 0.55, -1 + k), (0.12,) * 3)); P.add("silk", tube([(1.0 + k * 0.6, 0.2, -1 + k), (1.2 + k * 0.6, -1.2, -1 + k), (1.1 + k * 0.6, -2.5, -1 + k)], [0.1, 0.07, 0.03], n=8))
        out.append(("silk_edge", P))
        # a pillar to go round: a stump with mushrooms
        P = piece(); P.add("bark", lathe([(0.95, 0), (0.8, 0.4), (0.72, 2.6), (0.78, 2.75)], 18, cap_top=True)); P.add("moss", lathe([(0.78, 2.7), (0.5, 2.85), (0.0001, 2.9)], 16))
        for k in range(3): mushroom(P, (math.cos(k * 2.1) * 0.85, 0.5 + k * 0.7, math.sin(k * 2.1) * 0.85), 0.3, 0.3, glow="glowMush", tilt=0.4 * (k - 1), seed=k)
        out.append(("web_pillar", P))
        P = piece(); P.add("thorn", sbox((0, 1.5, 0.2), (1.1, 1.5, 0.26), e=0.35, nu=12, nv=10))
        for k, x in enumerate((-0.8, 0, 0.8)): thorns(P, (x, 0.1, 0.25), 0.55, 3.0, n=4, seed=k + 140)
        for k in range(4): P.add("silk", tube([(-0.9 + k * 0.6, 3.0, 0.5), (-0.8 + k * 0.6, 2.0, 0.55), (-0.9 + k * 0.6, 1.1, 0.5)], [0.08, 0.06, 0.03], n=8))
        for k in range(5): P.add("bioGlow", ellipsoid(((k % 3 - 1) * 0.7, 0.8 + (k // 3) * 1.2, 0.5), (0.12, 0.12, 0.05)))
        out.append(("web_wall", P))
    P = piece(); stone_bridge(P); out.append(("aqueduct" + sfx, P))
    P = piece(True); stone_bridge(P, broken=True); out.append(("aqueduct_x" + sfx, P))
    P = piece(); stump_house(P); out.append(("dome_husk" + sfx, P))
    P = piece(); fallen_statue(P); out.append(("giant" + sfx, P))
    P = piece(); statue_head(P); out.append(("giant_hand" + sfx, P))
    P = piece(); big_tree(P, (0, -9.6, 0), 24, 6.5, seed=5, lean=(-3.0, 0)); out.append(("leaning_tower" + sfx, P))
    P = piece(); tree_gate(P); out.append(("silk_arch" + sfx, P))
    P = piece(); canopy(P); out.append(("silk_canopy" + sfx, P))
    P = piece(); P.add("bark", tube([(-9.5, 14, 0), (0, 12.5, 0), (9.5, 14, 0)], [0.5, 0.35, 0.5], n=P.n(10)))
    for k, x in enumerate(np.linspace(-8, 8, 9)):
        y1 = 12.6 + abs(x) * 0.15; P.add("silk", tube([(x, y1, 0), (x + 0.3, y1 - 4, 0.3), (x, y1 - 9 + abs(x) * 0.3, 0)], [0.16, 0.12, 0.05], n=P.n(8)))
        P.add("glowMush", ellipsoid((x, y1 - 9 + abs(x) * 0.3, 0), (0.18,) * 3, nu=P.n(8), nv=P.n(6)))
    out.append(("silk_span" + sfx, P))
    P = piece(); dead_tree(P); out.append(("silk_spire" + sfx, P))
    P = piece(); mushroom_grove(P); out.append(("turbine_husk" + sfx, P))
    return out


def chapter_ruins():
    o = old("ruins"); write("ruins", build_ruins(o)); write("ruins_lo", build_ruins(o, lo=True))


# ================================================================ chapter 3: the Floating Isles (sky harbour)
def float_island(P, c, r, depth=18.0, seed=0, top="grass", falls=0, puffs=True):
    """An island in the sky: grass on top at c.y, a rock that tapers under it, a few pebbles floating by, waterfalls."""
    c = np.asarray(c, float); g = rng(seed)
    P.add(top, ellipsoid(c + (0, -0.25, 0), (r * 1.03, 0.5, r * 1.03), nu=P.n(22), nv=P.n(8)))
    P.add("cliff", rock(c + (0, -depth * 0.2, 0), (r, depth * 0.22, r), seed=seed, rough=0.14, nu=P.n(20), nv=P.n(12)))
    P.add("cliff", rock(c + (0, -depth * 0.55, 0), (r * 0.55, depth * 0.3, r * 0.55), seed=seed + 1, rough=0.2, nu=P.n(14), nv=P.n(10)))
    P.add("stone", rock(c + (0, -depth * 0.86, 0), (r * 0.2, depth * 0.15, r * 0.2), seed=seed + 2, rough=0.2, nu=P.n(10), nv=P.n(8)))
    for k in range(P.n(3, 1)):
        a = g.uniform(0, TAU); d = r * g.uniform(1.15, 1.5); P.add("cliff", rock(c + (math.cos(a) * d, -depth * g.uniform(0.15, 0.5), math.sin(a) * d), (r * 0.12,) * 3, seed=seed + 10 + k, nu=P.n(10), nv=P.n(7)))
    for k in range(falls):
        a = 0.9 + k * 2.2; e = c + (math.cos(a) * r * 0.98, 0, math.sin(a) * r * 0.98); out = np.array([math.cos(a), 0, math.sin(a)])
        P.add("water", tube([e + (0, -0.1, 0), e + out * 0.5 + (0, -1.0, 0), e + out * 0.8 + (0, -depth * 0.35, 0)], [0.5, 0.42, 0.3], n=P.n(10)))
        P.add("cloudWhite", cloud(e + out * 0.8 + (0, -depth * 0.36, 0), (1.2, 0.6, 1.2), puffs=P.n(4, 2), seed=k + seed, nu=P.n(10), nv=P.n(6)))
    if puffs:
        for k in range(P.n(3, 1)):
            a = g.uniform(0, TAU); P.add("cloudWhite", cloud(c + (math.cos(a) * r * 0.8, -depth * 0.32, math.sin(a) * r * 0.8), (r * 0.45, r * 0.18, r * 0.35), puffs=P.n(5, 2), seed=seed + 20 + k, nu=P.n(12), nv=P.n(7)))


def balloon(P, c, r, cols=("roofPink", "flowerY", "roofTeal", "roofLilac", "roofBlue"), basket=True, rope_to=None):
    """A hot-air balloon in rings of colour, a wicker basket under it on four ropes."""
    c = np.asarray(c, float)
    prof = [(0.0001, -1.15), (0.28, -1.0), (0.62, -0.72), (0.9, -0.3), (1.0, 0.1), (0.95, 0.5), (0.75, 0.85), (0.42, 1.05), (0.0001, 1.12)]
    ys = np.linspace(-1.15, 1.12, len(cols) + 1)
    for i, m in enumerate(cols):
        seg = [(np.interp(y, [q[1] for q in prof], [q[0] for q in prof]) * r, y * r) for y in np.linspace(ys[i], ys[i + 1], 4)]
        P.add(m, lathe(seg, P.n(20), c))
    P.add("goldTrim", lathe([(r * 0.3, -1.02 * r), (r * 0.27, -1.08 * r)], P.n(14), c))
    if basket:
        b = c + (0, -r * 1.75, 0)
        P.add("wood", lathe([(r * 0.24, -r * 0.2), (r * 0.27, 0), (r * 0.28, r * 0.12)], P.n(12), b, cap_bottom=True))
        P.add("goldTrim", lathe([(r * 0.29, r * 0.1), (r * 0.31, r * 0.15)], P.n(12), b))
        for a in (0.4, 2.0, 3.6, 5.2):
            P.add("wood", tube([b + (math.cos(a) * r * 0.27, r * 0.12, math.sin(a) * r * 0.27), c + (math.cos(a) * r * 0.28, -r * 1.05, math.sin(a) * r * 0.28)], [0.045 * r ** 0.5] * 2, n=P.n(6), caps=False))
    if rope_to is not None:
        P.add("wood", tube([c + (0, -r * 1.8, 0), (np.asarray(rope_to) + c + (0, -r * 1.8, 0)) / 2 + (0, -0.8, 0), np.asarray(rope_to)], [0.07] * 3, n=P.n(6)))


def lighthouse(P, c, r, h, beam="crystalA", roof="roofBlue", wall="stone"):
    c = np.asarray(c, float)
    top = tower(P, c, r, 0.0, h, roof=roof, cone_h=0.1, crenel=True)
    P.add("goldTrim", cyl(r * 0.5, 1.2, P.n(12), c + (0, top, 0)))
    P.add(beam, crystal(c + (0, top + 0.2, 0), (0, 1, 0), r * 0.42, r * 1.3, sides=8))
    for k in range(4):
        a = k * TAU / 4; P.add("goldTrim", cyl(0.07, 1.5, P.n(6), c + (math.cos(a) * r * 0.55, top, math.sin(a) * r * 0.55)))
    P.add(roof, lathe([(r * 0.72, top + 1.5), (r * 0.5, top + 2.0), (0.0001, top + 2.6)], P.n(18), c, cap_bottom=True))
    return top


def sky_boat(P, c, L=12.0, sail=("roofPink", "flowerY", "roofTeal", "roofBlue", "roofLilac")):
    """A wooden sky boat: hull along X, a rail, a mast with a rainbow sail and a small balloon."""
    c = np.asarray(c, float)
    hull = xf(lathe([(0.0001, -L / 2), (0.55, -L * 0.43), (1.2, -L * 0.3), (1.5, -L * 0.1), (1.5, L * 0.12), (1.25, L * 0.32), (0.7, L * 0.44), (0.0001, L * 0.52)], P.n(18), sz=0.62), R=Rz(-math.pi / 2))
    hull[0][:, 1] = np.minimum(hull[0][:, 1], 0.55); P.add("wood", xf(hull, t=c))
    P.add("goldTrim", xf(lathe([(1.46, -L * 0.1), (1.5, L * 0.12)], P.n(18), sz=0.62), R=Rz(-math.pi / 2), t=c + (0, -0.2, 0)))
    P.add("stoneWarm", sbox(c + (0, 0.55, 0), (L * 0.36, 0.1, 0.85), e=0.3, nu=P.n(12), nv=P.n(5)))
    for x in np.linspace(-L * 0.32, L * 0.32, P.n(9, 4)):
        for sz in (-1, 1): P.add("goldTrim", cyl(0.05, 0.6, P.n(6), c + (x, 0.6, sz * 0.88)))
    for sz in (-1, 1): P.add("goldTrim", tube([c + (-L * 0.33, 1.2, sz * 0.88), c + (L * 0.33, 1.2, sz * 0.88)], [0.06] * 2, n=P.n(6)))
    P.add("wood", cyl(0.12, 7.5, P.n(8), c + (0, 0.6, 0)))
    for i, m in enumerate(sail):
        y = 2.0 + i * 1.0; P.add(m, xf(sbox((0, 0, 0), (2.0 - i * 0.22, 0.5, 0.05), e=0.3, nu=P.n(8), nv=P.n(5)), R=Ry(0.15), t=c + (0.15, y, 0)))
    P.add("goldTrim", star(c + (0, 8.4, 0), 0.5, depth=0.15))
    P.add("lamp", ellipsoid(c + (L * 0.45, 0.2, 0), (0.25, 0.25, 0.25), nu=P.n(8), nv=P.n(6)))
    P.add("crystalP", ellipsoid(c + (-L * 0.47, 0.35, 0), (0.35, 0.25, 0.3), nu=P.n(8), nv=P.n(6)))


def chest(P, c, w=1.0, h=0.8, d=0.7, R=None, lid="roofPink"):
    c = np.asarray(c, float); R = np.eye(3) if R is None else R
    P.add("wood", xf(sbox((0, h * 0.35, 0), (w / 2, h * 0.35, d / 2), e=0.15, nu=P.n(8), nv=P.n(6)), R=R, t=c))
    P.add(lid, xf(sbox((0, h * 0.78, 0), (w / 2 + 0.03, h * 0.12, d / 2 + 0.03), e=0.5, nu=P.n(8), nv=P.n(6)), R=R, t=c))
    for x in (-w * 0.32, w * 0.32): P.add("goldTrim", xf(sbox((x, h * 0.5, 0), (0.06, h * 0.45, d / 2 + 0.02), e=0.4, nu=P.n(6), nv=P.n(5)), R=R, t=c))
    P.add("goldTrim", xf(star((0, h * 0.5, d / 2 + 0.04), 0.14, depth=0.05), R=R, t=c))


def wind_flower(P):
    """The lift: a flower-shaped pad; its petals spin in the child fan_blades."""
    for k in range(8):
        a = k * TAU / 8; P.add(("roofPink", "roofLilac")[k % 2], xf(ellipsoid((0.78, 0.08, 0), (0.3, 0.07, 0.2), nu=P.n(10), nv=P.n(6)), R=Ry(a)))
    P.add("goldTrim", lathe([(0.98, 0.0), (1.0, 0.1), (0.9, 0.16), (0.82, 0.14)], P.n(24)))
    B = P.sub("fan_blades", (0, 0.225, 0))
    for k in range(6):
        a = k * TAU / 6; B.add(("crystalA", "roofTeal")[k % 2], xf(ellipsoid((0.38, 0.225, 0), (0.34, 0.03, 0.12), nu=P.n(10), nv=P.n(5)), R=Ry(a) @ Rx(0.35)))
    B.add("flowerY", ellipsoid((0, 0.26, 0), (0.18, 0.08, 0.18), nu=P.n(10), nv=P.n(6)))


def build_port(old, lo=False):
    L = 0.42 if lo else 1.0; out = []; sfx = "_lo" if lo else ""
    def piece(lost=False): return Piece(L, lost)
    def S(P, name):
        if not lo: with_sockets(P, old, name)
        return P
    if not lo:
        P = piece(); road_slab(P, "roadCloud", 0, inlay="crystalA"); out.append(("road_slab_p", P))
        P = piece(); road_slab(P, "roadCloud", 1, inlay="crystalA"); out.append(("road_slab_p2", P))
        P = piece(); road_edge(P, wall="cloudWhite", cap="stone", bloom=("crystalA", "blossom")); out.append(("road_edge_p", P))
        P = piece(); P.add("ink", cloud((0.5, -0.4, 0), (0.7, 0.9, 1.9), puffs=5, seed=3)); thorns(P, (0.4, -0.2, 0), 1.2, 1.5, n=5, seed=51); out.append(("port_creep", P))
        P = piece(); chest(P, (0, 0, 0), 2.0, 1.25, 1.5); chest(P, (0.05, 1.2, 0), 1.6, 0.95, 1.2, R=Ry(0.25), lid="roofTeal"); P.add("crystalY", star((0, 2.25, 0), 0.32, depth=0.12)); out.append(("crate_stack", P))
        P = piece(); P.add("wood", lathe([(0.75, 0.0), (0.95, 0.5), (1.05, 1.6), (1.08, 1.9)], 20, cap_bottom=True)); P.add("goldTrim", lathe([(1.06, 1.85), (1.12, 1.95), (1.06, 2.02)], 20))
        for k in range(6): P.add(("roofPink", "roofTeal", "flowerY", "roofLilac", "roofBlue", "crystalP")[k], ellipsoid((math.cos(k) * 0.5, 2.0 + 0.15 * (k % 2), math.sin(k) * 0.5), (0.38, 0.3, 0.38)))
        for a in (0.5, 2.6, 4.7): P.add("wood", tube([(math.cos(a) * 1.05, 1.95, math.sin(a) * 1.05), (0, 3.4, 0)], [0.05, 0.05], n=6))
        P.add("goldTrim", ellipsoid((0, 3.4, 0), (0.14, 0.14, 0.14))); out.append(("cargo", P))
        P = piece(); wind_flower(P); out.append(("fan", P))
        P = Piece(0.55); P.add("cloudWhite", cloud((0, -4, 0), (21, 4, 4.5), puffs=6, seed=4, nu=16, nv=9))
        for k, (x, z, r) in enumerate(((-11, -1, 4.5), (4, 1.5, 4.0), (15, -1.5, 3.5))): float_island(P, (x, 3 + k * 2, z), r, depth=10, seed=k + 30, falls=1 if k == 0 else 0, puffs=False)
        tower(P, (-11, 0, -1), 1.8, 3, 14, roof="roofPink", crystal_top="crystalP"); tower(P, (4.5, 0, 1.5), 1.2, 5, 13, roof="roofLilac"); tower(P, (15, 0, -1.5), 1.0, 7, 12, roof="roofTeal")
        out.append(("port_skyline", S(P, "port_skyline")))
        P = Piece(0.4)
        for k, (c, r, d) in enumerate((((8, 33, -1), 8, 14), ((-6, 24, 6), 4, 8), ((20, 44, -8), 5, 9), ((18, 22, 8), 3, 6))): float_island(P, c, r, depth=d, seed=40 + k, falls=1 if k < 2 else 0)
        tower(P, (8, 0, -1), 2.2, 33, 42, roof="roofPink", crystal_top="crystalP"); tower(P, (11, 0, -4), 1.3, 33, 39, roof="roofTeal")
        tree(P, (-6, 24, 6), 5, 2.4, seed=9); tree(P, (20, 44, -8), 4, 2.0, seed=10)
        out.append(("isles", P))
    # buildings on slender islands: the old ones stood on columns about 4 m wide, so these do too
    def lighthouse_isle(P, lost=False):
        float_island(P, (0, 0, 0.3), 4.4, seed=1, falls=0 if lost else 1); lighthouse(P, (3.2, 0, 1.4), 1.25, 10.0); cottage(P, (-1.6, 0, -0.9), 2.8, 2.4, 3.6, roof="roofBlue")
        if lost: thorns(P, (0, 0, 0), 3.5, 8, n=7, seed=61)
        else: flowers(P, (-1, 0, 2.4), 1.6, P.n(8, 4), seed=3)
    P = piece(); lighthouse_isle(P); out.append(("dock_tower" + sfx, S(P, "dock_tower")))
    P = piece(True); lighthouse_isle(P, True); out.append(("dock_tower_x" + sfx, P))
    def house_isle(P, lost=False):
        float_island(P, (0, 0, 0.6), 4.7, seed=3, falls=0 if lost else 1); cottage(P, (0, 0, -0.8), 4.4, 3.4, 5.6, roof="roofPink"); tower(P, (-2.4, 0, -1.6), 0.9, 0, 6.8, roof="roofLilac")
        if lost: thorns(P, (0, 0, 0), 3.5, 6, n=7, seed=62)
        else: flowers(P, (0, 0, 3.0), 1.8, P.n(8, 4), seed=5)
    P = piece(); house_isle(P); out.append(("control_house" + sfx, S(P, "control_house")))
    P = piece(True); house_isle(P, True); out.append(("control_house_x" + sfx, P))
    def quay(P, lost=False):
        float_island(P, (0, 0, 0.6), 4.8, seed=5, falls=0 if lost else 1)
        sky_boat(P, (0, 0.9, -1.8), L=6.5, sail=("roofTeal", "flowerY", "roofPink"))
        for x in (-3.6, 3.6): P.add("goldTrim", cyl(0.06, 2.2, P.n(6), (x, 0, 2.0))); P.add("lamp", ellipsoid((x, 2.35, 2.0), (0.22, 0.28, 0.22), nu=P.n(8), nv=P.n(6)))
        P.add("stone", sbox((0, 0.12, 3.2), (3.4, 0.12, 1.2), e=0.3, nu=P.n(10), nv=P.n(4)))
        if lost: thorns(P, (0, 0, 0), 3.5, 5, n=7, seed=63)
    P = piece(); quay(P); out.append(("quay" + sfx, S(P, "quay")))
    P = piece(True); quay(P, True); out.append(("quay_x" + sfx, P))
    def boat_isle(P, lost=False):
        float_island(P, (0, 0, 0.5), 5.0, seed=7, falls=0 if lost else 1); sky_boat(P, (0, 4.0, -2.2), L=9.5)
        for x in (-3, 3): P.add("wood", tube([(x, 0, 1.0), (x, 2.0, -0.6), (x * 1.05, 3.6, -1.6)], [0.07] * 3, n=P.n(6)))
        P.add("stone", sbox((0, 0.12, 3.4), (3.2, 0.12, 1.1), e=0.3, nu=P.n(10), nv=P.n(4)))
        if lost: thorns(P, (0, 0, 0), 3.5, 7, n=8, seed=64)
        else: flowers(P, (0, 0, 1.6), 2.5, P.n(10, 4), seed=8)
    P = piece(); boat_isle(P); out.append(("whale" + sfx, S(P, "whale")))
    P = piece(True); boat_isle(P, True); out.append(("whale_x" + sfx, P))
    def mooring(P, big):
        float_island(P, (0, 0, 0), 2.6, seed=9 if big else 11, puffs=False)
        P.add("wood", cyl(0.28, 5.5, P.n(10), (0, 0, -0.6))); P.add("goldTrim", ellipsoid((0, 5.6, -0.6), (0.38, 0.26, 0.38), nu=P.n(10), nv=P.n(6)))
        if big:
            balloon(P, (0, 11.0, 5.2), 2.6, rope_to=(0, 5.0, -0.6))
            for k in range(2): chest(P, (-0.9 + k * 1.6, 0, 0.9), 1.0, 0.8, 0.7, R=Ry(k * 0.5), lid=ROOFS[k])
        else: balloon(P, (0, 9.6, 4.6), 2.2, cols=("roofTeal", "cloudWhite", "roofPink", "cloudWhite"), rope_to=(0, 5.0, -0.6))
    P = piece(); mooring(P, False); out.append(("port_crane" + sfx, P))
    P = piece(); mooring(P, True); out.append(("crane_load" + sfx, P))
    P = piece(); arch(P, 6.4, 13.9, thick=1.0, mat="stone", rainbow=True, y0=-14.0)
    for sx in (-1, 1): float_island(P, (sx * 6.4, -1.0, 0), 1.5, depth=10, seed=70 + sx, puffs=False); P.add("cloudWhite", cloud((sx * 6.6, -3.5, 0), (1.6, 1.0, 1.4), puffs=P.n(5, 3), seed=72 + sx, nu=P.n(12), nv=P.n(7)))
    out.append(("port_arch" + sfx, S(P, "port_arch")))
    P = piece(); balloon(P, (0, 14.4, 0), 3.4); out.append(("airship" + sfx, P))
    P = piece(True); balloon(P, (0, 14.4, 0), 3.4); thorns(P, (0, 10.4, 0), 2.0, 3.0, n=5, seed=65); P.add("ink", cloud((0, 17.4, 0), (2.6, 1.0, 2.4), puffs=5, seed=66)); out.append(("airship_x" + sfx, P))
    return out


def chapter_port():
    o = old("port"); write("port", build_port(o)); write("port_lo", build_port(o, lo=True))


# ================================================================ chapter 4: the Crystal Cave
CAVE = ("crystalA", "crystalL", "crystalP", "crystalA", "crystalY")


def stalactites(P, x0, x1, z0, z1, y, n, seed=0, mat="caveRock", glow=0.3, L=(1.0, 3.2)):
    g = rng(seed)
    for k in range(n):
        x, z, h = g.uniform(x0, x1), g.uniform(z0, z1), g.uniform(*L)
        if g.random() < glow: P.add(CAVE[k % len(CAVE)], crystal((x, y + 0.3, z), (0, -1, 0), h * 0.13, h, sides=6))
        else: P.add(mat, xf(cone(h * 0.2, h, P.n(8)), R=Rx(math.pi), t=(x, y + 0.2, z)))


def cave_mass(P, c, r, seed=0, mat="caveRock", rough=0.22):
    P.add(mat, rock(c, r, seed=seed, rough=rough, nu=P.n(20), nv=P.n(12)))


def geode(P, lost=False):
    """The landmark of the cave: a rock split open at the front, great crystals growing out of it, a glow inside."""
    cave_mass(P, (0, -9, 0), (4.6, 9.6, 4.3), seed=1); cave_mass(P, (0, 2.5, -0.6), (4.5, 4.8, 3.9), seed=2, mat="caveRock2")
    P.add("ink", ellipsoid((0, 4.4, 3.0), (1.9, 2.3, 0.9), nu=P.n(16), nv=P.n(10)))
    crystals(P, (0, 6.0, -0.8), 3.2, 9.5, n=P.n(8, 4), seed=5, base="caveRock", spread=0.6)
    crystals(P, (0, 0.6, 3.4), 1.6, 3.6, n=P.n(5, 3), seed=4, base="caveRock2", spread=0.7)
    for k in range(P.n(3, 2)):
        a = 0.8 + k * 1.6; crystals(P, (math.cos(a) * 3.8, 1.0, math.sin(a) * 3.4 - 0.5), 1.0, 3.0 + k, n=P.n(3, 2), seed=10 + k, base="caveRock2")
    P.add("lamp" if not lost else "ink", ellipsoid((0, 4.4, 3.6), (1.1, 1.3, 0.4), nu=P.n(12), nv=P.n(8)))


def twin_spires(P):
    cave_mass(P, (0.3, -8.5, 0), (4.0, 9.5, 3.3), seed=21)
    P.add("crystalL", crystal((-0.9, -1.0, 0), (0, 1, 0), 1.3, 17.6, sides=6, tip=0.22))
    P.add("crystalA", crystal((2.75, -1.0, -0.9), (0.05, 1, 0), 0.95, 13.5, sides=6, tip=0.25))
    for k, (x, z, h, m) in enumerate(((-3.0, 1.2, 5, "crystalP"), (3.6, 1.4, 4, "crystalY"), (-2.6, -2.2, 7, "crystalA"), (1.2, 2.2, 3, "crystalL"))):
        P.add(m, crystal((x, -0.5, z), (x * 0.08, 1, z * 0.05), 0.5, h, sides=6))
    P.add("caveRock2", sbox((-0.07, 4.2, 2.2), (1.2, 0.3, 1.0), e=0.3, nu=P.n(10), nv=P.n(5)))
    P.add("goldTrim", sbox((-0.07, 4.9, 3.2), (1.1, 0.04, 0.04), e=0.5, nu=P.n(8), nv=P.n(4)))


def chalice(P):
    """A column of rock holding a crystal cup tipped toward the road; light pours out of it into a pool far below."""
    cave_mass(P, (0, -8, -1.5), (2.4, 10.5, 3.0), seed=31)
    P.add("caveRock2", tube([(0, 0, -1.5), (0, 3.0, -0.2), (0, 5.0, 1.8)], [1.6, 1.1, 0.8], n=P.n(12)))
    cup = lathe([(0.3, 0), (0.5, 0.12), (1.2, 0.7), (1.6, 1.4), (1.7, 1.6)], P.n(20), cap_bottom=True)
    P.add("crystalL", xf(cup, R=Rx(0.8), t=(0, 5.2, 2.4)))
    P.add("goldTrim", xf(lathe([(1.62, 1.56), (1.75, 1.66), (1.66, 1.74)], P.n(20)), R=Rx(0.8), t=(0, 5.2, 2.4)))
    P.add("nectar", tube([(0, 6.6, 4.6), (0, 5.6, 6.2), (0, 0, 6.6), (0, -7.0, 6.6)], [0.4, 0.38, 0.32, 0.36], n=P.n(10)))
    P.add("nectar", ellipsoid((0, -7.4, 6.2), (1.5, 0.3, 1.4), nu=P.n(14), nv=P.n(6)))
    P.add("caveRock", lathe([(1.8, -7.9), (1.9, -7.3), (1.6, -7.1)], P.n(20), (0, 0, 6.2)))
    crystals(P, (-1.6, 0.2, -2.5), 0.9, 3.5, n=P.n(4, 2), seed=32, base="caveRock2"); crystals(P, (1.6, 0, -2.8), 0.9, 4.0, n=P.n(4, 2), seed=33, base="caveRock2")


def crystal_dome(P):
    cave_mass(P, (0, -8.8, 0), (3.9, 9.2, 3.6), seed=41)
    P.add("caveRock2", lathe([(3.8, -0.6), (3.85, 0.3), (3.6, 0.6)], P.n(28), sz=0.93))
    P.add("glass", lathe([(3.45, 0.5), (3.35, 1.8), (2.8, 3.4), (1.8, 4.6), (0.0001, 5.2)], P.n(28), sz=0.93))
    for k in range(P.n(8, 4)):
        a = k * TAU / 8; pts = [(math.cos(a) * r, y, math.sin(a) * r * 0.93) for r, y in ((3.47, 0.5), (3.37, 1.8), (2.82, 3.4), (1.82, 4.6), (0.0, 5.22))]
        P.add("goldTrim", tube(pts, [0.07] * 5, n=P.n(6), caps=False))
    crystals(P, (0, 0.6, -0.6), 1.8, 3.2, n=P.n(6, 3), seed=42, base="caveRock2")
    P.add("goldTrim", star((0, 5.6, 0), 0.4, depth=0.12))
    P.add("caveRock2", sbox((-0.07, 4.2, 2.6), (1.1, 0.3, 0.8), e=0.3, nu=P.n(10), nv=P.n(5)))
    for x in (-0.8, 0.66): P.add("goldTrim", cyl(0.07, 3.5, P.n(8), (x, 0.6, 3.1)))   # posts that hold the balcony


def gem_workshop(P):
    cave_mass(P, (0, -9, 0), (4.6, 9, 2.7), seed=51)
    P.add("caveRock2", sbox((0, 0.0, 0), (4.5, 0.25, 2.5), e=0.2, nu=P.n(14), nv=P.n(5)))
    P.add("wood", sbox((-3, 0.55, 0.1), (1.1, 0.3, 0.7), e=0.2, nu=P.n(8), nv=P.n(5)))
    P.add("crystalY", crystal((-3, 0.85, 0.15), (0, 1, 0), 0.2, 0.55))
    for sx in (1.6, 3.6):
        P.add("wood", sbox((sx, 1.3, -1.9), (0.9, 1.3, 0.35), e=0.15, nu=P.n(8), nv=P.n(6)))
        for k, y in enumerate((0.55, 1.35, 2.15)):
            P.add("wood", sbox((sx, y - 0.25, -1.6), (0.9, 0.05, 0.35), e=0.3, nu=P.n(6), nv=P.n(4)))
            for j in range(3): P.add(CAVE[(k + j) % 5], crystal((sx - 0.55 + j * 0.55, y - 0.2, -1.6), (0, 1, 0), 0.12, 0.42))
    crystals(P, (-3.6, 0, -1.6), 0.9, 2.6, n=P.n(4, 2), seed=52, base="caveRock"); crystals(P, (3.6, 0, 1.6), 0.8, 2.0, n=P.n(3, 2), seed=53, base="caveRock")
    cave_mass(P, (-0.07, 2.0, 2.3), (0.9, 2.3, 0.7), seed=54, mat="caveRock2"); P.add("crystalA", crystal((0.7, 0.2, 2.5), (0.3, 1, 0.2), 0.2, 1.6))


def cave_wall(P, cap=False):
    """A stretch of cave wall beside the road, facing it (+Z), 14 m long along X; pieces meet end to end."""
    if cap:
        cave_mass(P, (0, -5, -1.5), (0.9, 13, 3.1), seed=61); crystals(P, (0, 6.5, 0.6), 0.6, 2.5, n=P.n(3, 2), seed=62, base="caveRock2"); return
    g = rng(63)
    for k, x in enumerate(np.linspace(-5.2, 5.2, 4)):
        cave_mass(P, (x + g.uniform(-0.4, 0.4), 0.0, -2.6), (3.2, 9.6 + g.uniform(-0.6, 0.6), 1.9), seed=64 + k, mat=("caveRock", "caveRock2")[k % 2], rough=0.16)
    P.add("caveRock", sbox((0, -9.6, -0.8), (7.0, 8.9, 3.6), e=0.1, nu=P.n(10), nv=P.n(8)))
    crystals(P, (-3.5, 0.0, 1.0), 1.5, 4.0, n=P.n(5, 3), seed=66, base="caveRock2")
    crystals(P, (3.5, 1.6, 1.0), 0.9, 2.8, n=P.n(4, 2), seed=67, base="caveRock2")
    P.add("caveRock2", sbox((-0.07, 4.2, 2.0), (1.2, 0.3, 0.9), e=0.3, nu=P.n(10), nv=P.n(5)))


def cave_roof(P):
    """The cave's ceiling over the road: a vault high up on two columns of rock, stalactites and hanging crystals."""
    for sx in (-1, 1): cave_mass(P, (sx * 6.8, -4.5, 0), (1.1, 14, 3.6), seed=71 + sx, mat="caveRock2", rough=0.12)
    pts = [(6.8 * math.cos(t), 7.6 + 2.6 * math.sin(t), 0) for t in np.linspace(0.02, math.pi - 0.02, P.n(16))]
    for z in (-2.7, 0.0, 2.7): P.add("caveRock", xf(tube(pts, [1.35] * len(pts), n=P.n(12), caps=False), t=(0, 0, z)))
    for sx in (-1, 1): stalactites(P, min(sx * 6.0, sx * 4.4), max(sx * 6.0, sx * 4.4), -3, 3, 8.3, P.n(5, 2), seed=73 + sx, L=(0.8, 2.2))
    for k, x in enumerate((-2.4, 0.6, 2.6)): P.add(CAVE[k], crystal((x, 9.4, (k - 1) * 2.4), (0, -1, 0), 0.25, 1.5))


def cave_mouth(P):
    """The gate into the cave: a great arch of rock, crystals on its shoulders and hanging from it."""
    arch(P, 6.6, 15.0, thick=1.8, mat="caveRock", y0=-16.0, pillar_mat="caveRock2", depth=3.0)
    for sx in (-1, 1):
        cave_mass(P, (sx * 7.4, -3, 0), (1.0, 13, 1.8), seed=81 + sx, mat="caveRock2")
        crystals(P, (sx * 6.2, 11.6, 0), 1.2, 3.6, n=P.n(4, 2), seed=83 + sx, base="caveRock")
    crystals(P, (0, 15.8, 0), 1.2, 3.0, n=P.n(4, 2), seed=85, base="caveRock")
    for k, x in enumerate(np.linspace(-4, 4, 7)):
        y = 8.4 + math.sqrt(max(0.0, 6.6 ** 2 - x * x)) - 0.9; P.add(CAVE[k % 5] if k % 2 else "caveRock", crystal((x, y, 0), (0, -1, 0), 0.28, 1.2 + (k % 3) * 0.5))


def build_foundry(old, lo=False):
    L = 0.42 if lo else 1.0; out = []; sfx = "_lo" if lo else ""
    def piece(lost=False): return Piece(L, lost)
    def S(P, name):
        if not lo: with_sockets(P, old, name)
        return P
    if not lo:
        P = piece(); road_slab(P, "roadCave", 0, inlay="crystalL"); out.append(("road_slab_f", P))
        P = piece(); road_slab(P, "roadCave", 1, inlay="crystalL"); out.append(("road_slab_f2", P))
        P = piece(); road_edge(P, wall="caveRock2", cap="caveRock", bloom=("crystalA", "crystalP"), kind="kerb"); out.append(("road_edge_f", P))
        P = piece(); P.add("caveRock2", lathe([(0.3, 0), (0.26, 0.3), (0.16, 0.9), (0.2, 1.0)], 10, cap_top=True)); P.add("crystalA", crystal((0, 0.95, 0), (0, 1, 0), 0.16, 0.55)); out.append(("brazier", P))
        P = piece(); P.add("caveRock", lathe([(0.28, 0), (0.22, 0.4), (0.18, 1.0)], 10, cap_top=True)); P.add("crystalL", crystal((0, 0.95, 0), (0, 1, 0), 0.12, 0.45)); out.append(("gauge_post", P))
        P = piece(); cave_mass(P, (0, 0.2, 0), (1.1, 0.5, 0.8), seed=91); crystals(P, (0, 0.5, 0), 0.7, 1.9, n=4, seed=92, base="caveRock2"); out.append(("ingot_stack", P))
        P = piece(); P.add("goldTrim", lathe([(0.9, 0.0), (1.0, 0.15), (0.95, 0.3)], 18, cap_bottom=True)); P.add("goldTrim", lathe([(0.95, 2.3), (1.0, 2.45), (0.6, 2.9), (0.2, 3.2)], 18, cap_top=True))
        for k in range(6): a = k * TAU / 6; P.add("goldTrim", cyl(0.06, 2.2, 6, (math.cos(a) * 0.93, 0.2, math.sin(a) * 0.93)))
        P.add("crystalP", crystal((0, 0.3, 0), (0, 1, 0), 0.5, 1.8)); P.add("crystalA", crystal((0.35, 0.3, 0.2), (0.2, 1, 0), 0.3, 1.2)); P.add("goldTrim", ellipsoid((0, 3.3, 0), (0.14,) * 3)); out.append(("hot_ladle", P))
        P = piece()
        for s in (-1, 1): cave_mass(P, (s * 1.2, 1.3, 0.1), (0.45, 1.5, 0.5), seed=93 + s, mat="caveRock2")
        J = P.sub("jaw", (0, 2.3, -0.3)); J.add("caveRock", sbox((0, 2.6, -0.1), (1.5, 0.35, 0.5), e=0.3, nu=10, nv=6))
        for k, x in enumerate(np.linspace(-1.2, 1.2, 5)): J.add(CAVE[k], crystal((x, 2.4, 0.1), (0, -1, 0), 0.16, 0.7 + (k % 2) * 0.35))
        for nm, sx in (("tendL", -1.09), ("tendR", 1.09)):
            T = P.sub(nm, (sx, 1.98, 0.43)); T.add("crystalL", crystal((sx, 1.98, 0.43), (sx * 0.3, 1, 0.3), 0.14, 0.7))
        out.append(("slag_gate", P))
        P = piece()
        for k in range(8): a = k * TAU / 8; P.add(("crystalL", "crystalA")[k % 2], xf(crystal((0.75, 0.0, 0), (0.3, 1, 0), 0.14, 0.45), R=Ry(a)))
        P.add("caveRock2", lathe([(0.98, 0.0), (1.0, 0.1), (0.9, 0.16), (0.82, 0.14)], 24))
        B = P.sub("fan_blades", (0, 0.225, 0))
        for k in range(6): a = k * TAU / 6; B.add(("crystalP", "crystalY")[k % 2], xf(ellipsoid((0.38, 0.225, 0), (0.34, 0.03, 0.12), nu=10, nv=5), R=Ry(a) @ Rx(0.35)))
        B.add("lamp", ellipsoid((0, 0.26, 0), (0.18, 0.08, 0.18), nu=10, nv=6)); out.append(("steam_fan", P))
        P = piece(); geode(P); out.append(("furnace", P))
    P = piece(); twin_spires(P); out.append(("stack" + sfx, S(P, "stack")))
    P = piece(); chalice(P); out.append(("ladle" + sfx, P))
    P = piece(); crystal_dome(P); out.append(("gas_dome" + sfx, S(P, "gas_dome")))
    P = piece(); gem_workshop(P); out.append(("mold_rack" + sfx, S(P, "mold_rack")))
    P = piece(); cave_wall(P); out.append(("forge_hall" + sfx, S(P, "forge_hall")))
    P = piece(); cave_wall(P, cap=True); out.append(("forge_cap" + sfx, P))
    P = piece(); cave_roof(P); out.append(("forge_roof" + sfx, P))
    P = piece(); cave_mouth(P); out.append(("press_gate" + sfx, P))
    if lo:
        P = piece(); geode(P); out.append(("furnace_lo", P))
        P = Piece(1.0, True); geode(P, lost=True); thorns(P, (0, 0, 2), 8, 10, n=8, seed=95); out.append(("furnace_x", P))
        P = piece(True); geode(P, lost=True); out.append(("furnace_x_lo", P))
        P = Piece(0.5); cave_mass(P, (0, -4, 0), (21, 12, 5), seed=96, rough=0.12)
        for k in range(6): crystals(P, (-17 + k * 6.8, 4 + (k % 2) * 3, (k % 3 - 1) * 1.5), 2.5, 10 + (k % 3) * 7, n=4, seed=97 + k, base="caveRock2")
        out.append(("foundry_skyline", P))
    return out


def chapter_foundry():
    o = old("foundry"); ol = old("foundry_lo")
    write("foundry", build_foundry(o)); write("foundry_lo", build_foundry(o, lo=True), raw=[(ol, ["great_forge", "press_deck"])])


# ================================================================ chapter 5: the Castle of Shadows
def spiky_roof(P, c, r, h, mat="shadowRoof"):
    c = np.asarray(c, float)
    P.add(mat, lathe([(r * 1.25, 0), (r * 1.1, h * 0.1), (r * 0.55, h * 0.45), (r * 0.18, h * 0.85), (0.0001, h)], P.n(16), c, cap_bottom=True))
    for k in range(P.n(4, 2)):
        a = k * TAU / 4 + 0.4; P.add("thorn", xf(cone(0.12, 0.9, P.n(6)), R=rot_to(np.array([math.cos(a), 0.5, math.sin(a)])), t=c + (math.cos(a) * r * 1.1, h * 0.08, math.sin(a) * r * 1.1)))
    P.add("bioGlow", ellipsoid(c + (0, h + 0.15, 0), (0.14,) * 3, nu=P.n(8), nv=P.n(6)))


def dark_tower(P, c, r, y0, y1, roof_h=None, glow_door=True, face=(0, 0, 1)):
    c = np.asarray(c, float)
    P.add("shadowStone", lathe([(r * 1.1, y0), (r * 1.04, y0 + 0.8), (r, y0 + 1.1), (r * 0.94, y1 - 0.3), (r * 1.02, y1)], P.n(18), c, cap_top=True))
    crenels(P, c, r * 1.02, y1, n=P.n(max(6, int(r * 4))), mat="shadowStone")
    windows(P, c, r, y0 + 2.0, y1 - 1.0, n=max(3, int(r * 2)), mat="nectar", size=(0.2, 0.36), phase=0.4)
    if roof_h: spiky_roof(P, c + (0, y1 + 0.5, 0), r * 0.9, roof_h)
    if glow_door:
        f = np.asarray(face, float); P.add("nectar", sbox(c + f * r * 0.98 + (0, y0 + 0.95, 0), (0.55, 0.95, 0.12), e=0.45, nu=P.n(8), nv=P.n(6)))


def thorn_vines(P, c, r, h, n=5, seed=0):
    """Thorny vines of shadow climbing a wall or a tower, with drops of stolen light on them."""
    c = np.asarray(c, float); g = rng(seed)
    for k in range(P.n(n, 2)):
        a = g.uniform(0, TAU); pts = [c + (math.cos(a + t * 1.3) * r, t * h, math.sin(a + t * 1.3) * r) for t in np.linspace(0, 1, 5)]
        P.add("thorn", tube(pts, [0.16, 0.13, 0.1, 0.07, 0.03], n=P.n(6)))
        for t in (0.3, 0.6, 0.85):
            q = c + (math.cos(a + t * 1.3) * r, t * h, math.sin(a + t * 1.3) * r); o = np.array([math.cos(a + t * 1.3), 0.3, math.sin(a + t * 1.3)])
            P.add("thorn", xf(cone(0.07, 0.45, P.n(5)), R=rot_to(o), t=q))
        P.add("bioGlow", ellipsoid(pts[3] + (0, 0.1, 0), (0.09,) * 3, nu=P.n(6), nv=P.n(5)))


def light_cage(P, c, r=0.45, glow="nectar"):
    """A cage of shadow holding a little stolen light."""
    c = np.asarray(c, float); P.add(glow, ellipsoid(c, (r * 0.62,) * 3, nu=P.n(12), nv=P.n(8)))
    for k in range(P.n(6, 4)):
        a = k * TAU / 6; P.add("ink", tube([c + (0, -r, 0), c + (math.cos(a) * r, 0, math.sin(a) * r), c + (0, r, 0)], [0.03] * 3, n=P.n(5), caps=False))
    P.add("ink", cone(r * 0.4, r * 0.6, P.n(8), c + (0, r, 0)))


def castle_wall(P, cap=False):
    """The curtain wall of the Castle of Shadows: 14 m along X, facing the road (+Z)."""
    if cap:
        dark_tower(P, (0, 0, -0.5), 1.8, -16, 9.5, roof_h=3.0, glow_door=False); P.add("nectar", sbox((0, 3.4, 1.2), (0.5, 0.8, 0.12), e=0.4, nu=P.n(8), nv=P.n(6))); return
    P.add("shadowStone", sbox((0, -3.5, -1.6), (7.0, 13.5, 1.5), e=0.08, nu=P.n(14), nv=P.n(14)))
    for x in np.linspace(-6.6, 6.6, P.n(12, 6)): P.add("shadowStone", sbox((x, 10.35, -0.5), (0.36, 0.45, 0.36), e=0.2, nu=P.n(6), nv=P.n(5)))
    P.add("shadowStone", sbox((0, 9.8, -0.6), (7.0, 0.22, 0.6), e=0.2, nu=P.n(12), nv=P.n(4)))
    # the gate of stolen light, and a buttress that holds a captured pinwheel
    P.add("nectar", sbox((-3.5, 2.2, 0.0), (1.3, 2.2, 0.16), e=0.5, nu=P.n(10), nv=P.n(8)))
    pts = [(-3.5 + 1.6 * math.cos(t), 4.3 + 1.2 * math.sin(t), 0.15) for t in np.linspace(0, math.pi, P.n(10))]; P.add("shadowStone", tube(pts, [0.32] * len(pts), n=P.n(8)))
    P.add("shadowStone", sbox((3.5, 0.9, 1.2), (0.8, 2.6, 1.5), e=0.2, nu=P.n(8), nv=P.n(8)))
    for x in (-5.6, 0.8, 5.8): P.add("nectar", sbox((x, 6.4, 0.0), (0.3, 0.6, 0.1), e=0.5, nu=P.n(6), nv=P.n(6)))
    thorn_vines(P, (-6.0, -0.5, 0.2), 0.7, 8, n=3, seed=101); thorn_vines(P, (1.5, -0.5, 0.2), 0.7, 7, n=3, seed=102)
    P.add("nectar", tube([(-7, 0.2, 0.15), (-2, 0.4, 0.3), (2, 0.15, 0.25), (7, 0.3, 0.15)], [0.12] * 4, n=P.n(6)))


def castle_keep(P, tiers=3):
    y = -16.0
    for k, (w, h) in enumerate(((3.6, 17.5), (2.8, 4.2), (2.0, 4.0))[:tiers]):
        P.add("shadowStone", sbox((0, y + h / 2, -0.2), (w, h / 2, w * 0.95), e=0.1, nu=P.n(10), nv=P.n(10)))
        top = y + h
        for x in np.linspace(-w + 0.4, w - 0.4, P.n(int(w * 1.6) + 2, 3)): P.add("shadowStone", sbox((x, top + 0.3, w * 0.95 - 0.2), (0.25, 0.3, 0.25), e=0.2, nu=P.n(5), nv=P.n(4)))
        y = top
    P.add("nectar", sbox((0, 1.2, 3.45), (0.7, 1.2, 0.12), e=0.45, nu=P.n(8), nv=P.n(6)))
    for x in (-1.2, 0, 1.2): P.add("nectar", sbox((x, 6.4, 2.75), (0.25, 0.45, 0.1), e=0.5, nu=P.n(6), nv=P.n(5)))
    spiky_roof(P, (0, y + 0.6, -0.2), 1.6, 3.4)
    thorn_vines(P, (0, -0.3, 0), 3.3, 9, n=5, seed=103)


def captured_house(P):
    P.add("shadowStone", sbox((0, -8.5, 0), (4.3, 8.0, 3.9), e=0.08, nu=P.n(10), nv=P.n(10)))
    cottage(P, (0, 0, -0.3), 5.6, 4.6, 6.4, roof="roofLilac", wall="stoneWarm")
    light_cage(P, (0.9, 7.0, 0.6), 0.6)
    thorns(P, (0, 0, 0), 4.2, 7, n=8, seed=104)


def captured_tower(P):
    P.add("shadowStone", sbox((0, -8.5, 0), (4.0, 8.0, 4.0), e=0.08, nu=P.n(10), nv=P.n(10)))
    crystal_tower(P, seed=3); thorns(P, (0, 0, 0), 3.8, 12, n=9, seed=105)
    light_cage(P, (-2.2, 4.8, 3.2), 0.7)


def light_well(P):
    P.add("shadowStone", lathe([(4.6, -18), (4.4, -1.0), (4.7, -0.6), (4.7, 0.9), (4.2, 1.1), (4.0, 0.6), (0.0001, 0.5)], P.n(28)))
    P.add("nectar", lathe([(3.95, 0.62), (0.0001, 0.62)], P.n(24)))
    P.add("nectar", lathe([(0.8, 0.6), (0.55, 3.0), (0.35, 6.0), (0.1, 8.6)], P.n(14)))
    for k in range(P.n(4, 2)):
        a = k * TAU / 4 + 0.78; P.add("thorn", tube([(math.cos(a) * 4.3, 0.9, math.sin(a) * 4.3), (math.cos(a) * 3.0, 6.5, math.sin(a) * 3.0), (0, 8.8, 0)], [0.32, 0.22, 0.1], n=P.n(8)))
    P.add("ink", ellipsoid((0, 9.0, 0), (0.5, 0.35, 0.5), nu=P.n(10), nv=P.n(6)))
    P.add("shadowStone", sbox((1.82, 1.0, 2.75), (0.8, 0.3, 0.6), e=0.3, nu=P.n(8), nv=P.n(5)))


def shadow_column(P):
    P.add("shadowStone", lathe([(3.0, -17), (2.4, -4), (2.2, 0)], P.n(18), cap_top=True))
    P.add("crystalDead", crystal((0, -0.5, -0.2), (0, 1, 0), 1.5, 15.5, sides=6, tip=0.2))
    for k, (x, z, h) in enumerate(((-1.6, 1.0, 6), (1.7, -1.2, 8), (1.2, 1.6, 4))): P.add("crystalDead", crystal((x, -0.3, z), (x * 0.15, 1, z * 0.1), 0.6, h, sides=6))
    thorn_vines(P, (0, -0.3, 0), 1.6, 12, n=4, seed=106); light_cage(P, (1.4, 0.8, 2.6), 0.5)


def shadow_tree(P):
    P.add("shadowStone", rock((0, -9, 0.5), (3.0, 9, 2.6), seed=107, rough=0.1, nu=P.n(14), nv=P.n(10)))
    P.add("thorn", tube([(0, -0.5, -1.2), (-0.6, 4, -1.0), (0.2, 8, -0.6), (-0.4, 12.4, -1.0)], [0.9, 0.6, 0.4, 0.1], n=P.n(10)))
    P.add("thorn", tube([(0.1, 7.2, -0.7), (0.0, 9.6, 2.0), (0, 9.4, 4.6), (0, 8.9, 5.8)], [0.35, 0.25, 0.15, 0.06], n=P.n(8)))
    P.add("ink", tube([(0, 8.9, 5.8), (0, 8.5, 5.8)], [0.02] * 2, n=4)); light_cage(P, (0, 8.0, 5.8), 0.5)
    thorns(P, (-0.5, 5, -1), 2.0, 6, n=5, seed=108)


def shadow_gate(P):
    for sx in (-1, 1): dark_tower(P, (sx * 9.4, 0, 0), 2.1, -17.5, 12.5, roof_h=3.5, glow_door=False)
    pts = [(8.0 * math.cos(t), 6.0 + 6.6 * math.sin(t) ** 0.8, 0) for t in np.linspace(0, math.pi, P.n(22))]
    P.add("shadowStone", tube(pts, [1.0] * len(pts), n=P.n(10), caps=False))
    P.add("nectar", crystal((0, 12.2, 1.0), (0, 1, 0.2), 0.5, 1.6)); P.add("bioGlow", ellipsoid((0, 13.4, 1.1), (0.25,) * 3, nu=P.n(8), nv=P.n(6)))
    for k, x in enumerate(np.linspace(-6, 6, 7)): P.add("thorn", crystal((x, 6.0 + 6.6 * math.sin(math.acos(max(-1, min(1, x / 8.0)))) ** 0.8 - 0.8, 0), (0, -1, 0), 0.2, 1.0 + (k % 2) * 0.6, sides=5))


def thorn_vault(P):
    for sx in (-1, 1): P.add("shadowStone", sbox((sx * 7.9, -3.5, 0), (0.9, 14, 0.9), e=0.15, nu=P.n(8), nv=P.n(12)))
    for z in (-3.2, 0.0, 3.2):
        for sx in (-1, 1):
            pts = [(sx * (8.0 - 8.0 * (1 - math.cos(t))), 4.0 + 8.0 * math.sin(t), z) for t in np.linspace(0, math.pi / 2, P.n(12))]
            P.add("thorn", tube(pts, [0.55] * len(pts), n=P.n(8), caps=False))
            for t in (0.5, 0.9, 1.25): P.add("thorn", xf(cone(0.1, 0.7, P.n(5)), R=rot_to(np.array([sx * math.sin(t), -math.cos(t), 0.2])), t=(sx * (8.0 - 8.0 * (1 - math.cos(t))), 4.0 + 8.0 * math.sin(t), z)))
    light_cage(P, (0, 9.8, 0), 0.5); P.add("ink", tube([(0, 10.3, 0), (0, 12.0, 0)], [0.03] * 2, n=4))


def build_hive(old, lo=False):
    L = 0.42 if lo else 1.0; out = []; sfx = "_lo" if lo else ""
    def piece(lost=False): return Piece(L, lost)
    def S(P, name):
        if not lo:
            with_sockets(P, old, name, ledge=True)
            for nm, M in sockets_of(old, name):
                if nm.startswith("bot_"): t = M[:3, 3]; P.add("shadowStone", sbox((t[0], (t[1] - 1.6) / 2, t[2]), (0.38, (t[1] + 1.4) / 2, 0.32), e=0.25, nu=P.n(6), nv=P.n(6)))
        return P
    if not lo:
        P = piece(); P.add("ink", lathe([(0.3, 0), (0.24, 0.2), (0.12, 0.5), (0.1, 0.55)], 10, cap_top=True)); P.add("ink", cyl(0.05, 0.4, 6, (0, 0.5, 0))); light_cage(P, (0, 0.94, 0), 0.28); out.append(("cell_lamp", P))
        P = piece(); P.add("thorn", tube([(0, 0, 0), (0.15, 0.8, 0), (0, 1.5, 0)], [0.12, 0.09, 0.03], n=8)); P.add("crystalDead", crystal((0.3, 0.6, 0), (0.6, 1, 0), 0.1, 0.5)); out.append(("taken_post", P))
        P = piece(); P.add("ink", cloud((0.5, -0.4, 0), (0.7, 0.8, 2.0), puffs=5, seed=109)); thorns(P, (0.4, -0.2, 0), 1.2, 1.4, n=5, seed=110); out.append(("hive_creep", P))
    if True:
        P = piece(); road_slab(P, "roadShadow", 0, inlay="bioGlow"); out.append(("road_slab_h" + sfx, P))
        P = piece(); road_slab(P, "roadShadow", 1, inlay="bioGlow"); out.append(("road_slab_h2" + sfx, P))
        P = piece(); road_edge(P, wall="shadowStone", cap="shadowStone", bloom=("bioGlow", "crystalDead"), kind="kerb"); out.append(("road_edge_h" + sfx, P))
    P = piece(); castle_wall(P); out.append(("comb_wall" + sfx, S(P, "comb_wall")))
    P = piece(); castle_wall(P, cap=True); out.append(("comb_cap" + sfx, P))
    P = piece(); P.add("shadowStone", sbox((0, -8.5, 0), (3.6, 8.0, 3.6), e=0.08, nu=P.n(10), nv=P.n(10))); dark_tower(P, (0.3, 0, 0.6), 2.6, 0, 11.5, roof_h=4.0)
    thorn_vines(P, (0.3, 0, 0.6), 2.8, 10, n=4, seed=111); out.append(("comb_tower" + sfx, S(P, "comb_tower")))
    P = piece(); castle_keep(P); out.append(("comb_tiers" + sfx, S(P, "comb_tiers")))
    P = piece(); captured_house(P); out.append(("hive_house" + sfx, S(P, "hive_house")))
    P = piece(True); captured_tower(P); out.append(("hive_turbine" + sfx, P))
    P = piece(); light_well(P); out.append(("light_well" + sfx, S(P, "light_well")))
    P = piece(); shadow_column(P); out.append(("resin_column" + sfx, P))
    P = piece(); shadow_gate(P); out.append(("rib_gate" + sfx, P))
    P = piece(); thorn_vault(P); out.append(("rib_roof" + sfx, P))
    P = piece(); shadow_tree(P); out.append(("sac_tree" + sfx, P))
    if lo:
        P = piece(); dark_tower(P, (-11, 0, 0), 2.6, -15, 11, roof_h=4); dark_tower(P, (11, 0, 0), 2.6, -15, 13, roof_h=4)
        P.add("shadowStone", sbox((0, 6.0, 0), (9.0, 0.6, 1.4), e=0.2, nu=8, nv=5)); P.add("nectar", tube([(-9, 5.4, 1.3), (9, 5.4, 1.3)], [0.12] * 2, n=6)); out.append(("comb_bridge_lo", P))
        P = piece(); pts = [(0, -15, -6), (0, 0, -6), (0, 12, -2), (0, 20, 4), (0, 24, 10)]; P.add("thorn", tube(pts, [2.6, 2.0, 1.4, 0.8, 0.2], n=10)); light_cage(P, (0, 18, 4), 1.4); thorns(P, (0, 0, -6), 3, 10, n=6, seed=112)
        out.append(("great_rib_lo", P))
        P = Piece(0.5); P.add("shadowStone", rock((0, -6, 0), (22, 6, 4), seed=113, rough=0.1, nu=18, nv=8))
        for k, (x, h, r) in enumerate(((-16, 16, 2.4), (-8, 21, 3.0), (1, 13, 2.2), (9, 19, 2.6), (17, 14, 2.0))): dark_tower(P, (x, 0, (k % 2) * 1.5 - 0.7), r, -2, h, roof_h=r * 2.2, glow_door=False)
        out.append(("hive_skyline", P))
    return out


def chapter_hive():
    o = old("hive"); ol = old("hive_lo")
    write("hive", build_hive(o)); write("hive_lo", build_hive(ol, lo=True), raw=[(ol, ["great_claws", "great_rotor", "great_turbine"])])


# ================================================================ driver
CHAPTERS = {"ruins": chapter_ruins, "port": chapter_port, "foundry": chapter_foundry, "hive": chapter_hive}


def old_tris(fname):
    """Triangles of each module of the old file: the new modules stay within about the same budget."""
    path = os.path.join(OLD, fname + ".glb")
    if not os.path.exists(path): return {}
    b = open(path, "rb").read(); n = struct.unpack("<I", b[12:16])[0]; g = json.loads(b[20:20 + n]); par = {}
    for i, nd in enumerate(g["nodes"]):
        for c in nd.get("children", []): par[c] = i
    out = {}
    for i, nd in enumerate(g["nodes"]):
        if "mesh" not in nd: continue
        r = i
        while r in par: r = par[r]
        nm = g["nodes"][r]["name"]; out[nm] = out.get(nm, 0) + sum(g["accessors"][p["indices"]]["count"] // 3 for p in g["meshes"][nd["mesh"]]["primitives"])
    return out


def write(fname, pieces, raw=None):
    g = GLB(); budget = old_tris(fname)
    for name, P in pieces: g.add_piece(name, P, budget=max(2500, int(budget[name] * 1.35)) if name in budget else None)
    for nm, a, b in g.simplified: print(f"  {nm}: {a} -> {b} triangles")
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
