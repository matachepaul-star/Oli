"""Baked ambient occlusion for the numpy-built models (unicorn_glb.py, shadow_glb.py).

The whole model, in rest pose, is voxelised (surface, then filled), and every vertex casts rays over its hemisphere
through the grid. Corners, the underside of the neck, the gaps between tufts and where legs meet the body come out
darker, which is what gives the Blender-made models their moulded depth. The result, 0 = fully hidden .. 1 = open sky,
goes into COLOR_0 together with each material's own tint.
"""
import math
import numpy as np
from scipy import ndimage


def _fib(n):
    i = np.arange(n) + 0.5; phi = np.arccos(1 - 2 * i / n); th = math.pi * (1 + 5 ** 0.5) * i
    return np.stack([np.cos(th) * np.sin(phi), np.cos(phi), np.sin(th) * np.sin(phi)], 1)


def voxelise(meshes, h):
    """meshes: list of (P, I) in world space. Returns (solid grid, origin)."""
    allP = np.vstack([P for P, _ in meshes]); lo = allP.min(0) - 0.45; hi = allP.max(0) + 0.45
    shape = np.ceil((hi - lo) / h).astype(int) + 1; grid = np.zeros(shape, bool)
    for P, I in meshes:
        if not len(I): continue
        A, B, C = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]
        edge = np.maximum.reduce([np.linalg.norm(B - A, axis=1), np.linalg.norm(C - B, axis=1), np.linalg.norm(A - C, axis=1)])
        k = np.clip(np.ceil(edge / (h * 0.6)).astype(int), 1, 400)
        for kk in np.unique(k):
            sel = k == kk; a, b, c = A[sel], B[sel], C[sel]
            u, v = np.meshgrid(np.arange(kk + 1), np.arange(kk + 1)); m = (u + v) <= kk; u = u[m] / kk; v = v[m] / kk
            pts = a[:, None] + (b - a)[:, None] * u[None, :, None] + (c - a)[:, None] * v[None, :, None]
            idx = np.floor((pts.reshape(-1, 3) - lo) / h).astype(int)
            grid[idx[:, 0], idx[:, 1], idx[:, 2]] = True
    grid = ndimage.binary_fill_holes(grid)
    return grid, lo


def occlusion(meshes, targets, h=0.02, reach=0.42, rays=48):
    """AO for the vertices of `targets` (list of (P, N)), against everything in `meshes`. Returns a list of arrays in 0..1."""
    grid, lo = voxelise(meshes, h); D = _fib(rays); steps = np.geomspace(2.2 * h, reach, 14)
    fall = 1 - (steps / reach) ** 0.6   # a hit close by hides more of the sky than a far one
    shape = np.array(grid.shape); out = []
    for P, N in targets:
        ao = np.ones(len(P))
        for s in range(0, len(P), 1500):
            p = P[s:s + 1500]; n = N[s:s + 1500]
            cos = n @ D.T; w = np.clip(cos, 0, None); w[cos < 0.08] = 0          # (v, d)
            start = p + n * 1.6 * h
            q = start[:, None, None, :] + D[None, :, None, :] * steps[None, None, :, None]   # (v, d, s, 3)
            idx = np.floor((q - lo) / h).astype(int); ok = ((idx >= 0) & (idx < shape)).all(-1)
            idx = np.where(ok[..., None], idx, 0); hit = grid[idx[..., 0], idx[..., 1], idx[..., 2]] & ok
            first = np.where(hit.any(-1), hit.argmax(-1), -1)                      # nearest hit along each ray
            occ = np.where(first >= 0, fall[np.clip(first, 0, None)], 0)
            ao[s:s + 1500] = 1 - (occ * w).sum(1) / np.maximum(w.sum(1), 1e-6)
        out.append(np.clip(ao, 0, 1))
    return out
