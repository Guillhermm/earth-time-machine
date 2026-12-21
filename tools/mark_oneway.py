"""Mark the one-way stretches in roads.bin. Usage: python tools/mark_oneway.py <roads.json> <city folder>

roads.bin keeps each stretch's width in centimeters; a one-way stretch is stored one centimeter wider, so an odd width means
one way, and the shader paints its middle line white rather than yellow, as Brazilian roads do. build_city.py writes the same
mark; this script puts it on a roads.bin made before it did, without rebuilding the rest. Each stretch is a piece of one way's
edge, so both its ends lie on that way.
"""
import json, math, sys
from pathlib import Path
import numpy as np

WEST, EAST, SOUTH, NORTH = -45.56, -45.24, -23.76, -23.55
MX, MY = 111320 * math.cos(math.radians((SOUTH + NORTH) / 2)), 110760
WIDTH, DEPTH = (EAST - WEST) * MX, (NORTH - SOUTH) * MY
ONE_WAY = ('yes', '1', 'true', '-1')


def one_way(tags):
    return tags.get('oneway') in ONE_WAY or tags.get('junction') in ('roundabout', 'circular')


ways = json.loads(Path(sys.argv[1]).read_text())['elements']
path = Path(sys.argv[2]) / 'roads.bin'
roads = np.fromfile(path, '<u2').reshape(-1, 6)
# Edges of the one-way ways, in the file's own units, by a coarse grid of their ends.
cell = 50
grid = {}
for way in ways:
    if way.get('tags', {}).get('tunnel') == 'yes' or not one_way(way.get('tags', {})):
        continue
    pts = [((p['lon'] - WEST) * MX, (NORTH - p['lat']) * MY) for p in way['geometry']]
    for a, b in zip(pts, pts[1:]):
        for gx in range(int(min(a[0], b[0]) // cell), int(max(a[0], b[0]) // cell) + 1):
            for gz in range(int(min(a[1], b[1]) // cell), int(max(a[1], b[1]) // cell) + 1):
                grid.setdefault((gx, gz), []).append((a, b))


def on(p, edges):
    for a, b in edges:
        dx, dz = b[0] - a[0], b[1] - a[1]
        size = dx * dx + dz * dz
        t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / size)) if size else 0.0
        if math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t) < 0.6:
            return (a, b)
    return None


marked = 0
for r in roads:
    ends = [(r[0] / 65535 * WIDTH, r[1] / 65535 * DEPTH), (r[2] / 65535 * WIDTH, r[3] / 65535 * DEPTH)]
    middle = ((ends[0][0] + ends[1][0]) / 2, (ends[0][1] + ends[1][1]) / 2)
    edges = grid.get((int(middle[0] // cell), int(middle[1] // cell)), [])
    edge = on(ends[0], edges)
    one = edge is not None and on(ends[1], [edge]) is not None
    r[4] = (r[4] // 2) * 2 + (1 if one else 0)
    marked += one
roads.astype('<u2').tofile(path)
print(f'{marked} of {len(roads)} stretches one way')
