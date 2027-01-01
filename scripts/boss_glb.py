"""The five bosses of Rainbow Island, built on the joints of the old ones so every animation still fits.

    python3 scripts/boss_glb.py [guard weaver hornet smith queen]

Each boss keeps its node names, pivots and material names (the game animates and lights them by name); only the
shapes and the colours are new. The old files stay in scripts/old_models as the source of the joints.
  guard  -> the Bridge Troll (Academy)          weaver -> the Shadow Jellyfish (Enchanted Forest)
  hornet -> the Storm Dragon (Floating Isles)   smith  -> the Crystal Golem (Crystal Cave)
  queen  -> Noxa, Queen of Shadows (Castle of Shadows)
"""
import math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import shadow_glb as S
import world_kit as W
import bake

ROOT = os.path.dirname(HERE); MODELS = os.path.join(ROOT, "public", "models"); OLD = os.path.join(HERE, "old_models")
ell, tube, cloud, merge = S.ellipsoid, S.tube, S.cloud, S.merge
rock, crystal, cone, lathe, sbox, xf, Rx, Ry, Rz = W.rock, W.crystal, W.cone, W.lathe, W.sbox, W.xf, W.Rx, W.Ry, W.Rz
TAU = 2 * math.pi


# ---------------------------------------------------------------- the old skeleton
def skeleton(name):
    """Nodes of the old boss as (name, parent, world pivot), parents first, and the old file for copied parts."""
    old = W.read_old(os.path.join(OLD, name + ".glb")); by = {n["name"]: n for n in old["nodes"]}
    kids = set(c for n in old["nodes"] for c in n["children"]); out = []

    def walk(nm, parent, at):
        n = by[nm]; t = np.asarray(n["node"].get("translation", [0, 0, 0]), float) + at; out.append((nm, parent, t))
        for c in n["children"]: walk(c, nm, t)
    for r in [n["name"] for n in old["nodes"] if n["name"] not in kids]: walk(r, None, np.zeros(3))
    rig = S.Rig(out); rig.extra = old["materials"]
    return rig, old, {n: p for n, _, p in out}


class B:
    """Adds shapes to the nodes of a rig, in the boss's rest space."""
    def __init__(self, rig, piv): self.r, self.p = rig, piv

    def __call__(self, node, mat, mesh): self.r.part(node)(mat, mesh)

    def seg(self, node, a, b, r0, r1, mat="hide", n=16, mid=None):
        a, b = np.asarray(a, float), np.asarray(b, float); pts = [a, (a + b) / 2 + (mid if mid is not None else 0), b]
        self(node, mat, tube(pts, [r0, (r0 + r1) / 2, r1], n=n))

    def copy(self, old, node):
        """Keep a part of the old boss as it was (the Weaver's thread)."""
        self.r.nodes[node]["copy"] = [n for n in old["nodes"] if n["name"] == node][0]["prims"]


def bell_lathe(profile, n, c, R=None):
    P, N, I = lathe(profile, n)
    if R is not None: P, N = P @ R.T, N @ R.T
    return P + np.asarray(c, float), N, I


def export(rig, name, mats, size):
    """Writes the boss with its palette; occlusion is sampled at a scale that fits its size."""
    keep = dict(S.MATS); S.MATS.update(mats); orig = bake.occlusion
    bake.occlusion = lambda meshes, targets, h=0.025, reach=None, rays=32: orig(meshes, targets, h=max(h, size / 180), reach=max(0.35, size * 0.08), rays=rays)
    try: n = S.export(rig, os.path.join(MODELS, name + ".glb"))
    finally: S.MATS.clear(); S.MATS.update(keep); bake.occlusion = orig
    print(f"{name}.glb: {n / 1024:.0f} KB")


def grad(top, bot, occ, rough=0.5, metal=0.0): return ("#FFFFFF", metal, rough, None, 0, {"grad": (top, bot, occ)})


def glow(col, emi, k, rough=0.3): return (col, 0.0, rough, emi, k, {})


def solid(col, rough=0.5, metal=0.0): return (col, metal, rough, None, 0, {})


def eyes(b, node, at, r, look=(0, 0, 1), pupil="ink", iris="eye", glint="soft", tilt=0.0, sx=(-1, 1)):
    """Big glowing eyes with a dark pupil and a glint, at at=(x, y, z) mirrored in x."""
    look = np.asarray(look, float) / np.linalg.norm(look)
    for s in sx:
        c = np.array((s * at[0], at[1], at[2])); R = Rz(-s * tilt)
        b(node, iris, xf(ell((0, 0, 0), (r, r * 1.2, r * 0.7), nu=18, nv=12), R=R, t=c))
        b(node, pupil, ell(c + look * r * 0.55, (r * 0.45, r * 0.62, r * 0.3), nu=14, nv=10))
        b(node, glint, ell(c + look * r * 0.72 + np.array((s * r * 0.25, r * 0.35, 0)), (r * 0.18,) * 3, nu=8, nv=6))


# ================================================================ 1. the Bridge Troll (the Guard)
TROLL = {"hide": grad("#A99CC0", "#5E5478", "#221C33", rough=0.62), "shell": grad("#8AD49A", "#3F8A62", "#18382A", rough=0.7),
         "bioGlow": glow("#FF8FDA", "#FF5FC8", 0.9), "eye": glow("#C99BFF", "#A070FF", 1.4), "soft": solid("#F6EEDC", 0.45), "ink": solid("#1A1228", 0.4)}


def troll():
    r, old, p = skeleton("guard"); b = B(r, p)
    # a mossy boulder of a body, rocks on its back and pink crystals growing out of them
    b("chest", "hide", rock((0, 3.3, -0.3), (2.5, 1.75, 2.0), seed=1, rough=0.12, nu=26, nv=16))
    b("chest", "hide", ell((0, 3.05, 1.1), (1.9, 1.2, 1.1), nu=22, nv=14))
    b("carapace", "shell", rock((0, 4.35, -1.5), (2.3, 1.25, 2.1), seed=2, rough=0.16, nu=24, nv=14))
    for k, (x, z, h) in enumerate(((-0.9, -1.2, 1.7), (0.7, -2.0, 1.3), (0.1, -0.6, 1.0), (1.4, -1.0, 0.9), (-1.5, -2.2, 1.2))):
        b("carapace", "bioGlow", crystal((x, 5.1, z), (x * 0.25, 1, z * 0.15 - 0.2), 0.22 + 0.04 * k % 0.1, h, sides=6))
    for k in range(5):
        a = k * 1.25; b("carapace", "shell", cloud((math.cos(a) * 1.6, 4.9, -1.5 + math.sin(a) * 1.3), (0.55, 0.3, 0.55), puffs=3, seed=10 + k, nu=12, nv=8))
    # the head: a broad stone face, a big round nose, small ears, moss for hair, a crystal on the brow
    b("head", "hide", rock((0, 4.75, 1.85), (1.45, 1.15, 1.25), seed=3, rough=0.08, nu=24, nv=16))
    b("head", "hide", ell((0, 4.55, 3.0), (0.5, 0.42, 0.45), nu=18, nv=12))
    b("head", "hide", sbox((0, 5.2, 2.75), (1.05, 0.2, 0.3), e=0.5, nu=14, nv=8))
    for s in (-1, 1):
        b("head", "hide", xf(cone(0.35, 0.8, 12), R=Rz(s * 1.2), t=(s * 1.35, 4.95, 1.7)))
    eyes(b, "head", (0.58, 4.92, 2.78), 0.3, look=(0, -0.2, 1), tilt=0.25)
    b("head", "shell", cloud((0, 5.75, 1.6), (1.1, 0.4, 0.9), puffs=5, seed=21, nu=14, nv=8))
    b("head", "bioGlow", crystal((0, 5.35, 2.55), (0, 1, 0.5), 0.13, 0.6))
    # the jaw: an underbite with two ivory tusks
    b("jaw", "hide", rock((0, 3.75, 2.45), (1.0, 0.45, 0.85), seed=4, rough=0.06, nu=18, nv=12))
    for s in (-1, 1): b("jaw", "soft", xf(cone(0.13, 0.55, 10), R=Rx(-0.2), t=(s * 0.5, 3.95, 3.1)))
    # shoulders: mossy boulders; the right one cracks open with light when it gets angry
    for s, node in ((1, "pauldL"), (-1, "pauldR")):
        b(node, "shell", rock((s * 2.6, 4.35, 0.3), (1.15, 0.9, 1.05), seed=5 + s, rough=0.14, nu=18, nv=12))
        b(node, "bioGlow", crystal((s * 2.9, 5.0, 0.2), (s * 0.5, 1, 0), 0.2, 0.9))
    for k, (a, c) in enumerate((((-2.6, 4.9, 1.45), (-3.3, 4.5, 1.6)), ((-3.0, 4.75, 1.5), (-3.4, 4.95, 1.2)), ((-2.5, 4.55, 1.45), (-2.9, 4.4, 1.7)))):
        b.seg("crack", a, c, 0.09, 0.05, mat="bioGlow", n=8)
    # arms: thick stone arms, a fist with three stubby fingers and a thumb
    for s, sd in ((1, "L"), (-1, "R")):
        arm, shin, claw, fing, thumb = "arm" + sd + "1", "shin" + sd + "1", "claw" + sd, "fing" + sd, "thumb" + sd
        b.seg(arm, p[arm] + (0, 0.1, 0), p[shin], 0.75, 0.6)
        b.seg(shin, p[shin], p[claw] + (0, 0.1, 0), 0.62, 0.5)
        b(shin, "shell", cloud((s * 4.8, 4.2, 0.8), (0.45, 0.35, 0.5), puffs=3, seed=30 + s, nu=12, nv=8))
        b(claw, "hide", rock(p[claw] + (0, -0.35, 0.35), (0.75, 0.6, 0.7), seed=7 + s, rough=0.06, nu=18, nv=12))
        for k, dx in enumerate((-0.32, 0.0, 0.32)):
            a = p[fing] + (s * dx, 0.0, 0.3); b.seg(fing, a, a + (s * dx * 0.3, -0.9, 0.55), 0.24, 0.2, mid=np.array((0, 0.05, 0.15)))
        b.seg(thumb, p[thumb] + (0, 0.35, 0.25), p[thumb] + (-s * 0.15, -0.55, 0.45), 0.24, 0.19)
    # four legs like pillars of stone, each on a round foot
    for leg in ("L2", "L3", "R2", "R3"):
        up, sh, toe = "leg" + leg, "shin" + leg, "toe" + leg
        b.seg(up, p[up], p[sh], 0.62, 0.52); b.seg(sh, p[sh], p[toe], 0.52, 0.46)
        b(sh, "hide", rock(p[toe] + (0, -0.35, 0.25), (0.62, 0.42, 0.72), seed=hash(leg) % 97, rough=0.06, nu=16, nv=10))
    export(r, "guard", TROLL, 11)


# ================================================================ 2. the Shadow Jellyfish (the Weaver)
JELLY = {"hide": grad("#9C74F0", "#4A2CA8", "#180C40", rough=0.3), "bioGlow": glow("#FF9BE6", "#FF5FD0", 1.1), "gold": solid("#FFE3A0", 0.3, 0.5),
         "eye": glow("#FFD6F4", "#FF8FE0", 1.2), "soft": solid("#FFFFFF", 0.3), "ink": solid("#1A1030", 0.3)}


def jellyfish():
    r, old, p = skeleton("weaver"); b = B(r, p)
    # the bell: a glassy violet dome, a ruffled rim and glowing spots
    c = np.array((0, 0, -0.3))
    prof = [(3.35, 0.85), (3.6, 1.5), (3.5, 2.3), (3.0, 3.3), (2.1, 4.1), (1.1, 4.5), (0.0001, 4.62)]   # wide enough to hide where the tentacles bend
    b("abdomen", "hide", bell_lathe(prof, 40, c))
    b("abdomen", "hide", bell_lathe([(0.0001, 1.1), (1.5, 1.0), (3.0, 0.9), (3.3, 0.82)], 40, c))
    rim = [c + (math.cos(t) * (3.35 + 0.18 * math.sin(t * 11)), 0.8 + 0.15 * math.cos(t * 11), math.sin(t) * (3.35 + 0.18 * math.sin(t * 11))) for t in np.linspace(0, TAU, 89)]
    b("abdomen", "hide", tube(rim, [0.2] * len(rim), n=10, caps=False))
    for k in range(18):
        a = k * 2.399; y = 1.4 + (k * 0.37) % 2.9; rr = float(np.interp(y, [x[1] for x in prof], [x[0] for x in prof]))
        b("abdomen", "bioGlow", ell(c + (math.cos(a) * rr, y, math.sin(a) * rr), (0.16, 0.16, 0.16), nu=10, nv=8))
    b("body", "hide", ell((0, -0.05, 0.15), (1.25, 0.75, 1.0), nu=22, nv=14))
    # the face under the front of the bell: big eyes, angry brows, a pearl tiara
    b("head", "hide", ell((0, -0.5, 1.45), (1.05, 0.9, 0.95), nu=24, nv=16))
    eyes(b, "head", (0.42, -0.35, 2.2), 0.26, look=(0, -0.15, 1), pupil="ink", iris="eye", tilt=0.2)
    for s, node in ((1, "browL"), (-1, "browR")):
        b.seg(node, (s * 0.15, -0.02, 2.36), (s * 0.78, 0.12, 2.2), 0.07, 0.05, mat="ink", n=8, mid=np.array((0, 0.06, 0.05)))
    for k in range(7):
        a = -0.9 + k * 0.3; q = np.array((math.sin(a) * 0.75, 0.45 + 0.18 * math.cos(a * 2), 1.18 + math.cos(a) * 0.55))
        b("crown", "gold", ell(q, (0.11, 0.11, 0.11), nu=10, nv=8))
    b("crown", "bioGlow", crystal((0, 0.5, 1.75), (0, 1, 0.3), 0.13, 0.55))
    # mouth frills: two short ruffled arms that open
    for s, node in ((1, "jawL"), (-1, "jawR")):
        q = p[node]; pts = [q, q + (s * 0.15, -0.45, 0.2), q + (s * 0.05, -0.9, 0.35), q + (s * 0.2, -1.1, 0.15)]
        b(node, "hide", tube(pts, [0.2, 0.16, 0.11, 0.04], n=12, twist=lambda u, t: 1 + 0.25 * math.sin(6 * t)))
    b("spit", "bioGlow", ell(p["spit"], (0.26, 0.26, 0.26), nu=12, nv=8))
    # eight tentacles: up and out from under the bell, then long and wavy to the tips
    for s, sd in ((1, "L"), (-1, "R")):
        for i in (1, 2, 3, 4):
            up, sh, toe = "leg" + sd + str(i), "shin" + sd + str(i), "toe" + sd + str(i)
            b.seg(up, p[up], p[sh], 0.34, 0.27, n=12)
            a, e = p[sh], p[toe]; pts = [a + (e - a) * t + np.array((0.25 * math.sin(t * 7 + i), 0, 0.2 * math.cos(t * 6 + i))) for t in np.linspace(0, 1, 9)]
            b(sh, "hide", tube(pts, list(np.linspace(0.27, 0.05, 9)), n=10))
            for t in (0.3, 0.55, 0.8): b(sh, "bioGlow", ell(pts[int(t * 8)] + (0, 0, 0.18), (0.07,) * 3, nu=8, nv=6))
        fing, thumb = "fing" + sd, "thumb" + sd
        q = p[fing]; b(fing, "hide", tube([q, q + (s * 0.15, -0.2, 0.5), q + (s * 0.05, -0.05, 0.95), q + (-s * 0.1, 0.2, 1.1)], [0.15, 0.12, 0.08, 0.03], n=10))
        q = p[thumb]; b(thumb, "hide", tube([q, q + (0, -0.45, 0.35), q + (s * 0.1, -0.7, 0.9)], [0.12, 0.09, 0.03], n=10))
    b.copy(old, "thread")
    export(r, "weaver", JELLY, 10)


# ================================================================ 3. the Storm Dragon (the Hornet)
DRAGON = {"hide": grad("#9DB4FF", "#4640A8", "#141238", rough=0.42), "gold": solid("#F4D98E", 0.45, 0.35), "bioGlow": glow("#8FF4FF", "#4FE6FF", 1.2),
          "wing": ("#BCCBFF", 0.0, 0.4, "#8FA6FF", 0.25, {"alpha": 0.62, "double": True}), "wingFrame": solid("#3A3690", 0.4),
          "eye": glow("#FFF2A8", "#FFD24A", 1.4), "soft": solid("#FFFFFF", 0.3), "ink": solid("#140E2E", 0.35)}


def dragon_wing(b, node, at, s, span, torn=False, lower=False):
    """A bat-like wing: three finger bones from the shoulder, the membrane scalloped between them."""
    at = np.asarray(at, float); tips = [np.array((s * span * f, h, -0.25 - 0.25 * k)) for k, (f, h) in enumerate(((1.0, 2.5 if not lower else 0.5), (0.85, 1.2 if not lower else -0.35), (0.55, 0.2 if not lower else -0.9)))]
    if torn: tips = [tips[0] * np.array((0.7, 0.85, 1))] + tips[1:]
    for t in tips: b.seg(node, at, at + t, 0.09, 0.03, mat="wingFrame", n=8, mid=np.array((0, 0.25, 0)))
    pts = [at] + [at + t for t in tips] + [at + (s * 0.3, -0.5 if not lower else -1.0, -0.6)]
    V = []; F = []
    for k in range(len(pts) - 2):   # a fan of triangles, each dipped in the middle like a real membrane
        a, c, d = pts[0], pts[k + 1], pts[k + 2]; m = (c + d) / 2 * 0.86 + a * 0.14
        if torn and k == 0: m = (c + d) / 2 * 0.55 + a * 0.45
        base = len(V); V += [a, c, m, d]; F += [(base, base + 1, base + 2), (base, base + 2, base + 3)]
    V = np.array(V); F = np.array(F); n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    N = np.zeros_like(V); np.add.at(N, F[:, 0], n); np.add.at(N, F[:, 1], n); np.add.at(N, F[:, 2], n); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    b(node, "wing", (V, N, F))


def storm_dragon():
    r, old, p = skeleton("hornet"); b = B(r, p)
    # chest and belly scales
    b("body", "hide", ell((0, 0.15, 0.1), (1.2, 1.25, 1.15), nu=26, nv=18))
    b("body", "gold", ell((0, -0.1, 0.75), (0.75, 0.95, 0.45), nu=18, nv=12))
    for k in range(5): b("body", "hide", xf(cone(0.18, 0.55, 8), R=Rx(-0.6), t=(0, 1.2 - k * 0.45, -0.9 - k * 0.12)))
    # the tail: the old abdomen, three segments curling down to a spiked tip that throws the lightning
    for node, a, c, r0, r1 in (("abd1", (0, -0.6, -0.2), (0, -1.78, -0.4), 0.85, 0.7), ("abd2", (0, -1.78, -0.4), (0, -2.44, -0.42), 0.7, 0.55), ("abd3", (0, -2.44, -0.42), (0, -3.02, -0.42), 0.55, 0.42)):
        b.seg(node, a, c, r0, r1); b(node, "hide", xf(cone(0.14, 0.45, 8), R=Rx(-1.3), t=(0, (a[1] + c[1]) / 2, -0.4 - r0)))
    b("sting", "hide", tube([(0, -3.0, -0.42), (0, -3.6, -0.38), (0, -4.1, -0.42)], [0.42, 0.3, 0.12], n=14))
    for s in (-1, 1): b("sting", "gold", xf(cone(0.13, 0.55, 8), R=Rz(s * 1.2), t=(s * 0.25, -3.75, -0.42)))
    b("sting", "bioGlow", crystal((0, -4.05, -0.42), (0, -1, 0), 0.2, 0.5))
    b("spit", "bioGlow", ell(p["spit"], (0.25, 0.25, 0.25), nu=12, nv=8))
    # head: a round dragon head, a short snout, big eyes, a crest of fins, curling horns
    b("head", "hide", ell((0, 1.25, 1.0), (0.9, 0.78, 0.85), nu=24, nv=16))
    b("head", "hide", ell((0, 1.0, 1.75), (0.58, 0.45, 0.55), nu=20, nv=14))
    for s in (-1, 1): b("head", "ink", ell((s * 0.2, 1.12, 2.25), (0.05, 0.04, 0.03), nu=8, nv=6))
    eyes(b, "head", (0.42, 1.38, 1.62), 0.2, look=(0, 0, 1), tilt=0.2)
    for s, node in ((1, "browL"), (-1, "browR")): b.seg(node, (s * 0.15, 1.66, 1.85), (s * 0.72, 1.74, 1.62), 0.08, 0.05, mat="hide", n=8)
    for k in range(4): b("crown", "bioGlow", xf(cone(0.16 - k * 0.02, 0.7 - k * 0.1, 8), R=Rx(-0.5 - k * 0.25), t=(0, 2.0 - k * 0.12, 1.3 - k * 0.35)))
    for s, node in ((1, "hornL"), (-1, "hornR")):
        q = p[node]; b(node, "gold", tube([q, q + (s * 0.5, 0.45, -0.2), q + (s * 1.0, 1.0, -0.45), q + (s * 1.2, 1.55, -0.2)], [0.18, 0.15, 0.1, 0.02], n=12))
    for s, node in ((1, "jawL"), (-1, "jawR")):   # whiskers from the snout that flick when it roars
        q = p[node] + (-s * 0.1, 0.45, 0.35); b(node, "gold", tube([q, q + (s * 0.45, -0.05, 0.1), q + (s * 0.9, -0.2, 0.0), q + (s * 1.2, -0.1, -0.2)], [0.05, 0.04, 0.025, 0.008], n=8))
    # arms with claws; the third pair is a folded leg
    for s, sd in ((1, "L"), (-1, "R")):
        for i in ("1", "2"):
            up, sh, cl = "leg" + sd + i, "shin" + sd + i, "claw" + sd + i
            b.seg(up, p[up], p[sh], 0.24, 0.2); b.seg(sh, p[sh], p[cl], 0.2, 0.17)
            for k in (-1, 0, 1): b(cl, "gold", xf(cone(0.07, 0.35, 8), R=Rx(math.pi - 0.3) @ Rz(k * 0.35), t=p[cl] + (k * 0.1, -0.05, 0.1)))
            b(cl, "hide", ell(p[cl], (0.2, 0.18, 0.2), nu=12, nv=8))
        q = p["leg" + sd + "3"]; b.seg("leg" + sd + "3", q, q + (s * 0.35, -1.5, -0.35), 0.28, 0.18)
    # the chest plate that breaks: a shield of light scales over a storm heart
    b("plateIntact", "gold", ell((0, -0.3, 0.9), (0.42, 0.42, 0.14), nu=16, nv=10))
    b("plateIntact", "ink", ell((0, -0.3, 1.02), (0.15, 0.15, 0.05), nu=10, nv=6))
    for s, node in ((1, "plateLeft"), (-1, "plateRight")):
        b(node, "gold", ell((-s * 0.22, -0.3, 0.9), (0.22, 0.4, 0.13), nu=14, nv=10))
    b("plateUnder", "bioGlow", ell((0, -0.3, 0.82), (0.3, 0.3, 0.12), nu=14, nv=10))
    b("plateUnder", "ink", ell((0, -0.3, 0.72), (0.4, 0.4, 0.1), nu=12, nv=8))
    # wings: whole, and torn for the right side when it is hurt
    for s, sd in ((1, "L"), (-1, "R")):
        dragon_wing(b, "wing" + sd + "1Intact", p["wing" + sd + "1"], s, 4.2)
        dragon_wing(b, "wing" + sd + "2Intact", p["wing" + sd + "2"], s, 3.3, lower=True)
    dragon_wing(b, "wingR1Torn", p["wingR1"], -1, 4.2, torn=True); dragon_wing(b, "wingR2Torn", p["wingR2"], -1, 3.3, torn=True, lower=True)
    export(r, "hornet", DRAGON, 9)


# ================================================================ 4. the Crystal Golem (the Smith)
GOLEM = {"hide": grad("#8E7CB4", "#4A3C6E", "#1A1330", rough=0.55), "iron": grad("#5E527E", "#34294E", "#120C22", rough=0.6), "gold": solid("#F0C66A", 0.55, 0.35),
         "fire": glow("#D58CFF", "#B36CFF", 1.5), "bioGlow": glow("#7FF0FF", "#4FE0F0", 1.0), "eye": glow("#F4D4FF", "#E09BFF", 1.5), "ink": solid("#140E24", 0.4)}


def golem():
    r, old, p = skeleton("smith"); b = B(r, p)
    # a faceted stone body with a glowing crystal heart behind a grate, crystals on the back
    b("body", "hide", rock((0, 0.6, -0.2), (2.2, 1.9, 1.75), seed=41, rough=0.1, nu=22, nv=14))
    b("body", "iron", rock((0, -1.0, 0.0), (1.55, 0.7, 1.35), seed=42, rough=0.1, nu=18, nv=10))
    b("body", "fire", ell((0, -0.45, 1.45), (0.75, 0.6, 0.28), nu=16, nv=10))
    for k, (x, z, h) in enumerate(((-1.2, -1.3, 2.6), (0.4, -1.6, 3.2), (1.3, -1.1, 2.2), (-0.3, -0.9, 1.6))):
        b("body", "fire", crystal((x, 1.9, z), (x * 0.25, 1, -0.35), 0.35, h, sides=6))
    for s, node in ((1, "smokeL"), (-1, "smokeR")): b("body", "fire", crystal(p[node] + (0, -1.4, 0.2), (s * 0.2, 1, -0.1), 0.3, 1.6, sides=6))
    for k in range(5): b("plateGrate", "iron", sbox((-0.6 + k * 0.3, -0.45, 1.62), (0.06, 0.5, 0.08), e=0.4, nu=6, nv=6))
    b("plateGrate", "gold", sbox((0, 0.08, 1.6), (0.9, 0.09, 0.12), e=0.4, nu=10, nv=4))
    for k in (0, 2, 4): b("plateGrateBroken", "iron", xf(sbox((0, 0, 0), (0.06, 0.35, 0.08), e=0.4, nu=6, nv=6), R=Rz(0.5 - k * 0.25), t=(-0.6 + k * 0.3, -0.6, 1.6)))
    b("apron", "iron", sbox((0, -1.65, 1.05), (0.95, 0.5, 0.18), e=0.3, nu=10, nv=8)); b("apron", "bioGlow", crystal((0, -1.5, 1.24), (0, 1, 0.4), 0.14, 0.45))
    b("tools", "gold", sbox((0, -1.1, 1.05), (1.5, 0.12, 0.2), e=0.5, nu=14, nv=4))
    for x in (-1.1, 1.1): b("tools", "fire", crystal((x, -1.2, 1.25), (0, 1, 0.3), 0.12, 0.4))
    # head: a blocky stone head, two big crystal horns, a heavy jaw, glowing eyes under stone brows
    b("head", "hide", rock((0, 1.75, 1.2), (0.95, 0.75, 0.85), seed=43, rough=0.06, nu=18, nv=12))
    eyes(b, "head", (0.38, 1.65, 1.92), 0.17, look=(0, 0, 1), tilt=0.15)
    for s, node in ((1, "browL"), (-1, "browR")): b(node, "hide", xf(sbox((0, 0, 0), (0.38, 0.1, 0.15), e=0.4, nu=8, nv=6), R=Rz(-s * 0.3), t=(s * 0.42, 1.9, 2.0)))
    for s, node in ((1, "hornL"), (-1, "hornR")): b(node, "fire", crystal(p[node], (s * 0.55, 1, 0.1), 0.28, 2.3, sides=6))
    b("jaw", "iron", rock((0, 0.85, 1.55), (0.8, 0.38, 0.65), seed=44, rough=0.06, nu=16, nv=10))
    # arms: stone shoulders with crystal plates, thick forearms
    for s, sd in ((1, "L"), (-1, "R")):
        arm, fore = "arm" + sd, "fore" + sd
        b.seg(arm, p[arm], p[fore], 0.62, 0.5); b(arm, "hide", rock(p[arm] + (s * 0.35, 0.25, 0), (0.75, 0.65, 0.7), seed=45 + s, rough=0.08, nu=14, nv=10))
        b("plateIntact" + sd, "fire", crystal(p[arm] + (s * 0.5, 0.55, 0.1), (s * 0.8, 1, 0), 0.42, 1.1, sides=6))
        b("plateIntact" + sd, "gold", ell(p[arm] + (s * 0.55, 0.55, 0.1), (0.5, 0.18, 0.55), nu=12, nv=8))
        b("plateCracked" + sd, "fire", crystal(p[arm] + (s * 0.6, 0.55, 0.1), (s * 1.0, 0.6, 0), 0.32, 0.6, sides=6))
        b("plateCracked" + sd, "bioGlow", ell(p[arm] + (s * 0.55, 0.5, 0.1), (0.35, 0.12, 0.38), nu=10, nv=6))
    b.seg("foreL", p["foreL"], p["tongA"], 0.5, 0.42); b("foreL", "hide", rock(p["tongA"] + (0, 0, -0.1), (0.5, 0.45, 0.5), seed=47, rough=0.06, nu=12, nv=8))
    for node, s in (("tongA", 1), ("tongB", -1)):   # a pincer of two crystal claws
        q = p[node]; b(node, "iron", tube([q, q + (s * 0.35, 0.3, 0.6), q + (s * 0.15, 0.5, 1.4)], [0.16, 0.13, 0.05], n=10))
    b.seg("foreR", p["foreR"], p["hammer"], 0.5, 0.42); b("foreR", "hide", rock(p["hammer"] + (0, -0.05, -0.15), (0.5, 0.45, 0.5), seed=48, rough=0.06, nu=12, nv=8))
    # the hammer: a gold-bound handle and a great crystal head that glows when it strikes
    h0, hf = p["hammer"], p["hammerFace"]; up = np.array((0, 1, 0))
    b("hammer", "gold", tube([h0 + (0, -0.9, -0.3), h0, h0 + (0, 1.6, 0.45)], [0.13, 0.13, 0.13], n=10))
    hc = h0 + (0, 2.25, 0.62); d = hf - hc; d /= np.linalg.norm(d)
    b("hammer", "fire", crystal(hc - d * 1.6, d, 0.6, 3.3, sides=6, tip=0.1))
    b("hammer", "iron", ell(hc, (0.55, 0.55, 0.55), nu=12, nv=8)); b("hammer", "gold", ell(hc, (0.62, 0.2, 0.62), nu=14, nv=6))
    for leg in ("legL1", "legL2", "legR1", "legR2"):
        q = p[leg]; s = 1 if "L" in leg else -1
        b(leg, "hide", tube([q, q + (s * 0.25, -0.9, 0.2), q + (s * 0.3, -1.6, 0.35)], [0.55, 0.5, 0.45], n=14))
        b(leg, "iron", rock(q + (s * 0.3, -1.75, 0.55), (0.6, 0.3, 0.75), seed=hash(leg) % 97, rough=0.05, nu=12, nv=8))
    export(r, "smith", GOLEM, 10)


# ================================================================ 5. Noxa, Queen of Shadows (the Queen)
# a little violet light of her own, so the teal mist of the castle does not wash her out to grey
NOXA = {"hide": ("#FFFFFF", 0.0, 0.35, "#5A22C8", 0.45, {"grad": ("#7A52D6", "#2C1470", "#0E0424")}), "shell": ("#FFFFFF", 0.0, 0.4, "#3A1280", 0.4, {"grad": ("#5A2F8E", "#2A1250", "#0C0418")}),
        "gold": solid("#F2CC6E", 0.6, 0.3), "face": ("#DCC8FF", 0.0, 0.45, "#8A6AE0", 0.25, {}), "bioGlow": glow("#FF7AD8", "#FF3FC0", 1.0), "heart": glow("#FF9EE8", "#FF4FD2", 2.0), "eye": glow("#FFE3FA", "#FF7AE6", 1.8), "soft": solid("#FFFFFF", 0.3), "ink": solid("#0E0620", 0.35)}


def noxa():
    r, old, p = skeleton("queen"); b = B(r, p)
    # a slender dark body in a gown of shadow that trails into smoke, a glowing heart gem on her chest
    b("body", "hide", ell((0, 1.1, 0.15), (1.35, 1.55, 0.95), nu=26, nv=18))
    b("body", "shell", lathe([(1.2, 0.2), (1.35, 0.9), (1.6, 1.9), (2.0, 2.7), (0.6, 3.0)], 24, (0, 0, 0.1), sz=0.7))
    for s in (-1, 1): b("body", "gold", tube([(s * 0.2, 2.5, 0.85), (s * 0.7, 2.1, 0.95), (s * 0.95, 1.2, 0.85)], [0.06, 0.06, 0.05], n=8))
    b("abdomen", "shell", lathe([(0.0001, -2.9), (0.8, -2.5), (1.25, -1.7), (1.35, -0.8), (1.15, 0.0)], 24, (0, 0, -0.2), sz=0.75))
    for k in range(6): b("abdomen", "shell", cloud((math.cos(k * 1.05) * 0.9, -2.5 - (k % 2) * 0.2, -0.2 + math.sin(k * 1.05) * 0.6), (0.55, 0.35, 0.5), puffs=3, seed=60 + k, nu=12, nv=8))
    b("abdomen", "bioGlow", ell((0, -1.2, 0.72), (0.18, 0.18, 0.1), nu=10, nv=6))
    b("core", "heart", crystal(p["core"] + (0, -0.35, 0), (0, 1, 0.2), 0.36, 0.9, sides=8, tip=0.45))
    b("core", "gold", lathe([(0.45, -0.05), (0.52, 0.05), (0.45, 0.12)], 16, p["core"] + (0, -0.32, -0.05)))
    for s, node in ((1, "plateL"), (-1, "plateR")):   # long armour plates down her sides, edged in gold; they break off in the fight
        R = Ry(s * 0.55) @ Rz(s * 0.12)
        b(node, "shell", xf(sbox((0, 0, 0), (0.22, 0.85, 0.07), e=0.35, nu=8, nv=10), R=R, t=(s * 1.05, 0.2, 0.92)))
        b(node, "gold", xf(sbox((0, 0, 0), (0.25, 0.05, 0.08), e=0.4, nu=6, nv=4), R=R, t=(s * 1.05, 1.02, 0.95)))
        b(node, "bioGlow", xf(crystal((0, 0, 0), (0, -1, 0), 0.08, 0.3), R=R, t=(s * 1.05, -0.62, 0.97)))
    # the head: a pale violet face, huge glowing eyes, a crown of curved horns with gold tips
    b("head", "face", ell((0, 2.2, 1.25), (0.95, 1.1, 0.9), nu=26, nv=18))
    b("head", "shell", ell((0, 2.55, 0.85), (1.25, 1.2, 1.0), nu=22, nv=16))   # her dark hood of hair
    for s in (-1, 1): b("head", "shell", tube([(s * 0.9, 2.9, 0.7), (s * 1.5, 1.8, 0.4), (s * 1.3, 0.6, 0.2)], [0.5, 0.4, 0.15], n=12))
    eyes(b, "head", (0.36, 2.3, 2.0), 0.22, look=(0, -0.1, 1), tilt=0.3)
    for s in (-1, 1): b("head", "ink", tube([(s * 0.12, 2.7, 2.08), (s * 0.45, 2.78, 2.02), (s * 0.7, 2.72, 1.85)], [0.04, 0.035, 0.02], n=8))
    b("head", "gold", lathe([(0.75, 3.05), (0.82, 3.2), (0.7, 3.35)], 20, (0, 0, 0.95)))
    for k in range(5): b("head", "bioGlow", crystal((-0.5 + k * 0.25, 3.3, 1.4 + (0.1 if k == 2 else 0)), (0, 1, 0.1), 0.08, 0.35 + (0.25 if k == 2 else 0)))
    b("jaw", "face", ell((0, 1.55, 1.55), (0.42, 0.3, 0.4), nu=16, nv=10)); b("jaw", "bioGlow", ell((0, 1.62, 1.94), (0.2, 0.05, 0.04), nu=10, nv=6))
    for s, h, t in ((1, "hornL", "tipL"), (-1, "hornR", "tipR")):
        q, e = p[h], p[t]; b(h, "shell", tube([q, q + (e - q) * 0.5 + (0, 0.35, 0), e], [0.32, 0.26, 0.2], n=12))
        b(t, "gold", tube([e, e + (s * 0.25, 1.0, 0.0), e + (s * 0.05, 2.2, 0.1)], [0.2, 0.13, 0.02], n=12))
    # shoulders of dark armour, spiked
    for s, node in ((1, "pauldL"), (-1, "pauldR")):
        b(node, "shell", ell(p[node] + (s * 0.35, 0.85, 0.1), (0.75, 0.55, 0.7), nu=16, nv=12))
        for k in range(3): b(node, "gold", xf(cone(0.1, 0.7, 8), R=Rz(-s * (0.5 + k * 0.35)), t=p[node] + (s * (0.6 + k * 0.15), 1.25 - k * 0.2, 0.1)))
    # arms in long sleeves, hands with long gold-tipped fingers
    for s, sd in ((1, "L"), (-1, "R")):
        arm, sh, cl, fi, th = "arm" + sd + "1", "shin" + sd + "1", "claw" + sd, "fing" + sd, "thumb" + sd
        b.seg(arm, p[arm], p[sh], 0.38, 0.32); b.seg(sh, p[sh], p[cl], 0.32, 0.26)
        b(sh, "shell", lathe([(0.35, 0.0), (0.7, -0.6), (0.95, -1.2)], 16, p[cl] + (0, 1.2, 0)))   # the sleeve flares at the wrist
        b(cl, "hide", ell(p[cl] + (0, -0.25, 0.15), (0.35, 0.3, 0.32), nu=14, nv=10))
        for k, dx in enumerate((-0.3, -0.1, 0.1, 0.3)):
            a = p[fi] + (s * dx, 0, 0.2); e = a + (s * dx * 0.6, -1.1, 0.7 + 0.1 * (k % 2))
            b.seg(fi, a, e, 0.08, 0.05, n=8, mid=np.array((0, 0.1, 0.15))); b(fi, "gold", xf(cone(0.05, 0.35, 8), R=W.rot_to(e - a), t=e))
        a = p[th]; e = a + (-s * 0.2, -0.9, 0.4); b.seg(th, a, e, 0.08, 0.05, n=8); b(th, "gold", xf(cone(0.05, 0.3, 8), R=W.rot_to(e - a), t=e))
    # wings: a cape of shadow that opens like bat wings, ragged at the hem
    for s, node in ((1, "wingL"), (-1, "wingR")):
        q = p[node]; tips = [q + (s * 6.8, 5.2, -0.8), q + (s * 7.2, 2.2, -1.0), q + (s * 5.8, -0.6, -1.0), q + (s * 3.5, -1.8, -0.8), q + (s * 1.2, -2.0, -0.5)]
        for t in tips[:3]: b.seg(node, q, t, 0.12, 0.04, mat="shell", n=8, mid=np.array((0, 0.5, 0)))
        V = [q]; F = []
        for k in range(len(tips) - 1):
            a, c = tips[k], tips[k + 1]; m = (a + c) / 2 * 0.82 + q * 0.18 + (0, 0, 0.3)
            base = len(V); V += [a, m, c]; F += [(0, base, base + 1), (0, base + 1, base + 2)]
        V = np.array(V); F = np.array(F)
        if s < 0: F = F[:, ::-1]
        n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        N = np.zeros_like(V); [np.add.at(N, F[:, j], n) for j in range(3)]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        b(node, "hide", (V, N, F)); b(node, "hide", (V + N * 0.04, -N, F[:, ::-1]))
    export(r, "queen", NOXA, 14)


BUILD = {"guard": troll, "weaver": jellyfish, "hornet": storm_dragon, "smith": golem, "queen": noxa}

if __name__ == "__main__":
    for n in [a for a in sys.argv[1:]] or list(BUILD): BUILD[n]()
