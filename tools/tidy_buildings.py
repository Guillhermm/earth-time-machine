"""Keep buildings off the streets, out of the rivers and out of each other. Usage: python tools/tidy_buildings.py <city folder>

Runs last, after build_monuments.py, as often as wanted. The footprints come from several sources and the street widths are
estimated by kind, so some footprints reach into the drawn pavement, sit in a river, or cover a neighbor from another source.
A street is drawn with a sidewalk on each side, so the street here is the pavement and both sidewalks. One that grazes it by up to
half a meter stays; one that reaches into the sidewalk, or up to 1.5 m past it, has its front cut back to the sidewalk, or is pushed back
off it when cutting would leave too little of it; one that reaches further in, or into
a river, is left out; of two that overlap, the smaller is left out. The rows on the Tabatinga headland, set after photos, and the
mapped houses of Costa Verde are cut back or pushed off the street like the rest, but never left out, and what covers them gives way.
"""
import json, sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

GRAZE, IN_RIVER, OVERLAP, SPARE = 1.5, 0.3, 0.5, 0.3
# A cut front leaves at least this much of the side it shortens, in meters and as a share.
LEAST, SHARE = 4.0, 0.6
# The sidewalk the road shader adds on each side near the camera: walk * 3.6 across both.
SIDEWALK = 1.8
# Styles in the high bits of column 6, as build_landmarks.py and build_tabatinga.py write them.
STYLE, KEPT = 4096, (1, 4)

city = Path(sys.argv[1])
meta = json.loads((city / 'city.json').read_text())
WIDTH, DEPTH = meta['width'], meta['depth']
table = np.fromfile(city / 'buildings.bin', '<u2').reshape(-1, 8).copy()


def frame(t):
    x, z = t[:, 0] / 65535 * WIDTH, t[:, 1] / 65535 * DEPTH
    w, d, turn = t[:, 2] / 100, t[:, 3] / 100, t[:, 4] / 65535 * np.pi
    return x, z, w, d, np.cos(turn), np.sin(turn)


def samples(name):
    """Points every meter along each stretch of a file of ways, with the half width there."""
    r = np.fromfile(city / name, '<u2').reshape(-1, 6).astype('f8')
    ax, az, bx, bz = r[:, 0] / 65535 * WIDTH, r[:, 1] / 65535 * DEPTH, r[:, 2] / 65535 * WIDTH, r[:, 3] / 65535 * DEPTH
    n = np.maximum(1, np.ceil(np.hypot(bx - ax, bz - az))).astype(int)
    k = np.repeat(np.arange(len(r)), n + 1)
    f = np.concatenate([np.linspace(0, 1, m + 1) for m in n])
    return np.c_[ax[k] + (bx[k] - ax[k]) * f, az[k] + (bz[k] - az[k]) * f], r[k, 4] / 200


def reach(table, name, margin=0.0):
    """How far each building reaches into the ways of a file, widened by margin on each side, and the way out: the direction from
    the deepest point to its middle."""
    x, z, w, d, c, s = frame(table)
    pts, half = samples(name)
    half = half + margin
    tree = cKDTree(pts)
    depth, away = np.zeros(len(table)), np.zeros((len(table), 2))
    for i, near in enumerate(tree.query_ball_point(np.c_[x, z], np.hypot(w, d) / 2 + half.max() + 0.1)):
        if not near:
            continue
        p = pts[near]
        dx, dz = p[:, 0] - x[i], p[:, 1] - z[i]
        u, v = np.abs(c[i] * dx + s[i] * dz) - w[i] / 2, np.abs(-s[i] * dx + c[i] * dz) - d[i] / 2
        into = half[near] - np.hypot(np.maximum(u, 0), np.maximum(v, 0))
        k = into.argmax()
        if into[k] > 0:
            depth[i] = into[k]
            away[i] = -dx[k], -dz[k]
    return depth, away / np.maximum(np.hypot(*away.T), 1e-9)[:, None]


def tidy(table, push):
    fixed = lambda t: np.isin(t[:, 6] // STYLE, KEPT)
    depth, _ = reach(table, 'streams.bin')
    depth[fixed(table)] = 0
    river = int((depth > IN_RIVER).sum())
    table = table[depth <= IN_RIVER]

    depth, away = reach(table, 'roads.bin', SIDEWALK)
    over = (depth > OVERLAP) & (((depth <= SIDEWALK + GRAZE) & push) | fixed(table))
    # Cut along the side that faces the street most; the front moves back by the cut times how squarely that side faces it.
    x, z, w, d, c, s = frame(table)
    along = np.stack([away[:, 0] * c + away[:, 1] * s, -away[:, 0] * s + away[:, 1] * c], -1)
    on_u = np.abs(along[:, 0]) >= np.abs(along[:, 1])
    toward = np.where(on_u, along[:, 0], along[:, 1])
    cut = (depth + SPARE) / np.maximum(np.abs(toward), 0.3)
    side = np.where(on_u, w, d)
    # A mapped house keeps its back yard, where its pool may be, so it is cut whenever any useful part of it is left.
    trim = over & (side - cut >= np.where(fixed(table), LEAST, np.maximum(LEAST, SHARE * side)))
    shift = np.sign(toward) * cut / 2
    table[trim, 0] = np.clip(np.round(table[trim, 0] + np.where(on_u, c, -s)[trim] * shift[trim] / WIDTH * 65535), 0, 65535)
    table[trim, 1] = np.clip(np.round(table[trim, 1] + np.where(on_u, s, c)[trim] * shift[trim] / DEPTH * 65535), 0, 65535)
    table[trim & on_u, 2] = np.round((w - cut)[trim & on_u] * 100)
    table[trim & ~on_u, 3] = np.round((d - cut)[trim & ~on_u] * 100)
    shove = over & ~trim
    step = (depth[shove] + SPARE)[:, None] * away[shove]
    table[shove, 0] = np.clip(np.round(table[shove, 0] + step[:, 0] / WIDTH * 65535), 0, 65535)
    table[shove, 1] = np.clip(np.round(table[shove, 1] + step[:, 1] / DEPTH * 65535), 0, 65535)
    depth[fixed(table) | trim | shove] = 0
    street = int((depth > OVERLAP).sum())
    table = table[depth <= OVERLAP]

    x, z, w, d, c, s = frame(table)
    pairs = np.array(sorted(cKDTree(np.c_[x, z]).query_pairs(np.hypot(w, d).max())))
    i, j = pairs[:, 0], pairs[:, 1]
    near = np.hypot(x[i] - x[j], z[i] - z[j]) < (np.hypot(w[i], d[i]) + np.hypot(w[j], d[j])) / 2
    i, j = i[near], j[near]

    def corners(k):
        us, vs = np.array([-1, 1, 1, -1]) * (w[k] / 2)[:, None], np.array([-1, -1, 1, 1]) * (d[k] / 2)[:, None]
        return np.stack([x[k][:, None] + c[k][:, None] * us - s[k][:, None] * vs, z[k][:, None] + s[k][:, None] * us + c[k][:, None] * vs], -1)

    # Two rectangles overlap by the least of their overlaps along the four directions of their sides.
    A, B = corners(i), corners(j)
    overlap = np.full(len(i), np.inf)
    for P in (A, B):
        for k in range(2):
            e = P[:, k + 1] - P[:, k]
            n = np.stack([-e[:, 1], e[:, 0]], -1) / np.hypot(*e.T)[:, None]
            pa, pb = np.einsum('nkc,nc->nk', A, n), np.einsum('nkc,nc->nk', B, n)
            overlap = np.minimum(overlap, np.minimum(pa.max(1), pb.max(1)) - np.maximum(pa.min(1), pb.min(1)))
    kept = np.ones(len(table), bool)
    area = np.where(fixed(table), np.inf, w * d)
    for k in np.argsort(-overlap):
        if overlap[k] <= OVERLAP:
            break
        a, b = i[k], j[k]
        if kept[a] and kept[b] and min(area[a], area[b]) < np.inf:
            kept[b if area[b] < area[a] else a] = False
    return table[kept], np.array([river, street, int((~kept).sum()), int(trim.sum()), int(shove.sum())])


# Pushing one back can put it on a neighbor or another street. Pushing again could go back and forth between two streets, so only the
# first round cuts and pushes, except the houses that are never left out, which may move again in any round. After it, what still reaches half a meter into a sidewalk or covers a neighbor is left out, until
# nothing more is.
done = np.zeros(5, int)
start = len(table)
for round in range(8):
    table, counts = tidy(table, round == 0)
    done += counts
    if round and not counts.any():
        break
else:
    raise SystemExit('the buildings did not settle in 8 rounds')
table.astype('<u2').tofile(city / 'buildings.bin')
meta['buildings'] = len(table)
(city / 'city.json').write_text(json.dumps(meta, indent=2) + '\n')
print(f'{done[0]} in rivers, {done[1]} on streets and {done[2]} under a neighbor left out, {done[3]} fronts cut back, {done[4]} pushed back; {len(table)} of {start} left')
