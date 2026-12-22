"""Draw the walls and the gates of the gated communities. Usage: python tools/build_gates.py <gated.json> <roads.json> <city folder>
       python tools/build_gates.py --green <city folder>

Runs last. gated.json is an Overpass answer (out tags geom) with the private highways, the gates and the residential areas; roads.json
is the one of build_city.py. A community is a mapped condominium, or a group of private streets with at least two gates and 25
buildings. Its outline is the mapped one, or else goes around its streets and houses, which is an estimate. There is wall where it
faces a street, a hedge where it faces woods or fields, and nothing toward the beach.
Writes outlines.json, which only build_tabatinga.py reads, and walls.bin: both ends of each stretch over the size of the city, kind (0 wall, 1 hedge, 2 wall painted green), the year it starts, its height in
centimeters and the number of the community. Writes gates.json, read like landmarks.json. Marks the buildings inside, which have no
shops, and moves those of the two checked communities out of 1975.

With --green it only redraws the painted wall after PAINTED: the other rows of walls.bin stay as they are, along with what later scripts
and hand fixes did to them.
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
# People who know Costa Verde tell of a wall painted green, between 2 and 3 m tall, along its east side from the beach to the highway.
# Street photos show it from the beach gate north and at the end of Rua Dezesseis. From there up it is inferred from satellite imagery:
# behind the lots that open to the public streets, along the east side of the trees beside the inner street. The highway end is a guess.
PAINTED = {'costaVerde': [
    (-45.276742, -23.575404), (-45.276374, -23.574789), (-45.276087, -23.574301), (-45.275689, -23.573733), (-45.27544, -23.573256), (-45.275491, -23.573277),
    (-45.274628, -23.571795), (-45.274508, -23.571510), (-45.274279, -23.571228), (-45.274279, -23.570945), (-45.273868, -23.570399), (-45.273868, -23.570071),
    (-45.274470, -23.570052), (-45.274669, -23.569978), (-45.274665, -23.569781), (-45.274583, -23.569429), (-45.274513, -23.569199), (-45.274360, -23.569064),
    (-45.273985, -23.568412), (-45.273784, -23.567995), (-45.273736, -23.567891), (-45.273596, -23.567847), (-45.273542, -23.567675), (-45.273408, -23.567429),
    (-45.273113, -23.567085), (-45.273086, -23.566937), (-45.272925, -23.566827), (-45.272630, -23.566802), (-45.27245, -23.566613), (-45.272511, -23.566123),
    (-45.273491, -23.56619)]}


def painted_rows(path, year, number, size):
    rows = []
    for a, b in zip(path[:-1], path[1:]):
        cuts = np.linspace(0, 1, max(1, round(np.hypot(*(b - a)) / STRETCH)) + 1)[:, None]
        rows.extend((*(q / size * 65535), *(r / size * 65535), GREEN, year, 250, number) for q, r in zip(a + (b - a) * cuts[:-1], a + (b - a) * cuts[1:]))
    return rows


def repaint(city):
    meta = json.loads((city / 'city.json').read_text())
    size = np.array([meta['width'], meta['depth']])
    table = np.fromfile(city / 'walls.bin', '<u2').reshape(-1, 8)
    green = np.flatnonzero(table[:, 4] == GREEN)
    first, last = green[0], green[-1] + 1
    assert last - first == len(green), 'the green rows are expected in one run'
    lonlat = np.array(PAINTED['costaVerde'])
    path = (lonlat - [meta['west'], meta['north']]) / [meta['east'] - meta['west'], meta['south'] - meta['north']] * size
    # The full run moved the first point to the post of the beach gate, so it is kept.
    path[0] = table[first, :2] / 65535 * size
    rows = np.round(np.array(painted_rows(path, table[first, 5], table[first, 7], size))).astype('<u2')
    # A stretch that did not move keeps its bytes, which rounding the same point again could change by one.
    near = (np.abs(rows[:, None, :4].astype(int) - table[None, first:last, :4]) <= 1).all(2)
    rows[near.any(1)] = table[first:last][near.argmax(1)[near.any(1)]]
    np.vstack([table[:first], rows, table[last:]]).tofile(city / 'walls.bin')
    meta['walls'] = len(table) - len(green) + len(rows)
    (city / 'city.json').write_text(json.dumps(meta, indent=2) + '\n')
    print(len(green), 'green stretches before,', len(rows), 'now')


if sys.argv[1] == '--green':
    repaint(Path(sys.argv[2]))
    sys.exit()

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
    return np.concatenate([a + (b - a) * np.linspace(0, 1, max(2, math.ceil(np.hypot(*(b - a)) / step - 0.1) + 1))[:, None] for a, b in zip(line[:-1], line[1:])])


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

rows, doors, outlines = [], [], {}
# The last one is the gate by the beach, squeezed between two streets.
ROOM = {'gatehouse': 9.6, 'mainGate': 10.4, 'gate': 4.2, 'narrowGate': 2.6}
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
        off = np.hypot(*(gates - middle).T)
        mapped = off < 45
        if not mapped.any() and any(np.hypot(*(d['spot'] - middle)) < 60 for d in doors):
            continue
        wide = len(pair) > 1 and mapped.any()
        model = 'gatehouse' if wide or mapped.sum() > 1 else 'gate'
        crossed = middle
        if mapped.any():
            # The gate stands where it is mapped, between its two lanes when it has them.
            first = gates[np.argmin(off)]
            twins = gates[np.hypot(*(gates - first).T) < 16]
            middle = twins.mean(0)
            near = min((dense(l, 1.0) for l in private), key=lambda d: np.hypot(*(d - first).T).min())
            k = np.argmin(np.hypot(*(near - first).T))
            way = near[min(k + 3, len(near) - 1)] - near[max(k - 3, 0)]
            if len(twins) == 2:
                way = np.array([-(twins[1] - twins[0])[1], (twins[1] - twins[0])[0]])
            out = way / np.hypot(*way) * (1 if way @ out > 0 else -1)
        if name in PAINTED and model == 'gatehouse':
            model = 'mainGate'
        elif name in PAINTED:
            model = 'narrowGate'
        doors.append({'model': model, 'spot': middle, 'out': out, 'from': year, 'known': bool(mapped.any()), 'crossed': crossed, 'of': number})
    # The outline bends in, or out, to meet the gates that moved.
    for d in doors:
        if d['of'] != number or np.hypot(*(d['spot'] - d['crossed'])) < 2:
            continue
        side, room = np.array([-d['out'][1], d['out'][0]]), ROOM[d['model']]
        reach = np.abs((p - d['crossed']) @ side)
        cut = (reach < room + 3) & (np.hypot(*(p - d['crossed']).T) < 40)
        if not cut.any() or cut.sum() > len(p) / 2:
            continue
        p = np.roll(p, -int(np.flatnonzero(cut & ~np.roll(cut, 1))[0]), axis=0)
        cut = np.abs((p - d['crossed']) @ side) < room + 3
        cut &= np.hypot(*(p - d['crossed']).T) < 40
        posts = np.array([d['spot'] + side * room, d['spot'] - side * room])
        if np.hypot(*(posts[0] - p[-1])) > np.hypot(*(posts[1] - p[-1])):
            posts = posts[::-1]
        p = dense(np.vstack([p[~cut][-1:], posts, p[~cut]]), STRETCH)
        p = p[np.append(np.hypot(*np.diff(p, axis=0).T) > 0.3, True)]
    outlines[name if name in CHECKED else str(number)] = [[round(west + x / WIDTH * lon_size, 6), round(north - z / DEPTH * lat_size, 6)] for x, z in ring]
    openings = [(d['spot'], ROOM[d['model']]) for d in doors]
    middles = (p[1:] + p[:-1]) / 2
    shore, sand = (at(0, middles) - 128) / 2, at(2, middles)
    facing = street.query(middles)[0]
    replaced = np.zeros(len(middles), bool)
    if name in PAINTED:
        path = np.array([local(*q) for q in PAINTED[name]])
        # It starts at the post of the beach gate.
        for d in doors:
            if d['model'] == 'narrowGate' and np.hypot(*(d['spot'] - path[0])) < 8:
                side = np.array([-d['out'][1], d['out'][0]]) * ROOM['narrowGate']
                path[0] = min((d['spot'] + side, d['spot'] - side), key=lambda q: np.hypot(*(q - path[1])))
        start, end = sorted(int(np.argmin(np.hypot(*(middles - q).T))) for q in (path[0], path[-1]))
        run = np.arange(len(middles))
        replaced = (run >= start) & (run <= end)
        # The outline closes on itself, so the run may be the other way around.
        if replaced.sum() > len(middles) / 2:
            replaced = ~replaced
        rows.extend(painted_rows(path, year, number, [WIDTH, DEPTH]))
    for k, m in enumerate(middles):
        near = house_tree.query_ball_point(m, 12)
        if replaced[k]:
            continue
        if shore[k] < 62 or beach.query(m)[0] < 95 or sand[k] > 60 or any(np.hypot(*(houses[i] - m)) < half[i] + 0.6 for i in near):
            continue
        # The lawns of Costa Verde run open down to the beach.
        if name in PAINTED and beach.query(m)[0] < 230:
            continue
        a, b = p[k], p[k + 1]
        # Cut the stretch at the sides of a gate.
        t = np.linspace(0, 1, 29)
        line = a + (b - a) * t[:, None]
        free = np.all([np.hypot(*(line - spot).T) > room for spot, room in openings], axis=0) if openings else np.ones(29, bool)
        if free.sum() < 5:
            continue
        a, b = line[np.flatnonzero(free)[0]], line[np.flatnonzero(free)[-1]]
        kind = WALL if facing[k] < 48 or len(near) else HEDGE
        rows.append((*(a / [WIDTH, DEPTH] * 65535), *(b / [WIDTH, DEPTH] * 65535), kind, year, {WALL: 260, HEDGE: 210}[kind], number))
    print(name, round(size[-1]), 'm around', len(ways), 'ways in')

np.round(np.array(rows)).astype('<u2').tofile(city / 'walls.bin')
# A gate that is not mapped and has no wall beside it would stand alone in the middle of a street.
posts = cKDTree(np.array(rows)[:, :2] / 65535 * [WIDTH, DEPTH])
doors = [d for d in doors if d['known'] or posts.query(d['spot'])[0] < 30]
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
    if not d['model'].lower().endswith('gate') or d['model'] == 'mainGate':
        gone |= np.hypot(*(houses - d['spot']).T) < 14
table[~gone].tofile(city / 'buildings.bin')
(city / 'outlines.json').write_text(json.dumps(outlines))
meta['buildings'], meta['walls'] = int((~gone).sum()), len(rows)
(city / 'city.json').write_text(json.dumps(meta, indent=2) + '\n')
print(len(communities), 'communities,', len(rows), 'stretches,', sum(r[4] != HEDGE for r in rows), 'of wall,', sum(r[4] == GREEN for r in rows), 'green,', len(doors), 'gates,', sum(d['known'] for d in doors), 'of them mapped,', int(gone.sum()), 'buildings gone')
