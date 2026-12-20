"""Draw the walls and the gates of the gated communities. Usage: python tools/build_gates.py <gated.json> <roads.json> <city folder>

Runs last. gated.json is an Overpass answer (out tags geom) with the private highways, the gates and the residential areas; roads.json
is the one of build_city.py. A community is a mapped condominium, or a group of private streets with at least two gates and 25
buildings. Its outline is the mapped one, or else goes around its streets and houses, which is an estimate. There is wall where it
faces a street, a hedge where it faces woods or fields, and nothing toward the beach.
Writes walls.bin: both ends of each stretch over the size of the city, kind (0 wall, 1 hedge, 2 wall painted green), the year it starts, its height in
centimeters and the number of the community. Writes gates.json, read like landmarks.json. Marks the buildings inside, which have no
shops, and moves those of the two checked communities out of 1975.
"""
import json, math, sys
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.spatial import cKDTree

WALL, HEDGE, GREEN = 0, 1, 2
CELL, MARGIN, STRETCH = 2.0, 140, 7.0
# Landsat shows these two absent in 1975 and present in 2000. The others were not checked, so they stay out of 2000.
CHECKED = {'costaVerde': (-45.2814, -23.5706), 'marVerde': (-45.2954, -23.563)}
SEEN, UNSEEN = 1980, 2001
# People who know Costa Verde tell of a wall painted green, between 2 and 3 m tall, along its east side from the highway to the beach.
PAINTED = {'costaVerde': ((-45.2742, -23.5666), (-45.27672, -23.57535))}
city = Path(sys.argv[3])
meta = json.loads((city / 'city.json').read_text())
WIDTH, DEPTH = meta['width'], meta['depth']
west, north, lon_size, lat_size = meta['west'], meta['north'], meta['east'] - meta['west'], meta['north'] - meta['south']
local = lambda lon, lat: np.array([(lon - west) / lon_size * WIDTH, (north - lat) / lat_size * DEPTH])
elements, roads = (json.loads(Path(p).read_text())['elements'] for p in sys.argv[1:3])
line_of = lambda e: np.array([local(p['lon'], p['lat']) for p in e.get('geometry') or [] if p])
inside = lambda l: len(l) > 1 and (l > 0).all() and (l < [WIDTH, DEPTH]).all()
ON_FOOT = {'footway', 'path', 'steps', 'cycleway', 'track', 'bridleway', 'pedestrian', 'corridor', 'proposed', 'construction'}


def dense(line, step=5.0):
    return np.concatenate([a + (b - a) * np.linspace(0, 1, max(2, int(np.hypot(*(b - a)) / step) + 1))[:, None] for a, b in zip(line[:-1], line[1:])])


closed = {e['id'] for e in elements if e['tags'].get('highway') and e['tags'].get('access') in ('private', 'permit', 'residents')}
private = [l for e in elements if e['id'] in closed and e['tags']['highway'] not in ON_FOOT and inside(l := line_of(e))]
public = [l for e in roads if e['type'] == 'way' and e['id'] not in closed and e.get('tags', {}).get('highway', 'path') not in ON_FOOT and e['tags'].get('access') not in ('private', 'permit', 'residents') and inside(l := line_of(e))]
gates = np.array([local(e['lon'], e['lat']) for e in elements if e['type'] == 'node' and e['tags'].get('barrier')])
table = np.fromfile(city / 'buildings.bin', '<u2').reshape(-1, 8)
houses = table[:, :2] / 65535 * [WIDTH, DEPTH]
water = np.array(Image.open(city / 'water.webp').convert('RGB')).astype('f4')
at = lambda band, p: nd.map_coordinates(water[..., band], [p[:, 1] / DEPTH * water.shape[0] - 0.5, p[:, 0] / WIDTH * water.shape[1] - 0.5], order=1, mode='nearest')
street = cKDTree(np.concatenate([dense(l) for l in public]))

sand_z, sand_x = np.nonzero(water[..., 2] > 128)
beach = cKDTree(np.column_stack([(sand_x + 0.5) / water.shape[1] * WIDTH, (sand_z + 0.5) / water.shape[0] * DEPTH]))

# Private streets that touch belong together.
points = [dense(l) for l in private]
owner = np.repeat(np.arange(len(points)), [len(p) for p in points])
parent = list(range(len(points)))


def root(i):
    while parent[i] != i:
        i = parent[i]
    return i


for a, b in cKDTree(np.concatenate(points)).query_pairs(14):
    parent[root(owner[a])] = root(owner[b])
groups = {}
for i in range(len(points)):
    groups.setdefault(root(i), []).append(i)


def ring_of(lines, own):
    """The outline around the streets of a community and the houses closer to them than to any other street."""
    low = np.concatenate(lines).min(0) - MARGIN
    cols, rows = ((np.concatenate(lines).max(0) + MARGIN - low) / CELL).astype(int)

    def drawn(some, wide):
        image = Image.new('L', (int(cols), int(rows)))
        pen = ImageDraw.Draw(image)
        for l in some:
            pen.line([tuple(p) for p in (l - low) / CELL], fill=1, width=max(1, int(wide / CELL)))
        return np.array(image) > 0

    tree = cKDTree(np.concatenate(own))
    mine = houses[(tree.query(houses)[0] < 60) & (tree.query(houses)[0] < street.query(houses)[0])]
    seeds = drawn(lines, 2)
    cells = ((mine - low) / CELL).astype(int)
    ok = ((cells >= 0) & (cells < [cols, rows])).all(1)
    spots = np.zeros_like(seeds)
    spots[cells[ok, 1], cells[ok, 0]] = True
    away = lambda mask: nd.distance_transform_edt(~mask) * CELL
    full = (away(seeds) < 16) | (away(spots) < 17)
    full = nd.distance_transform_edt(away(full) < 55) * CELL > 55
    full = nd.binary_fill_holes(full | (away(seeds) < 12))
    gx, gz = np.meshgrid((np.arange(cols) + 0.5) * CELL + low[0], (np.arange(rows) + 0.5) * CELL + low[1])
    shore = ((at(0, np.column_stack([gx.ravel(), gz.ravel()])) - 128) / 2).reshape(full.shape)
    full &= (away(drawn(public, 2)) > 8) & (shore > 30)
    parts, _ = nd.label(full)
    touched = np.bincount(parts[seeds & full], minlength=2)
    full = nd.binary_fill_holes(parts == 1 + np.argmax(touched[1:]))
    soft = nd.gaussian_filter(np.pad(full, 12).astype('f4'), 5)
    paths = plt.contour(soft, [0.5]).get_paths()
    plt.close('all')
    best = max((p for path in paths for p in path.to_polygons(closed_only=False)), key=len)
    return (best - 12 + 0.5) * CELL + low


communities = []
named = [(e, l) for e in elements if e['type'] == 'way' and e['tags'].get('landuse') == 'residential' and inside(l := line_of(e))
         and e['tags'].get('residential') in ('condominium', 'apartments')]
for e, l in named:
    communities.append((e['tags'].get('name', '?'), l, UNSEEN))
for members in groups.values():
    lines, own = [private[i] for i in members], [points[i] for i in members]
    tree = cKDTree(np.concatenate(own))
    length = sum(np.hypot(*np.diff(l, axis=0).T).sum() for l in lines)
    around = (tree.query(houses)[0] < 45).sum()
    doors = (tree.query(gates)[0] < 25).sum()
    middle = np.concatenate(own).mean(0)
    if doors < 2 or around < 25 or around / length < 0.03:
        continue
    if any(matplotlib.path.Path(l).contains_point(middle) for _, l in named):
        continue
    name, year = next(((k, SEEN) for k, v in CHECKED.items() if np.hypot(*(local(*v) - middle)) < 250), ('private', UNSEEN))
    communities.append((name, ring_of(lines, own), year))

rows, doors = [], []
half = np.minimum(table[:, 2], table[:, 3]) / 200
house_tree, inner = cKDTree(houses), [l for l in private]
for number, (name, ring, year) in enumerate(communities):
    if np.hypot(*(ring[0] - ring[-1])) > 0.5:
        ring = np.vstack([ring, ring[:1]])
    # A mapped plot often runs down the middle of the street, so the wall steps back to its edge.
    size = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(ring, axis=0).T))])
    s = np.linspace(0, size[-1], int(size[-1] / STRETCH) + 1)
    p = np.column_stack([np.interp(s, size, ring[:, 0]), np.interp(s, size, ring[:, 1])])
    area = matplotlib.path.Path(ring)
    # Where a street goes through the outline there is a way in.
    ways = []
    for l in private + (public if name not in (*CHECKED, 'private') else []):
        d = dense(l, 2.0)
        within = area.contains_points(d)
        for k in np.flatnonzero(within[1:] != within[:-1]):
            along = d[min(k + 4, len(d) - 1)] - d[max(k - 3, 0)]
            if np.hypot(*along) > 1:
                along = along / np.hypot(*along) * (-1 if within[k + 1] else 1)
                ways.append((d[k], along))
    used = np.zeros(len(ways), bool)
    for i, (spot, out) in enumerate(ways):
        if used[i]:
            continue
        pair = [j for j in range(len(ways)) if not used[j] and np.hypot(*(ways[j][0] - spot)) < 18]
        used[pair] = True
        middle = np.mean([ways[j][0] for j in pair], axis=0)
        mapped = np.hypot(*(gates - middle).T) < 45
        if not mapped.any() and any(np.hypot(*(d['spot'] - middle)) < 60 for d in doors):
            continue
        wide = len(pair) > 1 and mapped.any()
        doors.append({'model': 'gatehouse' if wide or mapped.sum() > 1 else 'gate', 'spot': middle, 'out': out, 'from': year, 'known': bool(mapped.any())})
    openings = [(d['spot'], 9.6 if d['model'] == 'gatehouse' else 4.2) for d in doors]
    middles = (p[1:] + p[:-1]) / 2
    shore, sand = (at(0, middles) - 128) / 2, at(2, middles)
    facing = street.query(middles)[0]
    green = np.zeros(len(middles), bool)
    if name in PAINTED:
        start, end = sorted(int(np.argmin(np.hypot(*(middles - local(*q)).T))) for q in PAINTED[name])
        run = np.arange(len(middles))
        green = (run >= start) & (run <= end)
        # The outline closes on itself, so the run may be the other way around.
        if green.sum() > len(middles) / 2:
            green = ~green
    for k, m in enumerate(middles):
        near = house_tree.query_ball_point(m, 12)
        if green[k]:
            if sand[k] > 60 or shore[k] < 12 or any(np.hypot(*(houses[i] - m)) < half[i] * 0.5 for i in near):
                continue
        elif shore[k] < 62 or beach.query(m)[0] < 95 or sand[k] > 60 or any(np.hypot(*(houses[i] - m)) < half[i] + 0.6 for i in near):
            continue
        # The lawns of Costa Verde run open down to the beach.
        if name in PAINTED and not green[k] and beach.query(m)[0] < 230:
            continue
        a, b = p[k], p[k + 1]
        # Cut the stretch at the sides of a gate.
        t = np.linspace(0, 1, 29)
        line = a + (b - a) * t[:, None]
        free = np.all([np.hypot(*(line - spot).T) > room for spot, room in openings], axis=0) if openings else np.ones(29, bool)
        if free.sum() < 5:
            continue
        a, b = line[np.flatnonzero(free)[0]], line[np.flatnonzero(free)[-1]]
        kind = GREEN if green[k] else WALL if facing[k] < 48 or len(near) else HEDGE
        rows.append((*(a / [WIDTH, DEPTH] * 65535), *(b / [WIDTH, DEPTH] * 65535), kind, year, {WALL: 260, HEDGE: 210, GREEN: 250}[kind], number))
    print(name, round(size[-1]), 'm around', len(ways), 'ways in')

np.round(np.array(rows)).astype('<u2').tofile(city / 'walls.bin')
listed = []
for i, d in enumerate(doors):
    lon, lat = west + d['spot'][0] / WIDTH * lon_size, north - d['spot'][1] / DEPTH * lat_size
    listed.append({'id': f'gate{i + 1}', 'model': d['model'], 'lon': round(lon, 6), 'lat': round(lat, 6), 'turn': round(math.degrees(math.atan2(d['out'][1], d['out'][0])), 1), 'from': d['from']})
(city / 'gates.json').write_text('[\n' + ',\n'.join('  ' + json.dumps(d) for d in listed) + '\n]\n')
# Style 3: stands inside a community, so it has no shops.
home = np.any([matplotlib.path.Path(ring).contains_points(houses) for _, ring, _ in communities], axis=0)
for name, ring, year in communities:
    if name in CHECKED:
        early = matplotlib.path.Path(ring).contains_points(houses) & (table[:, 6] < year)
        table[early, 6] = year + table[early, 7] / 65536 * 20
table[home & (table[:, 6] < 4096), 6] += 3 * 4096
gone = np.zeros(len(table), bool)
for d in doors:
    if d['model'] == 'gatehouse':
        gone |= np.hypot(*(houses - d['spot']).T) < 8
table[~gone].tofile(city / 'buildings.bin')
meta['buildings'], meta['walls'] = int((~gone).sum()), len(rows)
(city / 'city.json').write_text(json.dumps(meta, indent=2) + '\n')
print(len(communities), 'communities,', len(rows), 'stretches,', sum(r[4] != HEDGE for r in rows), 'of wall,', sum(r[4] == GREEN for r in rows), 'green,', len(doors), 'gates,', sum(d['known'] for d in doors), 'of them mapped,', int(gone.sum()), 'buildings gone')
