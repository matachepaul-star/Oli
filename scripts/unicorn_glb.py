"""Oli, unicornul: public/models/hero.glb, built with numpy only (no Blender needed).

    python3 scripts/unicorn_glb.py            # writes public/models/hero.glb
    python3 scripts/unicorn_glb.py --preview  # also writes preview PNGs to shots/

Same conventions as the old hero: glTF axes (Y up), the hero faces -Z, L/R = her own side (left is -X).
Geometry is authored in world space, rest pose, then re-based on the pivot of its node, so every node has
identity rotation, unit scale and its origin at the joint. The animation (src/render/hero.ts) finds the nodes by name.
Colour comes from a few flat materials; COLOR_0 carries a soft baked shade (darker underneath), like the other models.
"""
import json, math, os, struct, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "models", "hero.glb")
SCALE = 0.9  # the design below is drawn a little big; this brings the horn tip to about 1.9 m


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]


# name: (colour, metallic, roughness, emissive colour or None, emissive strength)
MATS = {
    "coat": ("#FFF7F8", 0.0, 0.52, None, 0),        # pearl white, a breath of pink; satin, so the blue sky does not mirror in it
    "muzzle": ("#FFF1F6", 0.0, 0.55, None, 0),      # only a breath of pink, and as matt as the coat, so it never turns blue-grey
    "hoof": ("#F4B844", 0.6, 0.3, None, 0),         # gold
    "hornGlow": ("#FFE9B0", 0.3, 0.25, "#FFD98A", 0.9),
    "eye": ("#2A1A3E", 0.1, 0.12, None, 0),
    "iris": ("#8A63F0", 0.0, 0.15, "#5A3AB0", 0.25),   # violet, lit a little from inside
    "ink": ("#120A1E", 0.0, 0.2, None, 0),
    "shine": ("#FFFFFF", 0.0, 0.3, "#FFFFFF", 1.2),
    "blush": ("#FF9EC7", 0.0, 0.6, None, 0),
    "maneP": ("#FF74B6", 0.0, 0.45, None, 0),       # pink
    "maneO": ("#FFA45E", 0.0, 0.45, None, 0),       # peach
    "maneY": ("#FFD94E", 0.0, 0.45, None, 0),       # butter yellow
    "maneA": ("#4FD8CB", 0.0, 0.45, None, 0),       # aqua
    "maneL": ("#A184FF", 0.0, 0.45, None, 0),       # lilac
}
RAINBOW = ["maneP", "maneO", "maneY", "maneA", "maneL"]


# ---------------------------------------------------------------- surfaces
def rot_to(d):
    """Rotation matrix taking +Y to unit vector d."""
    d = np.asarray(d, float); d = d / np.linalg.norm(d); y = np.array([0, 1.0, 0])
    v = np.cross(y, d); c = float(np.dot(y, d))
    if np.linalg.norm(v) < 1e-9:
        return np.eye(3) if c > 0 else np.diag([1.0, -1.0, -1.0])
    vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + vx + vx @ vx * (1 / (1 + c))


def ellipsoid(c, r, nu=28, nv=18, R=None, squash=None):
    """Ellipsoid centred at c with radii r; R rotates it; squash(y01) optional radius profile along its Y."""
    u = np.linspace(0, 2 * np.pi, nu + 1); v = np.linspace(0, np.pi, nv + 1)
    uu, vv = np.meshgrid(u, v)
    x = np.sin(vv) * np.cos(uu); y = np.cos(vv); z = np.sin(vv) * np.sin(uu)
    if squash is not None:
        k = squash((y + 1) / 2); x = x * k; z = z * k
    P = np.stack([x * r[0], y * r[1], z * r[2]], -1).reshape(-1, 3)
    N = np.stack([x / r[0], y / r[1], z / r[2]], -1).reshape(-1, 3)
    if R is not None:
        P = P @ R.T; N = N @ R.T
    N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    P = P + np.asarray(c, float)
    I = []
    W = nu + 1
    for j in range(nv):
        for i in range(nu):
            a = j * W + i; b = a + W
            if j > 0: I.append((a, a + 1, b))
            if j < nv - 1: I.append((a + 1, b + 1, b))
    return P, N, np.array(I, np.int64)


def tube(pts, radii, n=20, caps=True, twist=None):
    """Smooth tube through points with a radius at each point; caps are half-ellipsoid domes."""
    pts = np.asarray(pts, float); radii = np.asarray(radii, float); m = len(pts)
    T = np.gradient(pts, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    ref = np.array([1.0, 0, 0]) if abs(T[0][0]) < 0.9 else np.array([0, 0, 1.0])
    Nn = np.cross(T[0], ref); Nn /= np.linalg.norm(Nn); frames = []
    for i in range(m):
        if i:
            Nn = Nn - T[i] * np.dot(Nn, T[i]); Nn /= np.linalg.norm(Nn)
        frames.append((Nn.copy(), np.cross(T[i], Nn)))
    ang = np.linspace(0, 2 * np.pi, n + 1)
    P, Nm = [], []
    for i in range(m):
        a, b = frames[i]
        for t in ang:
            rr = radii[i] * (twist(i / (m - 1), t) if twist else 1.0)
            d = np.cos(t) * a + np.sin(t) * b
            P.append(pts[i] + d * rr); Nm.append(d)
    P = np.array(P); Nm = np.array(Nm); I = []
    W = n + 1
    for i in range(m - 1):
        for k in range(n):
            a0 = i * W + k; b0 = a0 + W
            I.append((a0, b0, a0 + 1)); I.append((a0 + 1, b0, b0 + 1))
    parts = [(P, Nm, np.array(I, np.int64))]
    if caps:
        for end, sgn in ((0, -1), (m - 1, 1)):
            R = rot_to(T[end] * sgn); r = radii[end]
            e = ellipsoid(pts[end], (r, r * 0.9, r), nu=n, nv=10, R=R)
            keep = ((e[0] - pts[end]) @ (T[end] * sgn)) >= -1e-6
            parts.append(_subset(e, keep))
    return merge(parts)


def _subset(mesh, keep):
    P, N, I = mesh; idx = np.full(len(P), -1); idx[keep] = np.arange(keep.sum())
    I2 = idx[I]; I2 = I2[(I2 >= 0).all(1)]
    return P[keep], N[keep], I2


def merge(parts):
    Ps, Ns, Is, off = [], [], [], 0
    for P, N, I in parts:
        Ps.append(P); Ns.append(N); Is.append(I + off); off += len(P)
    return np.vstack(Ps), np.vstack(Ns), np.vstack(Is) if Is else np.zeros((0, 3), np.int64)


# ---------------------------------------------------------------- the rig
class Rig:
    def __init__(self):
        self.nodes = {}  # name -> dict(parent, pivot, geo: {mat: [meshes]})
        self.order = []

    def node(self, name, parent, pivot):
        self.nodes[name] = {"parent": parent, "pivot": np.asarray(pivot, float), "geo": {}}
        self.order.append(name)

    def add(self, name, mat, mesh):
        self.nodes[name]["geo"].setdefault(mat, []).append(mesh)


def build():
    r = Rig()
    r.node("root", None, (0, 0, 0))
    r.node("hips", "root", (0, 0.9, 0))
    # body: barrel with a rounder chest and rump, so it reads as a toy from behind
    zs = np.linspace(-0.5, 0.52, 11); rad = [0.2, 0.29, 0.33, 0.33, 0.31, 0.3, 0.31, 0.33, 0.33, 0.29, 0.19]
    ys = [0.99, 0.975, 0.96, 0.95, 0.94, 0.94, 0.945, 0.955, 0.965, 0.98, 1.0]
    P, N, I = tube([(0, y, z) for y, z in zip(ys, zs)], rad, n=28)
    P = P.copy(); P[:, 0] *= 0.94; N = N.copy(); N[:, 0] /= 0.94; N /= np.linalg.norm(N, axis=1, keepdims=True)
    r.add("hips", "coat", (P, N, I))
    # tail root: a short dock in the coat, the flowing rainbow tail drawn by the game starts at its end
    r.add("hips", "coat", tube([(0, 1.02, 0.46), (0, 1.09, 0.6), (0, 1.09, 0.7)], [0.12, 0.085, 0.055], n=16))
    r.node("tailAnchor", "hips", (0, 1.09, 0.7))

    # neck and head
    r.node("neck", "hips", (0, 1.12, -0.38))
    r.add("neck", "coat", tube([(0, 1.02, -0.36), (0, 1.22, -0.46), (0, 1.42, -0.58)], [0.2, 0.17, 0.15], caps=False))
    r.node("head", "neck", (0, 1.44, -0.6))
    r.add("head", "coat", ellipsoid((0, 1.57, -0.66), (0.25, 0.25, 0.27)))
    r.add("head", "coat", tube([(0, 1.6, -0.62), (0, 1.53, -0.76), (0, 1.48, -0.84)], [0.2, 0.16, 0.13], n=22, caps=False))   # the face runs into the muzzle: no ball on a ball
    r.add("head", "muzzle", ellipsoid((0, 1.47, -0.86), (0.135, 0.112, 0.13)))
    for sx in (-1, 1):
        r.add("head", "blush", ellipsoid((sx * 0.06, 1.43, -1.01), (0.013, 0.008, 0.008), nu=10, nv=6))  # nostril
        # eye: a dark almond, a violet iris low in it, a pupil, a big glint and a small one, three lashes
        ec = np.array((sx * 0.165, 1.6, -0.82)); en = np.array((sx * 0.72, 0.12, -0.69)); en /= np.linalg.norm(en); ER = rot_to(en)
        r.add("head", "eye", ellipsoid(ec, (0.055, 0.078, 0.046), nu=20, nv=14))
        r.add("head", "iris", ellipsoid(ec + en * 0.022 + np.array((0, -0.01, 0)), (0.034, 0.05, 0.03), R=ER, nu=18, nv=12))
        r.add("head", "ink", ellipsoid(ec + en * 0.036 + np.array((0, -0.006, 0)), (0.018, 0.028, 0.02), R=ER, nu=14, nv=10))
        r.add("head", "shine", ellipsoid(ec + en * 0.045 + np.array((sx * 0.004, 0.028, -0.012)), (0.015, 0.015, 0.01), nu=10, nv=6))
        r.add("head", "shine", ellipsoid(ec + en * 0.045 + np.array((-sx * 0.006, -0.026, 0.006)), (0.007, 0.007, 0.005), nu=8, nv=6))
        for k, (dy, dz, out) in enumerate(((0.07, 0.025, 0.05), (0.078, 0.0, 0.055), (0.07, -0.028, 0.05))):
            a = ec + np.array((sx * 0.02, dy, dz)); b = a + np.array((sx * out, 0.03 + 0.005 * k, dz * 0.4))
            r.add("head", "ink", tube([a, (a + b) / 2 + np.array((0, 0.012, 0)), b], [0.008, 0.006, 0.002], n=6))
        r.add("head", "blush", ellipsoid((sx * 0.19, 1.5, -0.83), (0.045, 0.028, 0.04), nu=14, nv=8))
        # ears: soft cones leaning out, pink inside
        base = np.array((sx * 0.13, 1.75, -0.6)); d = np.array((sx * 0.35, 1, 0.1))
        d = d / np.linalg.norm(d)
        r.add("head", "coat", tube([base, base + d * 0.09, base + d * 0.17], [0.065, 0.05, 0.012], n=14))
        r.add("head", "blush", ellipsoid(base + d * 0.085 + np.array((0, 0, -0.035)), (0.03, 0.06, 0.012), R=rot_to(d), nu=12, nv=8))
    # the horn: a twisted golden cone, up and forward from the forehead
    hb = np.array((0, 1.78, -0.76)); hd = np.array((0, math.cos(math.radians(35)), -math.sin(math.radians(35)))); HL = 0.44
    r.node("horn", "head", hb)
    hp = [hb + hd * (HL * k / 12) for k in range(13)]; hr = [0.075 * (1 - k / 12) ** 0.9 + 0.004 for k in range(13)]
    r.add("horn", "hornGlow", tube(hp, hr, n=22, twist=lambda u, t: 1 + 0.16 * math.sin(2 * t - u * 24)))
    r.node("hornTip", "horn", hb + hd * (HL + 0.02))
    # forelock and mane: locks of hair in the five pastel colours, falling to both sides of the neck
    for k, sx in enumerate((-1, 1)):
        base = np.array((sx * 0.04, 1.82, -0.63))
        r.add("head", ["maneP", "maneL"][k], tube([base, base + (sx * 0.05, 0.05, -0.08), base + (sx * 0.1, 0.0, -0.17), base + (sx * 0.12, -0.09, -0.2)], [0.06, 0.05, 0.034, 0.012], n=14))
    def crest(t):
        return np.array((0, 1.8 - 0.6 * t + 0.06 * math.sin(t * math.pi), -0.55 + 0.35 * t))
    r.add("neck", "maneL", tube([crest(t) + (0, -0.03, 0) for t in np.linspace(0.08, 1, 8)], [0.06] * 8, n=12))
    for i, t in enumerate(np.linspace(0, 1, 11)):
        c = crest(t); side = 1 if i % 2 else -1; L = 0.34 - 0.12 * t
        path = [c + (0, 0.03, 0), c + (side * 0.07, 0.02, 0.06), c + (side * 0.15, -0.08 * L / 0.3, 0.11), c + (side * 0.2, -0.22 * L / 0.3, 0.1), c + (side * 0.21, -0.32 * L / 0.3, 0.06)]
        r.add("head" if t < 0.12 else "neck", RAINBOW[i % 5], tube(path, [0.085 - 0.02 * t, 0.078, 0.06, 0.035, 0.012], n=14))
    r.node("maneAnchor", "head", (0, 1.76, -0.5))

    # legs: F = front, B = back (hind); upper leg -> shin -> hoof
    for side, sx in (("L", -1), ("R", 1)):
        for end, z, top, r0, r1 in (("F", -0.3, 0.8, 0.105, 0.072), ("B", 0.33, 0.82, 0.12, 0.078)):
            x = sx * (0.15 if end == "F" else 0.145)
            leg, shin, hoof = f"leg{end}{side}", f"shin{end}{side}", f"hoof{end}{side}"
            r.node(leg, "hips", (x, top, z))
            zk = z + (0.03 if end == "B" else 0)
            r.add(leg, "coat", tube([(x, top + 0.04, z), (x, 0.66, z), (x, 0.47, zk)], [r0, (r0 + r1) / 2, r1], n=18))   # the thigh narrows into the knee, so the joint reads as one leg, not a ball
            r.node(shin, leg, (x, 0.47, zk))
            r.add(shin, "coat", tube([(x, 0.47, zk), (x, 0.3, zk), (x, 0.14, zk - 0.005)], [0.07, 0.072, 0.07], n=16))
            r.node(hoof, shin, (x, 0.14, zk - 0.005))
            # a real hoof: a low golden cup, wider at the ground, under a soft white fetlock that flares over it
            r.add(hoof, "hoof", tube([(x, 0.012, zk - 0.015), (x, 0.06, zk - 0.012), (x, 0.115, zk - 0.008)], [0.098, 0.09, 0.074], n=20, caps=False))
            r.add(hoof, "hoof", ellipsoid((x, 0.012, zk - 0.015), (0.098, 0.012, 0.098), nu=20, nv=6))
            r.add(hoof, "coat", tube([(x, 0.2, zk - 0.005), (x, 0.15, zk - 0.006), (x, 0.11, zk - 0.008)], [0.071, 0.088, 0.096], n=18, caps=False))
    return r


# ---------------------------------------------------------------- export
# what a hidden corner turns to, per material (sRGB): lilac shade on the white coat, a deeper self-colour elsewhere
OCC = {"coat": "#E2D4F2", "muzzle": "#D89AC2", "hoof": "#8A5A2A", "hornGlow": "#C89A50", "blush": "#C86A9E"}


def shade(P, N, ao, mat):
    """Vertex colour (linear): the baked occlusion, tinted, and a touch more light on top."""
    occ = np.array(lin(OCC[mat])) if mat in OCC else np.array(lin(MATS[mat][0])) * 0.45 / np.maximum(np.array(lin(MATS[mat][0])), 1e-3)
    k = np.clip(ao, 0, 1) ** 1.3; up = np.clip(N[:, 1], -1, 1) * 0.5 + 0.5
    if mat == "coat": k = 0.45 + 0.55 * k   # the white coat only takes a soft shade: strong occlusion made the joints show as lilac balls
    top = np.ones(3)
    if mat == "coat":   # pearl white on the back, a breath of lilac-pink on the belly and down the legs
        t = np.clip(0.55 * up + 0.45 * np.clip((P[:, 1] * SCALE - 0.3) / 1.2, 0, 1), 0, 1)[:, None]
        top = np.array(lin("#F2E8FC"))[None] + (1 - np.array(lin("#F2E8FC")))[None] * t
    c = occ[None, :] + (top - occ[None, :]) * k[:, None]
    return np.clip(c * (0.9 + 0.1 * up)[:, None], 0, 1)


def world_pivot(r, name):
    return r.nodes[name]["pivot"]


def export(r, path):
    bin_ = bytearray(); views, accs, meshes, nodes = [], [], [], []
    mat_names = list(MATS.keys()); mat_idx = {m: i for i, m in enumerate(mat_names)}; used = set()

    def view(data, target):
        while len(bin_) % 4: bin_.append(0)
        off = len(bin_); bin_.extend(data); views.append({"buffer": 0, "byteOffset": off, "byteLength": len(data), "target": target})
        return len(views) - 1

    def acc(arr, ctype, typ, target, minmax=False):
        a = {"bufferView": view(arr.tobytes(), target), "componentType": ctype, "count": int(len(arr)), "type": typ}
        if minmax:
            a["min"] = [float(v) for v in arr.min(0)]; a["max"] = [float(v) for v in arr.max(0)]
        accs.append(a); return len(accs) - 1

    from bake import occlusion
    whole = [merge(parts) for name in r.order for parts in r.nodes[name]["geo"].values()]
    aos = iter(occlusion([(P * SCALE, I) for P, N, I in whole], [(P * SCALE, N) for P, N, I in whole]))
    index = {n: i for i, n in enumerate(r.order)}
    for name in r.order:
        nd = r.nodes[name]; piv = nd["pivot"]; par = nd["parent"]
        t = (piv - (r.nodes[par]["pivot"] if par else 0)) * SCALE
        node = {"name": name}
        if np.abs(t).max() > 1e-9: node["translation"] = [float(v) for v in t]
        kids = [index[k] for k in r.order if r.nodes[k]["parent"] == name]
        if kids: node["children"] = kids
        if nd["geo"]:
            prims = []
            for m, parts in nd["geo"].items():
                P, N, I = merge(parts); used.add(m)
                C = shade(P, N, next(aos), m)
                Pl = ((P - piv) * SCALE).astype(np.float32); Nl = N.astype(np.float32)
                ii = I.astype(np.uint16 if len(P) < 65536 else np.uint32).reshape(-1)
                prims.append({"attributes": {"POSITION": acc(Pl, 5126, "VEC3", 34962, True), "NORMAL": acc(Nl, 5126, "VEC3", 34962),
                                             "COLOR_0": acc(C.astype(np.float32), 5126, "VEC3", 34962)},
                              "indices": acc(ii, 5123 if ii.dtype == np.uint16 else 5125, "SCALAR", 34963), "material": mat_idx[m]})
            meshes.append({"name": name, "primitives": prims}); node["mesh"] = len(meshes) - 1
        nodes.append(node)
    mats = []
    for m in mat_names:
        col, metal, rough, emi, strength = MATS[m]
        d = {"name": m, "pbrMetallicRoughness": {"baseColorFactor": lin(col) + [1], "metallicFactor": metal, "roughnessFactor": rough}}
        if emi:
            d["emissiveFactor"] = lin(emi)
            if strength != 1: d["extensions"] = {"KHR_materials_emissive_strength": {"emissiveStrength": strength}}
        mats.append(d)
    gl = {"asset": {"version": "2.0", "generator": "robolt scripts/unicorn_glb.py"}, "extensionsUsed": ["KHR_materials_emissive_strength"],
          "scene": 0, "scenes": [{"name": "Scene", "nodes": [index["root"]]}], "nodes": nodes, "materials": mats, "meshes": meshes,
          "accessors": accs, "bufferViews": views, "buffers": [{"byteLength": len(bin_)}]}
    while len(bin_) % 4: bin_.append(0)
    gl["buffers"][0]["byteLength"] = len(bin_)
    js = json.dumps(gl, separators=(",", ":")).encode()
    while len(js) % 4: js += b" "
    total = 12 + 8 + len(js) + 8 + len(bin_)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(bin_), 0x004E4942)); f.write(bin_)
    return total


# ---------------------------------------------------------------- preview (software raster, rest pose)
def preview(r, out_dir):
    from PIL import Image
    os.makedirs(out_dir, exist_ok=True)
    tris = []
    for name in r.order:
        for m, parts in r.nodes[name]["geo"].items():
            P, N, I = merge(parts); col = np.array([int(MATS[m][0][i:i + 2], 16) for i in (1, 3, 5)], float) / 255
            emi = MATS[m][3] is not None
            tris.append((P * SCALE, N, I, col, emi))

    def render(eye, target, fname, W=520, H=520, fov=40):
        eye = np.array(eye, float); target = np.array(target, float)
        f = target - eye; f /= np.linalg.norm(f); s = np.cross(f, (0, 1, 0)); s /= np.linalg.norm(s); u = np.cross(s, f)
        img = np.zeros((H, W, 3)); img[:] = (0.93, 0.9, 0.98); zb = np.full((H, W), np.inf)
        L = np.array((0.4, 0.8, 0.45)); L /= np.linalg.norm(L); fl = 0.5 * H / math.tan(math.radians(fov / 2))
        for P, N, I, col, emi in tris:
            V = P - eye; x = V @ s; y = V @ u; z = V @ f
            sx = W / 2 + fl * x / z; sy = H / 2 - fl * y / z
            lam = np.clip(N @ L, 0, 1); k = np.ones(len(P)) if emi else 0.45 + 0.55 * lam
            for a, b, c in I:
                xs = np.array([sx[a], sx[b], sx[c]]); ys = np.array([sy[a], sy[b], sy[c]]); zs = np.array([z[a], z[b], z[c]])
                area = (xs[1] - xs[0]) * (ys[2] - ys[0]) - (xs[2] - xs[0]) * (ys[1] - ys[0])
                if abs(area) < 1e-9 or (zs <= 0.05).any(): continue
                x0, x1 = int(max(0, xs.min())), int(min(W - 1, xs.max() + 1)); y0, y1 = int(max(0, ys.min())), int(min(H - 1, ys.max() + 1))
                if x0 > x1 or y0 > y1: continue
                gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
                w0 = ((xs[1] - gx) * (ys[2] - gy) - (xs[2] - gx) * (ys[1] - gy)) / area
                w1 = ((xs[2] - gx) * (ys[0] - gy) - (xs[0] - gx) * (ys[2] - gy)) / area
                w2 = 1 - w0 - w1; inside = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
                if not inside.any(): continue
                zz = w0 * zs[0] + w1 * zs[1] + w2 * zs[2]; kk = w0 * k[a] + w1 * k[b] + w2 * k[c]
                sub = zb[y0:y1 + 1, x0:x1 + 1]; upd = inside & (zz < sub)
                sub[upd] = zz[upd]; img[y0:y1 + 1, x0:x1 + 1][upd] = np.clip(col * kk[upd][:, None], 0, 1)
        Image.fromarray((img * 255).astype(np.uint8)).save(os.path.join(out_dir, fname))

    render((0, 4, 6.3), (0, 1.2, -8), "oli_game_view.png", fov=59, W=640, H=420)
    render((3.2, 1.3, -0.2), (0, 1.0, -0.2), "oli_side.png")
    render((1.6, 1.6, -3.4), (0, 1.15, -0.3), "oli_front.png")
    render((1.4, 1.5, 2.6), (0, 1.1, 0), "oli_back.png")


if __name__ == "__main__":
    rig = build()
    size = export(rig, OUT)
    print(f"wrote {OUT} ({size / 1024:.0f} KB, {len(rig.order)} nodes)")
    if "--preview" in sys.argv:
        preview(rig, os.path.join(ROOT, "shots"))
        print("previews in shots/")
