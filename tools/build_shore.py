"""Find where the shore is rock. Runs after build_water.py. Usage: python tools/build_shore.py <coast.json> <city folder>

coast.json is an Overpass answer (out geom) with natural=coastline, beach, bare_rock and wetland.
Shore that is mapped neither as beach nor as wetland, and that climbs right behind the water, is taken as rock, except at the mouth of a river.
Writes shore.bin: x and z over the size of the city, and the heading of the open water over a turn.
"""
import json, math, sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

STEP = 6
city = Path(sys.argv[2])
meta = json.loads((city / 'city.json').read_text())
WIDTH, DEPTH, COLS, ROWS = meta['width'], meta['depth'], meta['ground']['cols'], meta['ground']['rows']
ground = np.fromfile(city / 'ground.bin', '<i2').reshape(ROWS, COLS) / 10


def local(line):
    return np.array([((p['lon'] - meta['west']) / (meta['east'] - meta['west']) * WIDTH, (meta['north'] - p['lat']) / (meta['north'] - meta['south']) * DEPTH) for p in line])


def walk(line, step):
    """Points at even steps along a line, with the direction there."""
    ends = np.diff(line, axis=0)
    size = np.hypot(*ends.T)
    far = np.concatenate([[0], np.cumsum(size)])
    for s in np.arange(step / 2, far[-1], step):
        i = min(np.searchsorted(far, s, 'right') - 1, len(ends) - 1)
        if size[i] > 0:
            yield line[i] + ends[i] * (s - far[i]) / size[i], ends[i] / size[i]


def height(p):
    col, row = p[0] / WIDTH * COLS - 0.5, p[1] / DEPTH * ROWS - 0.5
    i, j = int(np.clip(col, 0, COLS - 2)), int(np.clip(row, 0, ROWS - 2))
    u, v = np.clip(col - i, 0, 1), np.clip(row - j, 0, 1)
    return (ground[j, i] * (1 - u) + ground[j, i + 1] * u) * (1 - v) + (ground[j + 1, i] * (1 - u) + ground[j + 1, i + 1] * u) * v


lines = {}
for e in json.loads(Path(sys.argv[1]).read_text())['elements']:
    kind = e['tags'].get('natural')
    for part in [e, *e.get('members', [])]:
        run = []
        for p in [*(part.get('geometry') or []), None]:
            if p:
                run.append(p)
            else:
                if len(run) > 1:
                    lines.setdefault(kind, []).append(local(run))
                run = []


def near(kind):
    points = [p for line in lines.get(kind, []) for p, _ in walk(line, 5)]
    tree = cKDTree(points) if points else None
    return lambda p: tree.query(p)[0] if tree else math.inf


beach, wetland, rock = near('beach'), near('wetland'), near('bare_rock')
streams = np.fromfile(city / 'streams.bin', '<u2').reshape(-1, 6) / 65535
wide = streams[streams[:, 4] * 655.35 >= 5]
course = cKDTree(np.concatenate([wide[:, :2], wide[:, 2:4]]) * [WIDTH, DEPTH])
found = []
for line in lines['coastline']:
    for p, ahead in walk(line, STEP):
        if not (60 < p[0] < WIDTH - 60 and 60 < p[1] < DEPTH - 60):
            continue
        # A coastline keeps the land on its left. With z to the south, the water is at (-dz, dx).
        out = np.array([-ahead[1], ahead[0]])
        climbs = max(height(p - out * d) for d in (30, 45, 60)) > 3.5
        if beach(p) < 22 or wetland(p) < 25 or not (climbs or rock(p) < 25):
            continue
        # The terrain is coarser than the map: move to where its own waterline is.
        crossing = [s for s in range(-60, 61, 3) if height(p + out * s) > 0 >= height(p + out * (s + 3))]
        if not crossing:
            continue
        at = p + out * (min(crossing, key=abs) + 1.5)
        if course.query(at)[0] < 36:
            continue
        found.append((at[0] / WIDTH * 65535, at[1] / DEPTH * 65535, (math.atan2(out[1], out[0]) / math.tau % 1) * 65535))
np.round(np.array(found)).astype('<u2').tofile(city / 'shore.bin')
print(len(found), 'points,', round(len(found) * STEP / 1000, 1), 'km of rock out of', round(sum(np.hypot(*np.diff(l, axis=0).T).sum() for l in lines['coastline']) / 1000, 1), 'km of coastline')
