"""The Swarm as shadow clouds: beetle, spitter, brute, hopper, wasp and cocoon -> public/models/*.glb

    python3 scripts/shadow_glb.py [beetle spitter brute hopper wasp cocoon] [--preview]

numpy only, no Blender. Each creature keeps the node names and joint positions of the model it replaces, so the
animations in src/render/actors.ts (and the hopper's leg IK in limb.ts) work unchanged. Enemies face +Z (toward Oli),
L/R = their own side (left is +X). The cocoon keeps its trapped robot, lining and thread from the current cocoon.glb
and only swaps the silk for a wrap of storm cloud.
Material names matter: actors.ts rims everything but eye|core|shot|bioGlow|wing|ink on the beetle, spitter and brute;
the hopper's and the wasp's `hide` takes its colour from the vertices; the cocoon's `silk` gets a soft lilac glow.
"""
import importlib.util, json, math, os, struct, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); MODELS = os.path.join(ROOT, "public", "models")
_spec = importlib.util.spec_from_file_location("unicorn_glb", os.path.join(HERE, "unicorn_glb.py")); U = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(U)
ellipsoid, tube, merge, rot_to, lin = U.ellipsoid, U.tube, U.merge, U.rot_to, U.lin

CLOUD, DARK, STORM = "#7656C0", "#45317A", "#523E8E"
# name: colour, metallic, roughness, emissive colour, emissive strength, extra
MATS = {
    # clouds: white materials, the colour lives in the vertices: lavender on top, indigo below, near-black in the folds
    "cloud": ("#FFFFFF", 0.0, 0.3, None, 0, {"grad": ("#B07CF6", "#5A24AA", "#20083E")}),
    "cloudDark": ("#FFFFFF", 0.0, 0.34, None, 0, {"grad": ("#6E3CC0", "#34147A", "#12062A")}),
    "storm": ("#FFFFFF", 0.05, 0.28, None, 0, {"grad": ("#9466E4", "#3C1890", "#160636")}),
    "hide": ("#FFFFFF", 0.0, 0.32, None, 0, {"grad": ("#B07CF6", "#5A24AA", "#20083E")}),
    "eye": ("#FF3DC8", 0.0, 0.15, "#FF3DC8", 1.4, {}),
    "ink": ("#1C1230", 0.0, 0.3, None, 0, {}),
    "soft": ("#F6EEFF", 0.0, 0.35, None, 0, {}),
    "bioGlow": ("#FF2EC0", 0.0, 0.3, "#FF2EC0", 0.95, {}),
    "core": ("#FFD23F", 0.0, 0.4, "#FFD23F", 1.6, {}),
    "shot": ("#7DF3FF", 0.0, 0.4, "#7DF3FF", 2.0, {}),
    "wing": ("#C9A6FF", 0.0, 0.3, None, 0, {"alpha": 0.55, "double": True}),
    "silk": ("#FFFFFF", 0.0, 0.5, None, 0, {"grad": ("#C2B2EE", "#6E5CA6", "#3A2E66")}),   # lighter than the enemies: a friend is inside
    "coat": ("#FBF4FF", 0.0, 0.5, None, 0, {}),   # the trapped foal
    "muzzle": ("#FFD6EC", 0.0, 0.5, None, 0, {}),
    "hoof": ("#E8B45A", 0.3, 0.35, None, 0, {}),
    "horn": ("#FFE08A", 0.1, 0.3, "#FFC84A", 0.8, {}),
    "maneP": ("#FF7FC4", 0.0, 0.45, None, 0, {}), "maneA": ("#5FE0D8", 0.0, 0.45, None, 0, {}), "maneL": ("#B58CFF", 0.0, 0.45, None, 0, {}),
}


# ---------------------------------------------------------------- shapes
def cloud(c, r, puffs=7, seed=1, top=0.55, scale=0.42, nu=20, nv=12):
    """A cloud: an ellipsoid core with round puffs scattered over its upper half. r = core radii."""
    rng = np.random.default_rng(seed); c = np.asarray(c, float); r = np.asarray(r, float)
    parts = [ellipsoid(c, r, nu=nu + 4, nv=nv + 2)]
    for i in range(puffs):
        a = 2 * math.pi * (i + rng.uniform(-0.25, 0.25)) / puffs; el = rng.uniform(0.15, top * math.pi / 2 + 0.2)
        d = np.array((math.cos(a) * math.cos(el), math.sin(el), math.sin(a) * math.cos(el)))
        pr = float(min(r) * rng.uniform(scale * 0.8, scale * 1.25) + 0.15 * max(r) * scale)
        parts.append(ellipsoid(c + d * r * 0.82, (pr, pr * 0.92, pr), nu=nu, nv=nv))
    return merge(parts)


def eyes(part, cx, y, z, dx, r=(0.16, 0.19, 0.07), tilt=0.35, brow=True):
    """Two glowing eyes looking along +Z, a white glint in each, and angry brows (outer ends up)."""
    for s in (-1, 1):
        part("eye", ellipsoid((cx + s * dx, y, z), r, nu=18, nv=12))
        part("ink", ellipsoid((cx + s * dx * 0.92, y - r[1] * 0.08, z + r[2] * 0.62), (r[0] * 0.34, r[1] * 0.56, r[2] * 0.45), nu=14, nv=10))
        part("soft", ellipsoid((cx + s * dx + s * r[0] * 0.3, y + r[1] * 0.38, z + r[2] * 0.85), (r[0] * 0.24,) * 3, nu=10, nv=6))
        if brow:
            a = np.array((cx + s * (dx - r[0] * 1.1), y + r[1] * 1.15, z + r[2] * 0.3)); b = np.array((cx + s * (dx + r[0] * 1.2), y + r[1] * 1.15 + tilt * r[0] * 2.2, z + r[2] * 0.1))
            part("ink", tube([a, (a + b) / 2, b], [r[1] * 0.32] * 3, n=10))


def limb(part, mat, pts, r0, r1, foot=None, foot_r=None, foot_mat=None):
    pts = [np.asarray(p, float) for p in pts]; n = len(pts)
    part(mat, tube(pts, [r0 + (r1 - r0) * i / (n - 1) for i in range(n)], n=14))
    if foot is not None: part(foot_mat or mat, ellipsoid(foot, foot_r, nu=16, nv=10))


# ---------------------------------------------------------------- rigs
class Rig:
    def __init__(self, nodes):
        """nodes: list of (name, parent, world pivot), parents first."""
        self.extra = {}; self.order = [n for n, _, _ in nodes]; self.nodes = {n: {"parent": p, "pivot": np.asarray(w, float), "geo": {}, "copy": []} for n, p, w in nodes}

    def part(self, node):
        return lambda mat, mesh: self.nodes[node]["geo"].setdefault(mat, []).append(mesh)


def beetle():
    r = Rig([("root", None, (0, 0, 0)), ("body", "root", (0, 0.6, 0)), ("head", "body", (0, 0.62, 0.22)),
             *[(f"leg{s}{i}", "body", (sx * 0.58, 0.4, z)) for s, sx in (("L", 1), ("R", -1)) for i, z in ((1, 0.36), (2, -0.06), (3, -0.46))],
             ("wingL", "body", (0.1, 0.95, -0.62)), ("wingR", "body", (-0.1, 0.95, -0.62))])
    b = r.part("body"); b("cloud", cloud((0, 0.62, -0.08), (0.72, 0.38, 0.6), puffs=10, seed=3, scale=0.55))
    h = r.part("head"); h("cloud", cloud((0, 0.78, 0.42), (0.5, 0.4, 0.36), puffs=6, seed=5, scale=0.38))
    eyes(h, 0, 0.86, 0.74, 0.22); h("ink", ellipsoid((0, 0.6, 0.78), (0.13, 0.035, 0.03), nu=14, nv=8))
    for s, sx in (("L", 1), ("R", -1)):
        for i, z in ((1, 0.36), (2, -0.06), (3, -0.46)):
            limb(r.part(f"leg{s}{i}"), "cloudDark", [(sx * 0.58, 0.4, z), (sx * 0.78, 0.26, z), (sx * 0.86, 0.1, z)], 0.1, 0.085,
                 foot=(sx * 0.87, 0.08, z + 0.04), foot_r=(0.11, 0.07, 0.13))
        w = r.part("wing" + s)   # little wisps on its back that flare up when Oli is near
        w("cloud", ellipsoid((sx * 0.5, 1.05, -0.45), (0.34, 0.15, 0.24), R=rot_to((sx * 0.4, 1, 0.1)), nu=18, nv=10))
        w("bioGlow", ellipsoid((sx * 0.5, 0.98, -0.45), (0.27, 0.06, 0.18), R=rot_to((sx * 0.4, 1, 0.1)), nu=14, nv=8))
    return r


def spitter():
    r = Rig([("root", None, (0, 0, 0)), ("body", "root", (0, 0, 0)), ("snout", "body", (0, -0.1, 0.3)), ("muzzle", "snout", (0, -0.1, 1.04)),
             ("wingL", "body", (0.34, 0.28, -0.2)), ("wingR", "body", (-0.34, 0.28, -0.2))])
    b = r.part("body"); b("cloud", cloud((0, 0.02, -0.15), (0.5, 0.48, 0.5), puffs=8, seed=7))
    eyes(b, 0, 0.2, 0.33, 0.2, r=(0.14, 0.17, 0.06))
    for s in (-1, 1): b("cloud", ellipsoid((s * 0.27, -0.14, 0.22), (0.2, 0.18, 0.2), nu=16, nv=10))  # puffed cheeks
    n = r.part("snout")   # a trumpet of cloud that swells before it spits
    n("cloudDark", tube([(0, -0.1, 0.25), (0, -0.1, 0.55), (0, -0.1, 0.85), (0, -0.1, 0.98)], [0.16, 0.13, 0.17, 0.24], n=20, caps=False))
    n("shot", tube([(0, -0.1, 0.96), (0, -0.1, 1.0)], [0.25, 0.25], n=20))
    n("ink", ellipsoid((0, -0.1, 1.0), (0.17, 0.17, 0.03), nu=18, nv=8))
    for s, sx in (("L", 1), ("R", -1)):
        w = r.part("wing" + s)
        w("cloud", ellipsoid((sx * 0.58, 0.46, -0.27), (0.27, 0.11, 0.16), R=rot_to((sx * 0.6, 1, 0)), nu=16, nv=10))
        w("cloud", ellipsoid((sx * 0.78, 0.62, -0.3), (0.13, 0.08, 0.1), nu=12, nv=8))
    return r


def brute():
    r = Rig([("root", None, (0, 0, 0)), ("body", "root", (0, 0.92, 0)), ("head", "body", (0, 2.02, 0.16)), ("armL", "body", (0.7, 1.9, -0.04)), ("armR", "body", (-0.7, 1.9, -0.04)),
             ("legL", "root", (0.34, 0.82, -0.04)), ("legR", "root", (-0.34, 0.82, -0.04))])
    b = r.part("body"); b("storm", cloud((0, 1.55, -0.08), (0.72, 0.78, 0.6), puffs=10, seed=11, scale=0.4))
    b("storm", ellipsoid((0, 0.95, -0.05), (0.55, 0.35, 0.48)))
    # a lightning bolt glowing in its chest: the one thing the rainbow beam has to break
    bolt = [(0.12, 2.0), (-0.1, 1.62), (0.1, 1.58), (-0.12, 1.15)]
    for (x0, y0), (x1, y1) in zip(bolt, bolt[1:]):
        b("core", tube([(x0, y0, 0.52), ((x0 + x1) / 2, (y0 + y1) / 2, 0.56), (x1, y1, 0.52)], [0.1, 0.115, 0.1], n=12))
    h = r.part("head"); h("storm", cloud((0, 2.32, 0.3), (0.45, 0.36, 0.38), puffs=7, seed=13, scale=0.36))
    eyes(h, 0, 2.38, 0.64, 0.2, r=(0.15, 0.13, 0.06), tilt=0.6); h("ink", ellipsoid((0, 2.15, 0.66), (0.18, 0.04, 0.04), nu=14, nv=8))
    for s, sx in (("L", 1), ("R", -1)):
        limb(r.part("arm" + s), "cloudDark", [(sx * 0.72, 1.95, -0.04), (sx * 0.9, 1.45, 0.12), (sx * 0.95, 0.95, 0.32)], 0.27, 0.23,
             foot=(sx * 0.95, 0.78, 0.42), foot_r=(0.34, 0.3, 0.34), foot_mat="storm")
        limb(r.part("leg" + s), "cloudDark", [(sx * 0.35, 0.85, -0.04), (sx * 0.38, 0.5, 0.0), (sx * 0.4, 0.2, 0.04)], 0.27, 0.24,
             foot=(sx * 0.41, 0.13, 0.14), foot_r=(0.3, 0.14, 0.36), foot_mat="storm")
    return r


def hopper():
    r = Rig([("root", None, (0, 0, 0)), ("body", "root", (0, 0.95, -0.1)), ("abd", "body", (0, 1.05, -0.5)), ("head", "body", (0, 1.32, 0.14)),
             ("antL", "head", (0.16, 1.82, 0.36)), ("antR", "head", (-0.16, 1.82, 0.36)), ("armL", "body", (0.24, 1.06, 0.16)), ("armR", "body", (-0.24, 1.06, 0.16)),
             ("thighL", "body", (0.24, 0.98, -0.2)), ("shinL", "thighL", (0.78, 1.98, -0.62)), ("toeL", "shinL", (0.88, 0.06, -0.02)),
             ("thighR", "body", (-0.24, 0.98, -0.2)), ("shinR", "thighR", (-0.78, 1.98, -0.62)), ("toeR", "shinR", (-0.88, 0.06, -0.02))])
    r.part("body")("hide", cloud((0, 1.0, -0.12), (0.34, 0.32, 0.42), puffs=6, seed=17, scale=0.45))
    r.part("abd")("hide", cloud((0, 1.22, -0.98), (0.28, 0.3, 0.42), puffs=5, seed=19, scale=0.45))
    h = r.part("head"); h("hide", cloud((0, 1.45, 0.42), (0.38, 0.33, 0.34), puffs=5, seed=23, scale=0.35))
    eyes(h, 0, 1.6, 0.68, 0.18, r=(0.15, 0.18, 0.06)); h("ink", ellipsoid((0, 1.33, 0.74), (0.2, 0.04, 0.035), nu=14, nv=8))
    for s, sx in (("L", 1), ("R", -1)):
        a = r.part("ant" + s)   # curly little horns of smoke
        a("hide", tube([(sx * 0.16, 1.8, 0.36), (sx * 0.32, 2.1, 0.3), (sx * 0.52, 2.25, 0.12), (sx * 0.6, 2.18, -0.05)], [0.08, 0.06, 0.045, 0.03], n=12))
        a("bioGlow", ellipsoid((sx * 0.6, 2.18, -0.06), (0.06, 0.06, 0.06), nu=10, nv=6))
        limb(r.part("arm" + s), "hide", [(sx * 0.24, 1.06, 0.16), (sx * 0.4, 0.7, 0.4), (sx * 0.45, 0.35, 0.6)], 0.08, 0.06, foot=(sx * 0.46, 0.3, 0.64), foot_r=(0.09, 0.08, 0.1))
        # frog legs: thigh up to the high knee, shin down to the toe, a broad foot
        limb(r.part("thigh" + s), "hide", [(sx * 0.24, 0.98, -0.2), (sx * 0.55, 1.55, -0.45), (sx * 0.78, 1.98, -0.62)], 0.17, 0.12, foot=(sx * 0.78, 1.98, -0.62), foot_r=(0.16, 0.15, 0.16))
        limb(r.part("shin" + s), "hide", [(sx * 0.78, 1.98, -0.62), (sx * 0.84, 1.0, -0.33), (sx * 0.88, 0.1, -0.03)], 0.11, 0.08,
             foot=(sx * 0.9, 0.07, 0.08), foot_r=(0.13, 0.06, 0.2))
    return r


def wasp():
    r = Rig([("root", None, (0, 0, 0)), ("body", "root", (0, 0.98, -0.05)), ("abd", "body", (0, 0.92, -0.28)), ("head", "body", (0, 1.05, 0.1)),
             ("armL", "body", (0.26, 0.8, 0.18)), ("armR", "body", (-0.26, 0.8, 0.18)), ("legL", "body", (0.22, 0.72, -0.1)), ("legR", "body", (-0.22, 0.72, -0.1)),
             ("wingL", "body", (0.2, 1.28, -0.22)), ("wingR", "body", (-0.2, 1.28, -0.22))])
    r.part("body")("hide", cloud((0, 1.0, -0.06), (0.4, 0.4, 0.36), puffs=6, seed=29, scale=0.4))
    h = r.part("head"); h("hide", cloud((0, 1.5, 0.38), (0.4, 0.35, 0.34), puffs=5, seed=31, scale=0.33))
    eyes(h, 0, 1.58, 0.66, 0.18, r=(0.15, 0.16, 0.06)); h("ink", ellipsoid((0, 1.38, 0.7), (0.15, 0.04, 0.03), nu=14, nv=8))
    for s in (-1, 1):
        h("soft", tube([(s * 0.07, 1.37, 0.71), (s * 0.075, 1.31, 0.72), (s * 0.08, 1.26, 0.72)], [0.028, 0.02, 0.006], n=8))   # little fangs
        h("hide", tube([(s * 0.2, 1.75, 0.3), (s * 0.3, 1.95, 0.25), (s * 0.36, 2.12, 0.2)], [0.11, 0.07, 0.015], n=12))   # bat ears
    a = r.part("abd"); a("hide", cloud((0, 0.55, -0.5), (0.26, 0.28, 0.28), puffs=4, seed=37, scale=0.45)); a("hide", ellipsoid((0, 0.18, -0.66), (0.15, 0.16, 0.15)))
    for s, sx in (("L", 1), ("R", -1)):
        limb(r.part("arm" + s), "hide", [(sx * 0.26, 0.8, 0.18), (sx * 0.4, 0.55, 0.38), (sx * 0.44, 0.4, 0.55)], 0.07, 0.05, foot=(sx * 0.45, 0.37, 0.58), foot_r=(0.07, 0.06, 0.07))
        limb(r.part("leg" + s), "hide", [(sx * 0.22, 0.72, -0.1), (sx * 0.28, 0.5, -0.18), (sx * 0.32, 0.3, -0.25)], 0.07, 0.05, foot=(sx * 0.33, 0.27, -0.24), foot_r=(0.07, 0.05, 0.08))
        w = r.part("wing" + s)   # bat wings: a scalloped membrane on three finger bones
        root = np.array((sx * 0.2, 1.3, -0.24)); tips = [np.array((sx * 0.75, 2.2, -0.3)), np.array((sx * 1.2, 1.85, -0.32)), np.array((sx * 1.4, 1.15, -0.32))]
        for t in tips: w("hide", tube([root, (root + t) / 2 + np.array((0, 0.06, 0)), t], [0.05, 0.035, 0.015], n=8))
        P, I = [root], []
        edge = [np.array((sx * 0.35, 1.05, -0.26)), *[tips[0] * (1 - k) + tips[1] * k - np.array((0, 0.18 * math.sin(k * math.pi), 0)) * (k not in (0, 1)) for k in np.linspace(0, 1, 5)],
                *[tips[1] * (1 - k) + tips[2] * k - np.array((0, 0.16 * math.sin(k * math.pi), 0)) for k in np.linspace(0, 1, 5)[1:]], np.array((sx * 0.7, 0.95, -0.28))]
        edge = [edge[0]] + edge[1:]
        P += edge; P = np.array(P, float)
        for k in range(1, len(P) - 1): I.append((0, k, k + 1) if sx > 0 else (0, k + 1, k))
        N = np.tile(np.array((0, 0, 1.0)), (len(P), 1))
        w("wing", (P, N, np.array(I, np.int64)))
    return r


def cocoon():
    """The trapped robot, lining and thread are copied from the current file; the silk becomes four clouds."""
    src = read(os.path.join(MODELS, "cocoon.glb"))
    r = Rig([(n["name"], n["parent"], n["world"]) for n in src["nodes"]])
    quads = {"silk1": (1, 1), "silk2": (-1, 1), "silk3": (1, -1), "silk4": (-1, -1)}
    for n in src["nodes"]:
        if n["name"] in quads:
            sx, sz = quads[n["name"]]; p = r.part(n["name"])
            if sz > 0:   # front quarters: a frame of puffs round a window where his face shows
                for k, (x, y, z, rr) in enumerate(((0.4, -0.6, 0.18, 0.3), (0.42, -0.05, 0.12, 0.28), (0.36, 0.5, 0.14, 0.27), (0.16, 0.78, 0.16, 0.26), (0.14, -0.78, 0.18, 0.24))):
                    p("silk", cloud((sx * x, y, z), (rr, rr * 1.05, rr), puffs=3, seed=41 + k + 9 * sx, scale=0.5, nu=16, nv=10))
            else:
                for k, (y, ry) in enumerate(((-0.55, 0.32), (0.05, 0.42), (0.62, 0.36))):
                    p("silk", cloud((sx * 0.28, y, sz * 0.27), (0.3, ry, 0.3), puffs=4, seed=61 + k + 7 * sx, scale=0.5, nu=16, nv=10))
        elif n["name"] in ("bot", "head", "armL", "armR", "legL", "legR"): continue   # the robot becomes a foal, below
        else:
            r.nodes[n["name"]]["copy"] = n["prims"]; r.extra = src["materials"]
    foal(r)
    return r


def foal(r):
    """A unicorn foal sitting up inside the cloud, built on the robot's joints so it waves and hops out the same way."""
    b = r.part("bot"); b("coat", ellipsoid((0, -0.17, 0.0), (0.16, 0.19, 0.14), nu=18, nv=12)); b("muzzle", ellipsoid((0, -0.2, 0.09), (0.1, 0.12, 0.06), nu=14, nv=10))
    for k, (m, y) in enumerate((("maneP", -0.27), ("maneA", -0.31), ("maneL", -0.35))): b(m, ellipsoid((0.02 * (k - 1), y, -0.16 - k * 0.03), (0.05, 0.05, 0.07), nu=10, nv=8))
    h = r.part("head")
    h("coat", ellipsoid((0, 0.2, 0.02), (0.19, 0.18, 0.18), nu=20, nv=14)); h("muzzle", ellipsoid((0, 0.12, 0.16), (0.11, 0.08, 0.09), nu=14, nv=10))
    for sx in (1, -1):
        h("ink", ellipsoid((sx * 0.085, 0.23, 0.165), (0.042, 0.056, 0.025), nu=12, nv=8)); h("soft", ellipsoid((sx * 0.075, 0.25, 0.185), (0.013, 0.016, 0.008), nu=8, nv=6))
        h("coat", tube([(sx * 0.1, 0.32, -0.02), (sx * 0.12, 0.4, -0.03), (sx * 0.13, 0.45, -0.04)], [0.045, 0.03, 0.004], n=8)); h("maneP", ellipsoid((sx * 0.06, 0.09, 0.225), (0.012, 0.01, 0.006), nu=6, nv=4))
    h("horn", tube([(0, 0.34, 0.08), (0, 0.44, 0.11), (0, 0.55, 0.13)], [0.035, 0.022, 0.004], n=10))
    for k, (m, y, z) in enumerate((("maneP", 0.36, -0.05), ("maneA", 0.29, -0.15), ("maneL", 0.17, -0.17), ("maneP", 0.06, -0.14))): h(m, ellipsoid((0, y, z), (0.06, 0.07, 0.07), nu=10, nv=8))
    h("maneA", ellipsoid((0.03, 0.37, 0.08), (0.05, 0.035, 0.05), nu=10, nv=6))
    for nm, sx in (("armL", 1), ("armR", -1)):
        a = r.part(nm); a("coat", tube([(sx * 0.14, -0.1, 0.03), (sx * 0.18, -0.24, 0.07), (sx * 0.2, -0.34, 0.08)], [0.05, 0.045, 0.042], n=10)); a("hoof", ellipsoid((sx * 0.2, -0.37, 0.085), (0.045, 0.035, 0.05), nu=10, nv=6))
    for nm, sx in (("legL", 1), ("legR", -1)):
        g = r.part(nm); g("coat", ellipsoid((sx * 0.1, -0.3, 0.02), (0.07, 0.08, 0.1), nu=12, nv=8)); g("coat", tube([(sx * 0.11, -0.33, 0.05), (sx * 0.13, -0.42, 0.12)], [0.05, 0.043], n=10)); g("hoof", ellipsoid((sx * 0.13, -0.46, 0.14), (0.045, 0.035, 0.05), nu=10, nv=6))


# ---------------------------------------------------------------- reading and writing GLB
def read(path):
    d = open(path, "rb").read(); jl = struct.unpack("<I", d[12:16])[0]; j = json.loads(d[20:20 + jl]); b = d[28 + jl:]
    size = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}; dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8, 5122: np.int16, 5120: np.int8}

    def acc(i):
        a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]; off = v.get("byteOffset", 0) + a.get("byteOffset", 0); n = a["count"] * size[a["type"]]
        t = np.dtype(dt[a["componentType"]]); k = size[a["type"]]; st = v.get("byteStride", k * t.itemsize)
        x = np.lib.stride_tricks.as_strided(np.frombuffer(b, t, len(b) // t.itemsize - off // t.itemsize, off), (a["count"], k), (st, t.itemsize)).copy().reshape(-1)
        if a.get("normalized") and a["componentType"] != 5126: x = np.maximum(x.astype(np.float32) / np.iinfo(t).max, -1)
        return x.reshape(a["count"], -1) if size[a["type"]] > 1 else x
    nodes = j["nodes"]; parent = {c: i for i, n in enumerate(nodes) for c in n.get("children", [])}

    def world(i):
        return np.array(nodes[i].get("translation", [0, 0, 0]), float) + (world(parent[i]) if i in parent else 0)
    order = []

    def visit(i):
        order.append(i)
        for c in nodes[i].get("children", []): visit(c)
    for root in j["scenes"][j.get("scene", 0)]["nodes"]: visit(root)
    out = []
    for i in order:
        n = nodes[i]; prims = []
        for p in (j["meshes"][n["mesh"]]["primitives"] if "mesh" in n else []):
            A = p["attributes"]
            prims.append({"P": acc(A["POSITION"]).astype(np.float32), "N": acc(A["NORMAL"]).astype(np.float32), "C": acc(A["COLOR_0"]).astype(np.float32) if "COLOR_0" in A else None,
                          "I": acc(p["indices"]).astype(np.int64).reshape(-1, 3), "mat": j["materials"][p["material"]]["name"]})
        out.append({"name": n["name"], "parent": nodes[parent[i]]["name"] if i in parent else None, "world": world(i), "prims": prims})
    return {"nodes": out, "materials": {m["name"]: m for m in j["materials"]}}


def shade(P, N, ao, mat, y0, y1):
    """Vertex colour (linear). Clouds: a gradient, lighter where they face up and higher on the body, sunk into the fold
    colour where the baked occlusion says they are hidden. Everything else: just the occlusion, as a soft grey."""
    k = np.clip(ao, 0, 1) ** 1.25
    g = MATS.get(mat, (0, 0, 0, 0, 0, {}))[5].get("grad")
    if not g: return np.repeat((0.5 + 0.5 * k)[:, None], 3, 1)
    top, bot, occ = (np.array(lin(c)) for c in g)
    t = np.clip(0.4 * (P[:, 1] - y0) / max(y1 - y0, 1e-3) + 0.6 * (N[:, 1] * 0.5 + 0.5), 0, 1) ** 1.1
    base = bot[None] + (top - bot)[None] * t[:, None]
    return occ[None] + (base - occ[None]) * k[:, None]


def export(r, path):
    bin_ = bytearray(); views, accs, meshes, nodes, mats, midx = [], [], [], [], [], {}

    def view(data, target):
        while len(bin_) % 4: bin_.append(0)
        off = len(bin_); bin_.extend(data); views.append({"buffer": 0, "byteOffset": off, "byteLength": len(data), "target": target}); return len(views) - 1

    def acc(arr, ctype, typ, target, minmax=False):
        a = {"bufferView": view(arr.tobytes(), target), "componentType": ctype, "count": int(len(arr)), "type": typ}
        if minmax: a["min"] = [float(v) for v in arr.min(0)]; a["max"] = [float(v) for v in arr.max(0)]
        accs.append(a); return len(accs) - 1

    def material(name):
        if name in midx: return midx[name]
        if name in MATS:
            col, metal, rough, emi, strength, extra = MATS[name]
            d = {"name": name, "pbrMetallicRoughness": {"baseColorFactor": lin(col) + [extra.get("alpha", 1)], "metallicFactor": metal, "roughnessFactor": rough}}
            if emi:
                d["emissiveFactor"] = lin(emi)
                if strength != 1: d["extensions"] = {"KHR_materials_emissive_strength": {"emissiveStrength": strength}}
            if "alpha" in extra: d["alphaMode"] = "BLEND"
            if extra.get("double"): d["doubleSided"] = True
        else:
            d = json.loads(json.dumps(r.extra[name]))   # copied from the source file
        mats.append(d); midx[name] = len(mats) - 1; return midx[name]

    def prim(P, N, C, I, mat):
        ii = I.astype(np.uint16 if len(P) < 65536 else np.uint32).reshape(-1)
        a = {"POSITION": acc(P.astype(np.float32), 5126, "VEC3", 34962, True), "NORMAL": acc(N.astype(np.float32), 5126, "VEC3", 34962)}
        if C is not None: a["COLOR_0"] = acc(C[:, :3].astype(np.float32), 5126, "VEC3", 34962)
        return {"attributes": a, "indices": acc(ii, 5123 if ii.dtype == np.uint16 else 5125, "SCALAR", 34963), "material": material(mat)}

    from bake import occlusion
    geo = [(name, m, merge(parts)) for name in r.order for m, parts in r.nodes[name]["geo"].items()]
    copies = [(p["P"] + r.nodes[name]["pivot"], p["I"]) for name in r.order for p in r.nodes[name]["copy"]]
    allP = np.vstack([P for _, _, (P, _, _) in geo]); y0, y1 = allP[:, 1].min(), allP[:, 1].max()
    aos = dict(zip([(name, m) for name, m, _ in geo], occlusion([(P, I) for _, _, (P, _, I) in geo] + copies, [(P, N) for _, _, (P, N, _) in geo], h=0.025)))
    index = {n: i for i, n in enumerate(r.order)}
    for name in r.order:
        nd = r.nodes[name]; piv = nd["pivot"]; par = nd["parent"]
        t = piv - (r.nodes[par]["pivot"] if par else 0); node = {"name": name}
        if np.abs(t).max() > 1e-9: node["translation"] = [float(v) for v in t]
        kids = [index[k] for k in r.order if r.nodes[k]["parent"] == name]
        if kids: node["children"] = kids
        prims = [prim(p["P"], p["N"], p["C"], p["I"], p["mat"]) for p in nd["copy"]]
        for m, parts in nd["geo"].items():
            P, N, I = merge(parts)
            prims.append(prim(P - piv, N, shade(P, N, aos[(name, m)], m, y0, y1), I, m))
        if prims: meshes.append({"name": name, "primitives": prims}); node["mesh"] = len(meshes) - 1
        nodes.append(node)
    while len(bin_) % 4: bin_.append(0)
    gl = {"asset": {"version": "2.0", "generator": "oli scripts/shadow_glb.py"}, "extensionsUsed": ["KHR_materials_emissive_strength"], "scene": 0,
          "scenes": [{"name": "Scene", "nodes": [index["root"]]}], "nodes": nodes, "materials": mats, "meshes": meshes, "accessors": accs, "bufferViews": views,
          "buffers": [{"byteLength": len(bin_)}]}
    js = json.dumps(gl, separators=(",", ":")).encode()
    while len(js) % 4: js += b" "
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(js) + len(bin_))); f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(bin_), 0x004E4942)); f.write(bin_)
    return 28 + len(js) + len(bin_)


BUILD = {"beetle": beetle, "spitter": spitter, "brute": brute, "hopper": hopper, "wasp": wasp, "cocoon": cocoon}

if __name__ == "__main__":
    names = [a for a in sys.argv[1:] if not a.startswith("--")] or list(BUILD)
    for n in names:
        rig = BUILD[n](); size = export(rig, os.path.join(MODELS, n + ".glb"))
        print(f"{n}: {size / 1024:.0f} KB, {len(rig.order)} nodes")
