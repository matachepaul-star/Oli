"""Shapes, materials and GLB writing for Oli's island (scripts/world_glb.py builds the scenery with them).

Everything is numpy. A piece of scenery is a Piece: geometry per material in the module's own space (origin on the
ground at its base centre, as the old modules), plus named sub-nodes (animated parts, sockets) that keep the old names.
Colour: a few flat materials; COLOR_0 carries baked occlusion (bake.py) and a soft top light.
"""
import json, math, os, struct, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import importlib.util
_spec = importlib.util.spec_from_file_location("unicorn_glb", os.path.join(HERE, "unicorn_glb.py")); U = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(U)
ellipsoid, tube, merge, rot_to, lin = U.ellipsoid, U.tube, U.merge, U.rot_to, U.lin

# name: colour, metallic, roughness, emissive, emissive strength, extra. New names on purpose: the scenery files share
# materials by name (assets.ts), and the old names carry their own tuning.
MATS = {
    # the Academy and the isles
    "stone": ("#F4ECF2", 0.0, 0.72, None, 0, {}), "stoneWarm": ("#F3E3CF", 0.0, 0.75, None, 0, {}), "cliff": ("#C8B4A6", 0.0, 0.85, None, 0, {}),
    "roofPink": ("#F0709F", 0.0, 0.5, None, 0, {}), "roofBlue": ("#5F86EE", 0.0, 0.5, None, 0, {}), "roofLilac": ("#A17AEC", 0.0, 0.5, None, 0, {}), "roofTeal": ("#34BFB2", 0.0, 0.5, None, 0, {}),
    "goldTrim": ("#EDB84E", 0.6, 0.32, None, 0, {}), "wood": ("#9C6B4C", 0.0, 0.8, None, 0, {}),
    "leaf": ("#6FCF8E", 0.0, 0.7, None, 0, {}), "leafDeep": ("#3B9E76", 0.0, 0.75, None, 0, {}), "blossom": ("#FFB0D6", 0.0, 0.6, None, 0, {}),
    "bark": ("#8C6A7E", 0.0, 0.85, None, 0, {}), "grass": ("#7CD39A", 0.0, 0.8, None, 0, {}), "cloudWhite": ("#FFFFFF", 0.0, 0.6, None, 0, {}),
    "water": ("#8FE6FF", 0.1, 0.15, "#5FD0F0", 0.35, {}), "flowerY": ("#FFD95A", 0.0, 0.6, None, 0, {}),
    "lamp": ("#FFD08A", 0.0, 0.4, "#FFC46A", 1.3, {}),                       # lit windows and lanterns
    "crystalP": ("#FF86C8", 0.1, 0.15, "#FF5FB0", 0.75, {}), "crystalA": ("#6FE6DD", 0.1, 0.15, "#3FD8CF", 0.75, {}),
    "crystalL": ("#B596FF", 0.1, 0.15, "#8A66F0", 0.75, {}), "crystalY": ("#FFE27A", 0.1, 0.15, "#FFD24A", 0.75, {}),
    "lane": ("#FFF2FB", 0.0, 0.3, "#FFD0F0", 0.9, {}),                        # the lines between the lanes
    # roads: any name that starts with "road" gets the road shader (assets.ts)
    "roadCity": ("#B9AEC4", 0.0, 0.8, None, 0, {}), "roadForest": ("#8E9AA2", 0.0, 0.85, None, 0, {}), "roadCloud": ("#E8E2F4", 0.0, 0.6, None, 0, {}),
    "roadCave": ("#6A5D7E", 0.0, 0.7, None, 0, {}), "roadShadow": ("#4E4466", 0.0, 0.6, None, 0, {}), "mortar": ("#5B5168", 0.0, 0.9, None, 0, {}),
    # the forest at night
    "moss": ("#5FA58A", 0.0, 0.9, None, 0, {}), "mossStone": ("#A7AEC0", 0.0, 0.85, None, 0, {}), "mushCap": ("#E8578E", 0.0, 0.5, None, 0, {}),
    "mushStem": ("#F3E9DC", 0.0, 0.7, None, 0, {}), "glowMush": ("#7FF0E6", 0.0, 0.4, "#4FE3D8", 1.0, {}), "leafNight": ("#3F8C86", 0.0, 0.8, None, 0, {}),
    # the cave
    "caveRock": ("#5E4F73", 0.0, 0.8, None, 0, {}), "caveRock2": ("#46395A", 0.0, 0.85, None, 0, {}),
    # the shadow castle and everything the Shadows took
    "shadowStone": ("#4C4068", 0.0, 0.7, None, 0, {}), "shadowRoof": ("#3A2B5E", 0.0, 0.55, None, 0, {}), "thorn": ("#2E1B47", 0.0, 0.45, None, 0, {}),
    "crystalDead": ("#6E6690", 0.1, 0.3, None, 0, {}), "ink": ("#1A1228", 0.0, 0.5, None, 0, {}),
    # names the game already knows: glowing danger, stolen light, lava, the star coins
    "bioGlow": ("#FF2EC0", 0.0, 0.3, "#FF2EC0", 0.95, {}), "nectar": ("#FFD37A", 0.0, 0.3, "#FFC04A", 1.2, {}), "molten": ("#FF7A1C", 0.0, 0.6, "#FF6A10", 1.5, {}),
    "orb": ("#FFD23F", 0.4, 0.3, "#FFC52E", 1.0, {}), "glass": ("#BFE8FF", 0.1, 0.12, None, 0, {}), "silk": ("#DAD0E6", 0.0, 0.6, None, 0, {}),
}
ROOFS = ["roofPink", "roofBlue", "roofLilac", "roofTeal"]
CRYSTALS = ["crystalP", "crystalA", "crystalL", "crystalY"]
# what a thing looks like once the Shadows have it
LOST = {"stone": "shadowStone", "stoneWarm": "shadowStone", "cliff": "caveRock2", "mossStone": "shadowStone", "roofPink": "shadowRoof", "roofBlue": "shadowRoof",
        "roofLilac": "shadowRoof", "roofTeal": "shadowRoof", "goldTrim": "crystalDead", "lamp": "ink", "crystalP": "crystalDead", "crystalA": "crystalDead",
        "crystalL": "crystalDead", "crystalY": "crystalDead", "leaf": "thorn", "leafDeep": "thorn", "blossom": "thorn", "leafNight": "thorn", "grass": "caveRock2",
        "water": "crystalDead", "glowMush": "crystalDead", "mushCap": "shadowRoof", "wood": "thorn", "bark": "thorn", "cloudWhite": "shadowStone", "flowerY": "thorn"}


# ---------------------------------------------------------------- geometry
def xf(mesh, R=None, t=(0, 0, 0), s=None):
    P, N, I = mesh; P = np.asarray(P, float).copy(); N = np.asarray(N, float).copy()
    if s is not None:
        s = np.broadcast_to(np.asarray(s, float), (3,)); P = P * s; N = N / s; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    if R is not None: P = P @ R.T; N = N @ R.T
    return P + np.asarray(t, float), N, I


def Ry(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def Rx(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def Rz(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def lathe(profile, n=24, c=(0, 0, 0), cap_top=False, cap_bottom=False, sx=1.0, sz=1.0):
    """Surface of revolution round +Y. profile: [(radius, y), ...] from bottom to top."""
    pr = np.asarray(profile, float); m = len(pr); a = np.linspace(0, 2 * math.pi, n + 1)
    dr = np.gradient(pr[:, 0]); dy = np.gradient(pr[:, 1]); nr, ny = dy, -dr; L = np.hypot(nr, ny) + 1e-9; nr /= L; ny /= L
    P, N = [], []
    for i in range(m):
        for t in a:
            P.append((pr[i, 0] * math.cos(t) * sx, pr[i, 1], pr[i, 0] * math.sin(t) * sz)); N.append((nr[i] * math.cos(t) / sx, ny[i], nr[i] * math.sin(t) / sz))
    P = np.array(P); N = np.array(N); N /= np.linalg.norm(N, axis=1, keepdims=True); I = []
    W = n + 1
    for i in range(m - 1):
        for k in range(n):
            a0 = i * W + k; b0 = a0 + W; I += [(a0, a0 + 1, b0), (a0 + 1, b0 + 1, b0)]
    parts = [(P, N, np.array(I, np.int64))]
    for cap, i, up in ((cap_bottom, 0, -1), (cap_top, m - 1, 1)):
        if cap and pr[i, 0] > 1e-4:
            ring = np.array([(pr[i, 0] * math.cos(t) * sx, pr[i, 1], pr[i, 0] * math.sin(t) * sz) for t in a[:-1]])
            Pc = np.vstack([ring, [(0, pr[i, 1], 0)]]); Nc = np.tile((0, up, 0), (len(Pc), 1)).astype(float); k = len(ring)
            Ic = [(k, (j + 1) % k, j) if up > 0 else (k, j, (j + 1) % k) for j in range(k)]
            parts.append((Pc, Nc, np.array(Ic, np.int64)))
    return xf(merge(parts), t=c)


def cyl(r, h, n=20, c=(0, 0, 0), r2=None, caps=True):
    return lathe([(r, 0), (r2 if r2 is not None else r, h)], n, c, cap_top=caps, cap_bottom=caps)


def cone(r, h, n=20, c=(0, 0, 0)):
    return lathe([(r, 0), (r * 0.5, h * 0.55), (0.0001, h)], n, c, cap_bottom=True)


def sbox(c, half, e=0.22, nu=14, nv=10):
    """Rounded box (a superellipsoid): boxy, with soft edges, like moulded toys."""
    u = np.linspace(-math.pi, math.pi, nu + 1); v = np.linspace(-math.pi / 2, math.pi / 2, nv + 1); uu, vv = np.meshgrid(u, v)
    f = lambda w, p: np.sign(w) * np.abs(w) ** p
    cu, su, cv, sv = np.cos(uu), np.sin(uu), np.cos(vv), np.sin(vv)
    x = f(cv, e) * f(cu, e); y = f(sv, e); z = f(cv, e) * f(su, e)
    nx = f(cv, 2 - e) * f(cu, 2 - e); ny = f(sv, 2 - e); nz = f(cv, 2 - e) * f(su, 2 - e)
    h = np.asarray(half, float)
    P = np.stack([x * h[0], y * h[1], z * h[2]], -1).reshape(-1, 3); N = np.stack([nx / h[0], ny / h[1], nz / h[2]], -1).reshape(-1, 3)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); I = []; W = nu + 1
    for j in range(nv):
        for i in range(nu):
            a = j * W + i; b = a + W; I += [(a, b, a + 1), (a + 1, b, b + 1)]
    return P + np.asarray(c, float), N, np.array(I, np.int64)


def tile(c, w, d, h, bev=0.06):
    """A paving stone: flat top with a chamfer, 20 triangles."""
    x, y, z = c; a, b = w / 2, d / 2; e = min(bev, a * 0.4, b * 0.4)
    top = [(x - a + e, y + h, z - b + e), (x + a - e, y + h, z - b + e), (x + a - e, y + h, z + b - e), (x - a + e, y + h, z + b - e)]
    mid = [(x - a, y + h - e, z - b), (x + a, y + h - e, z - b), (x + a, y + h - e, z + b), (x - a, y + h - e, z + b)]
    bot = [(x - a, y, z - b), (x + a, y, z - b), (x + a, y, z + b), (x - a, y, z + b)]
    P, N, I = [], [], []

    def quad(p, n):
        k = len(P); P.extend(p); N.extend([n] * 4); I.extend([(k, k + 2, k + 1), (k, k + 3, k + 2)])
    quad(top, (0, 1, 0))
    for i, n in enumerate(((0, 0.7, -0.7), (0.7, 0.7, 0), (0, 0.7, 0.7), (-0.7, 0.7, 0))):
        j = (i + 1) % 4; quad([mid[i], mid[j], top[j], top[i]], n)
    for i, n in enumerate(((0, 0, -1), (1, 0, 0), (0, 0, 1), (-1, 0, 0))):
        j = (i + 1) % 4; quad([bot[i], bot[j], mid[j], mid[i]], n)
    return np.array(P, float), np.array(N, float), np.array(I, np.int64)


def crystal(base, d, r, h, sides=6, tip=0.38, twist=0.0):
    """A faceted crystal: hexagonal prism with a pointed tip, flat shaded so every facet catches light."""
    d = np.asarray(d, float); d /= np.linalg.norm(d); R = rot_to(d); a = np.linspace(0, 2 * math.pi, sides + 1)[:-1] + twist
    ring0 = np.array([(r * math.cos(t), 0, r * math.sin(t)) for t in a]); ring1 = ring0 * [1.0, 1, 1.0] + (0, h * (1 - tip), 0); apex = np.array((0, h, 0))
    P, N, I = [], [], []
    for i in range(sides):
        j = (i + 1) % sides
        for tri in ((ring0[i], ring1[i], ring1[j]), (ring0[i], ring1[j], ring0[j]), (ring1[i], apex, ring1[j])):
            p = np.array(tri); n = np.cross(p[2] - p[0], p[1] - p[0]); n /= np.linalg.norm(n) + 1e-9
            if np.dot(n, p.mean(0) * [1, 0, 1]) < 0: n = -n; p = p[[0, 2, 1]]
            k = len(P); P.extend(p); N.extend([n] * 3); I.append((k, k + 1, k + 2))
    return xf((np.array(P), np.array(N), np.array(I, np.int64)), R=R, t=base)


def _noise(P, seed, scale=1.0):
    k = np.array([12.9898, 78.233, 37.719]) * (1 + seed * 0.013)
    return (np.sin((P / scale) @ k) * 43758.5453) % 1.0


def rock(c, r, seed=0, rough=0.22, nu=18, nv=12):
    """A boulder: an ellipsoid pushed in and out by smooth noise, then given faceted normals."""
    P, N, I = ellipsoid((0, 0, 0), r, nu=nu, nv=nv); r = np.asarray(r, float)
    n = sum(np.sin(P @ np.array(v) * f + seed * 1.7 + i) / f for i, (v, f) in enumerate((((1.3, 0.7, 0.4), 2.1), ((-0.5, 1.1, 0.9), 3.3), ((0.8, -0.6, 1.2), 5.2))))
    P = P * (1 + rough * n / 1.6)[:, None]
    # faceted: average the pushed shape's face normals per vertex, lightly
    F = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); N2 = np.zeros_like(P)
    for k in range(3): np.add.at(N2, I[:, k], F)
    N2 /= np.maximum(np.linalg.norm(N2, axis=1, keepdims=True), 1e-9)
    if np.mean(np.sum(N2 * (P - P.mean(0)), 1)) < 0: N2 = -N2; I = I[:, [0, 2, 1]]
    return P + np.asarray(c, float), N2, I


def cloud(c, r, puffs=7, seed=1, top=0.55, scale=0.42, nu=16, nv=10):
    rng = np.random.default_rng(seed); c = np.asarray(c, float); r = np.asarray(r, float); parts = [ellipsoid(c, r, nu=nu + 4, nv=nv + 2)]
    for i in range(puffs):
        a = 2 * math.pi * (i + rng.uniform(-0.25, 0.25)) / puffs; el = rng.uniform(0.15, top * math.pi / 2 + 0.2)
        d = np.array((math.cos(a) * math.cos(el), math.sin(el), math.sin(a) * math.cos(el))); pr = float(min(r) * rng.uniform(scale * 0.8, scale * 1.25) + 0.15 * max(r) * scale)
        parts.append(ellipsoid(c + d * r * 0.82, (pr, pr * 0.92, pr), nu=nu, nv=nv))
    return merge(parts)


def star(c, r, depth=0.12, points=5, inner=0.45):
    """A chunky five-point star, facing +Z, standing in the XY plane."""
    ang = [math.pi / 2 + i * math.pi / points for i in range(points * 2)]
    ring = [(math.cos(a) * (r if i % 2 == 0 else r * inner), math.sin(a) * (r if i % 2 == 0 else r * inner)) for i, a in enumerate(ang)]
    P, N, I = [], [], []; front, back = (0, 0, depth), (0, 0, -depth)
    for i in range(len(ring)):
        j = (i + 1) % len(ring); a = (*ring[i], 0); b = (*ring[j], 0)
        for ctr, sgn in ((front, 1), (back, -1)):
            p = np.array([ctr, a, b], float); n = np.cross(p[1] - p[0], p[2] - p[0]); n /= np.linalg.norm(n)
            if n[2] * sgn < 0: p = p[[0, 2, 1]]; n = -n
            k = len(P); P.extend(p); N.extend([n] * 3); I.append((k, k + 1, k + 2))
    return np.array(P) + np.asarray(c, float), np.array(N), np.array(I, np.int64)


# ---------------------------------------------------------------- a piece of scenery
class Piece:
    def __init__(self, lod=1.0, lost=False):
        self.geo = {}; self.nodes = []; self.lod = lod; self.lost = lost

    def n(self, k, lo=5):
        return max(lo, int(round(k * self.lod)))

    def add(self, mat, mesh):
        if self.lost: mat = LOST.get(mat, mat)
        self.geo.setdefault(mat, []).append(mesh)

    def sub(self, name, pivot, lod=None):
        """A named child with its own geometry (an animated part), pivot in module space."""
        p = Piece(self.lod if lod is None else lod, self.lost); self.nodes.append((name, np.asarray(pivot, float), p, None)); return p

    def socket(self, name, matrix):
        """An empty node at a given local matrix, kept from the old module (citizens, rotors)."""
        self.nodes.append((name, None, None, np.asarray(matrix, float)))


# ---------------------------------------------------------------- export
def simplify(P, N, I, cell):
    """Fewer triangles by merging vertices that share a grid cell and about the same normal (so sharp edges stay)."""
    P = np.asarray(P, float); N = np.asarray(N, float); I = np.asarray(I).reshape(-1, 3)
    key = np.concatenate([np.floor(P / cell).astype(np.int64), np.round(N * 1.6).astype(np.int64)], 1)
    _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1); k = int(inv.max()) + 1
    cnt = np.bincount(inv, minlength=k)[:, None].astype(float)
    P2 = np.zeros((k, 3)); np.add.at(P2, inv, P); P2 /= cnt
    N2 = np.zeros((k, 3)); np.add.at(N2, inv, N); N2 /= np.maximum(np.linalg.norm(N2, axis=1, keepdims=True), 1e-9)
    J = inv[I]; J = J[(J[:, 0] != J[:, 1]) & (J[:, 1] != J[:, 2]) & (J[:, 0] != J[:, 2])]
    if len(J): _, first = np.unique(np.sort(J, 1), axis=0, return_index=True); J = J[np.sort(first)]
    used, J2 = np.unique(J.reshape(-1), return_inverse=True)
    return P2[used], N2[used], J2.reshape(-1, 3)

def _bake_colours(pieces_world, h=None):
    """Occlusion for every primitive of a module together. pieces_world: list of (key, mat, P, N, I)."""
    from bake import occlusion
    allP = np.vstack([P for _, _, P, _, _ in pieces_world]); ext = float((allP.max(0) - allP.min(0)).max())
    h = h or max(0.02, ext / 150)
    aos = occlusion([(P, I) for _, _, P, _, I in pieces_world], [(P, N) for _, _, P, N, _ in pieces_world], h=h, reach=min(2.5, max(0.35, ext * 0.08)), rays=32)
    out = {}
    for (key, mat, P, N, I), ao in zip(pieces_world, aos):
        k = np.clip(ao, 0, 1) ** 1.2; up = np.clip(N[:, 1], -1, 1) * 0.5 + 0.5
        emissive = MATS.get(mat, (0, 0, 0, None))[3] is not None
        low = 0.5 if not emissive else 0.8
        c = (low + (1 - low) * k) * (0.9 + 0.1 * up)
        out[key] = np.repeat(np.clip(c, 0, 1)[:, None], 3, 1)
    return out


class GLB:
    def __init__(self):
        self.bin = bytearray(); self.views, self.accs, self.meshes, self.nodes, self.mats, self.midx, self.roots = [], [], [], [], [], {}, []
        self.extra = {}; self.simplified = []

    def _view(self, data, target):
        while len(self.bin) % 4: self.bin.append(0)
        off = len(self.bin); self.bin.extend(data); self.views.append({"buffer": 0, "byteOffset": off, "byteLength": len(data), "target": target}); return len(self.views) - 1

    def _acc(self, arr, ctype, typ, target, minmax=False, stride=None, normalized=False):
        a = {"bufferView": self._view(arr.tobytes(), target), "componentType": ctype, "count": int(len(arr)), "type": typ}
        if stride: self.views[-1]["byteStride"] = stride
        if normalized: a["normalized"] = True
        if minmax: a["min"] = [float(v) for v in arr.min(0)]; a["max"] = [float(v) for v in arr.max(0)]
        self.accs.append(a); return len(self.accs) - 1

    def material(self, name):
        if name in self.midx: return self.midx[name]
        if name in MATS:
            col, metal, rough, emi, strength, extra = MATS[name]
            d = {"name": name, "pbrMetallicRoughness": {"baseColorFactor": lin(col) + [1], "metallicFactor": metal, "roughnessFactor": rough}}
            if emi:
                d["emissiveFactor"] = lin(emi)
                if strength != 1: d["extensions"] = {"KHR_materials_emissive_strength": {"emissiveStrength": strength}}
        else:
            d = json.loads(json.dumps(self.extra[name]))
        self.mats.append(d); self.midx[name] = len(self.mats) - 1; return self.midx[name]

    def prim(self, P, N, C, I, mat):
        ii = I.astype(np.uint16 if len(P) < 65536 else np.uint32).reshape(-1)
        # normals in signed bytes and colours in unsigned bytes (KHR_mesh_quantization), four bytes a vertex each
        n4 = np.zeros((len(N), 4), np.int8); n4[:, :3] = np.clip(np.round(np.asarray(N) * 127), -127, 127)
        a = {"POSITION": self._acc(P.astype(np.float32), 5126, "VEC3", 34962, True), "NORMAL": self._acc(n4, 5120, "VEC3", 34962, stride=4, normalized=True)}
        if C is not None:
            c4 = np.full((len(C), 4), 255, np.uint8); c4[:, :3] = np.clip(np.round(np.asarray(C)[:, :3] * 255), 0, 255)
            a["COLOR_0"] = self._acc(c4, 5121, "VEC3", 34962, stride=4, normalized=True)
        return {"attributes": a, "indices": self._acc(ii, 5123 if ii.dtype == np.uint16 else 5125, "SCALAR", 34963), "material": self.material(mat)}

    def add_piece(self, name, piece, bake=True, budget=None):
        """A module: root node `name` at the origin; its geometry; its sub-nodes and sockets.
        budget: most triangles for the module; above it the geometry is simplified."""
        flat = []   # (key, mat, P(world in module space), N, I)
        for m, parts in piece.geo.items():
            P, N, I = merge(parts); flat.append(((name, m), m, P, N, I))
        for sub, piv, sp, M in piece.nodes:
            if sp is None: continue
            for m, parts in sp.geo.items():
                P, N, I = merge(parts); flat.append(((sub, m), m, P, N, I))
        tris = sum(len(np.asarray(I).reshape(-1, 3)) for *_, I in flat)
        if budget and flat and tris > budget:
            allP = np.vstack([P for _, _, P, _, _ in flat]); ext = float((allP.max(0) - allP.min(0)).max())
            lo, hi = ext / 4000, ext / 25
            for _ in range(10):
                cell = math.sqrt(lo * hi); t = sum(len(simplify(P, N, I, cell)[2]) for _, _, P, N, I in flat)
                if t > budget: lo = cell
                else: hi = cell
            flat = [f for f in ((k, m, *simplify(P, N, I, hi)) for k, m, P, N, I in flat) if len(f[4])]
            self.simplified.append((name, tris, sum(len(f[4]) for f in flat)))
        cols = _bake_colours(flat) if (bake and flat) else {k: None for k, *_ in flat}
        root = {"name": name, "children": []}; ri = len(self.nodes); self.nodes.append(root)
        prims = [self.prim(P, N, cols[k], I, m) for k, m, P, N, I in flat if k[0] == name]
        if prims: self.meshes.append({"name": name, "primitives": prims}); root["mesh"] = len(self.meshes) - 1
        for sub, piv, sp, M in piece.nodes:
            node = {"name": sub}; ci = len(self.nodes); self.nodes.append(node); root["children"].append(ci)
            if sp is None:
                t = M[:3, 3]; R = M[:3, :3]; s = np.linalg.norm(R, axis=0); Rn = R / s
                q = _quat(Rn); node["translation"] = [float(v) for v in t]
                if not np.allclose(q, [0, 0, 0, 1], atol=1e-6): node["rotation"] = [float(v) for v in q]
                if not np.allclose(s, 1, atol=1e-6): node["scale"] = [float(v) for v in s]
            else:
                node["translation"] = [float(v) for v in piv]
                sp_prims = [self.prim(P - piv, N, cols[k], I, m) for k, m, P, N, I in flat if k[0] == sub]
                if sp_prims: self.meshes.append({"name": sub, "primitives": sp_prims}); node["mesh"] = len(self.meshes) - 1
        if not root["children"]: del root["children"]
        self.roots.append(ri)

    def add_raw(self, src_nodes, root_name, materials):
        """Copies a module from an old file unchanged (animated machinery we keep)."""
        self.extra.update(materials); by = {n["name"]: n for n in src_nodes}

        def put(nm):
            n = by[nm]; node = {"name": nm}; i = len(self.nodes); self.nodes.append(node)
            for k in ("translation", "rotation", "scale"):
                if k in n["node"]: node[k] = n["node"][k]
            if n["prims"]:
                self.meshes.append({"name": nm, "primitives": [self.prim(p["P"], p["N"], p["C"], p["I"], p["mat"]) for p in n["prims"]]}); node["mesh"] = len(self.meshes) - 1
            if n["children"]: node["children"] = [put(c) for c in n["children"]]
            return i
        self.roots.append(put(root_name))

    def write(self, path):
        while len(self.bin) % 4: self.bin.append(0)
        gl = {"asset": {"version": "2.0", "generator": "oli scripts/world_glb.py"}, "extensionsUsed": ["KHR_materials_emissive_strength", "KHR_mesh_quantization"],
              "extensionsRequired": ["KHR_mesh_quantization"], "scene": 0,
              "scenes": [{"name": "Scene", "nodes": self.roots}], "nodes": self.nodes, "materials": self.mats, "meshes": self.meshes, "accessors": self.accs,
              "bufferViews": self.views, "buffers": [{"byteLength": len(self.bin)}]}
        js = json.dumps(gl, separators=(",", ":")).encode()
        while len(js) % 4: js += b" "
        with open(path, "wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(js) + len(self.bin))); f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
            f.write(struct.pack("<II", len(self.bin), 0x004E4942)); f.write(self.bin)
        return 28 + len(js) + len(self.bin)


def _quat(R):
    t = np.trace(R)
    if t > 0:
        s = math.sqrt(t + 1) * 2; return np.array([(R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s, 0.25 * s])
    i = int(np.argmax(np.diag(R)))
    if i == 0:
        s = math.sqrt(1 + R[0, 0] - R[1, 1] - R[2, 2]) * 2; return np.array([0.25 * s, (R[0, 1] + R[1, 0]) / s, (R[0, 2] + R[2, 0]) / s, (R[2, 1] - R[1, 2]) / s])
    if i == 1:
        s = math.sqrt(1 + R[1, 1] - R[0, 0] - R[2, 2]) * 2; return np.array([(R[0, 1] + R[1, 0]) / s, 0.25 * s, (R[1, 2] + R[2, 1]) / s, (R[0, 2] - R[2, 0]) / s])
    s = math.sqrt(1 + R[2, 2] - R[0, 0] - R[1, 1]) * 2; return np.array([(R[0, 2] + R[2, 0]) / s, (R[1, 2] + R[2, 1]) / s, 0.25 * s, (R[1, 0] - R[0, 1]) / s])


# ---------------------------------------------------------------- reading old files (sockets, kept machinery)
def read_old(path):
    d = open(path, "rb").read(); jl = struct.unpack("<I", d[12:16])[0]; j = json.loads(d[20:20 + jl]); b = d[28 + jl:]
    size = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}; dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8, 5122: np.int16, 5120: np.int8}

    def acc(i):
        a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]; off = v.get("byteOffset", 0) + a.get("byteOffset", 0); n = a["count"] * size[a["type"]]
        t = np.dtype(dt[a["componentType"]]); k = size[a["type"]]; st = v.get("byteStride", k * t.itemsize)
        x = np.lib.stride_tricks.as_strided(np.frombuffer(b, t, (len(b) - off) // t.itemsize, off), (a["count"], k), (st, t.itemsize)).copy().reshape(-1)
        if a.get("normalized") and a["componentType"] != 5126: x = np.maximum(x.astype(np.float32) / np.iinfo(t).max, -1)
        return x.reshape(a["count"], -1) if size[a["type"]] > 1 else x
    nodes = []
    for n in j["nodes"]:
        prims = []
        for p in (j["meshes"][n["mesh"]]["primitives"] if "mesh" in n else []):
            A = p["attributes"]
            prims.append({"P": acc(A["POSITION"]).astype(np.float32), "N": acc(A["NORMAL"]).astype(np.float32), "C": acc(A["COLOR_0"]).astype(np.float32) if "COLOR_0" in A else None,
                          "I": acc(p["indices"]).astype(np.int64).reshape(-1, 3), "mat": j["materials"][p["material"]]["name"]})
        nodes.append({"name": n["name"], "node": n, "prims": prims, "children": [j["nodes"][c]["name"] for c in n.get("children", [])]})
    roots = [j["nodes"][i]["name"] for i in j["scenes"][0]["nodes"]]
    return {"nodes": nodes, "roots": roots, "materials": {m["name"]: m for m in j["materials"]}}


def node_matrix(n):
    M = np.eye(4)
    if "rotation" in n:
        x, y, z, w = n["rotation"]; M[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    if "scale" in n: M[:3, :3] = M[:3, :3] @ np.diag(n["scale"])
    M[:3, 3] = n.get("translation", [0, 0, 0]); return M


def sockets_of(old, root, prefixes=("bot_", "rotor_")):
    """Empty nodes under a module whose names start with the prefixes, with their matrices in the module's space."""
    by = {n["name"]: n for n in old["nodes"]}; out = []

    def walk(nm, M):
        n = by[nm]; M2 = M @ node_matrix(n["node"])
        if nm != root and not n["prims"] and nm.startswith(prefixes): out.append((nm, M2))
        for c in n["children"]: walk(c, M2)
    walk(root, np.eye(4)); return [(n, np.linalg.inv(node_matrix(by[root]["node"])) @ M) for n, M in out]
