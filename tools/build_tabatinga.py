"""Dress Tabatinga after photos and a drone video of the beach. Usage: python tools/build_tabatinga.py <tabatinga.json> <city folder>

Runs once, right after build_gates.py. tabatinga.json is an Overpass answer (out tags geom) with leisure, building and amenity ways
between -23.58, -45.296 and -23.564, -45.27. Inside Costa Verde:
- mapped houses take the place of the estimated ones, each split into up to four blocks that follow its outline;
- estimated houses that stand on a street, on a pool, on a gate, on the painted wall or inside each other are left out;
- the buildings near the hotel take the tiled style (2) and the rest become white houses of two stories (style 4);
- walls that would cross a house are cut.
Writes pools.json, read like landmarks.json, one model for each mapped pool; lawn.webp, white where there is grass, with its place in
city.json; and palms.bin, two numbers for each coconut palm over the size of the city.
"""
import json, math, sys
from pathlib import Path

import numpy as np
from matplotlib.path import Path as Outline
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.spatial import ConvexHull, cKDTree

TILED, MODERN, STYLE = 2, 4, 4096
ONE_STORY, TWO_STORIES, STEP = 3.5, 6.6, 0.5
HOTEL, TIP = -45.2868, (-45.2931, -23.5744)
SEEN, GREEN = 1980, 2
LAWN = (-45.2960, -23.5655, -45.2720, -23.5760)
city = Path(sys.argv[2])
meta = json.loads((city / 'city.json').read_text())
WIDTH, DEPTH = meta['width'], meta['depth']
SIZE = np.array([WIDTH, DEPTH])
west, north, lon_size, lat_size = meta['west'], meta['north'], meta['east'] - meta['west'], meta['north'] - meta['south']
local = lambda lon, lat: np.array([(lon - west) / lon_size * WIDTH, (north - lat) / lat_size * DEPTH])
rng = np.random.default_rng(45)

ways = [w for w in json.loads(Path(sys.argv[1]).read_text())['elements'] if w['type'] == 'way' and w.get('tags')]


def line_of(way):
    line = np.array([local(p['lon'], p['lat']) for p in way['geometry'] if p])
    return line[:-1] if np.allclose(line[0], line[-1]) else line


shapes = [line_of(w) for w in ways if w['tags'].get('leisure') == 'swimming_pool']
mapped = [line_of(w) for w in ways if w['tags'].get('building') in ('house', 'yes')]
outline = Outline(np.array([local(*q) for q in json.loads((city / 'outlines.json').read_text())['costaVerde']]))
walls = np.fromfile(city / 'walls.bin', '<u2').reshape(-1, 8)
ends = walls[:, :4].reshape(-1, 2, 2) / 65535 * SIZE
painted = ends[walls[:, 4] == GREEN]
roads = np.fromfile(city / 'roads.bin', '<u2').reshape(-1, 6)
streets = roads[:, :4].reshape(-1, 2, 2) / 65535 * SIZE
middle_of = local((LAWN[0] + LAWN[2]) / 2, (LAWN[1] + LAWN[3]) / 2)
here = np.hypot(*(streets.mean(1) - middle_of).T) < 1800
along = lambda pairs, step: np.concatenate([a + (b - a) * np.linspace(0, 1, max(2, int(np.hypot(*(b - a)) / step) + 1))[:, None] for a, b in pairs])
street_points = along(streets[here], 1.0)
street_half = np.concatenate([np.full(max(2, int(np.hypot(*(b - a)) / 1.0) + 1), w) for (a, b), w in zip(streets[here], roads[here, 4] / 200)])
street_tree = cKDTree(street_points)


def corners(row, grow=0.0):
    p = row[:2] / 65535 * SIZE
    a = row[4] / 65535 * math.pi
    u = np.array([math.cos(a), math.sin(a)]) * (row[2] / 200 + grow)
    v = np.array([-math.sin(a), math.cos(a)]) * (row[3] / 200 + grow)
    return np.array([p + u + v, p - u + v, p - u - v, p + u - v])


def blocks_of(line, pools):
    """The largest upright rectangles that fill an outline, in its own direction, up to four."""
    edges = np.roll(line, -1, axis=0) - line
    long = np.hypot(*edges.T)
    turns = np.arctan2(edges[:, 1], edges[:, 0]) % (math.pi / 2)
    fits = [(long * np.maximum(0, np.cos(4 * (turns - t)))).sum() for t in turns]
    a = turns[int(np.argmax(fits))]
    spin = np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]])
    flat = line @ spin.T
    low = flat.min(0)
    cols, rows = np.ceil((flat.max(0) - low) / STEP).astype(int)
    gx, gz = np.meshgrid((np.arange(cols) + 0.5) * STEP + low[0], (np.arange(rows) + 0.5) * STEP + low[1])
    grid = np.column_stack([gx.ravel(), gz.ravel()])
    free = Outline(flat).contains_points(grid)
    for pool in pools:
        free &= cKDTree(along(np.stack([pool, np.roll(pool, -1, axis=0)], 1), 0.5) @ spin.T).query(grid)[0] > 1.2
        free &= ~Outline(pool @ spin.T).contains_points(grid)
    free = free.reshape(rows, cols)
    total, found = free.sum(), []
    while len(found) < 4 and free.sum() > 0.08 * total:
        best, tall = (0, None), np.zeros(cols, int)
        for j in range(rows):
            tall = np.where(free[j], tall + 1, 0)
            for i in range(cols):
                least = 10 ** 6
                for k in range(i, cols):
                    least = min(least, tall[k])
                    if not least:
                        break
                    if least * (k - i + 1) > best[0]:
                        best = (least * (k - i + 1), (i, k + 1, j + 1 - least, j + 1))
        if best[1] is None:
            break
        i, k, t, b = best[1]
        free[t:b, i:k] = False
        wide, deep = (k - i) * STEP, (b - t) * STEP
        if min(wide, deep) >= 2.5 and wide * deep >= 12:
            found.append((np.array([low[0] + (i + k) / 2 * STEP, low[1] + (t + b) / 2 * STEP]) @ spin, wide, deep, a))
        elif best[0] * STEP ** 2 < 12:
            break
    return found


table = np.fromfile(city / 'buildings.bin', '<u2').reshape(-1, 8)
spots = table[:, :2] / 65535 * SIZE
style, tall = table[:, 6] // STYLE, table[:, 5] / 100
inside = outline.contains_points(spots) & (style >= 3)
east = spots[:, 0] >= local(HOTEL, -23.57)[0]
# The concrete block by the hotel is the only tall one there, and keeps its height.
flats, homes = inside & ~east & (tall < 16), inside & east
table[flats, 6] += (TILED - style[flats]) * STYLE
table[flats, 5] = np.clip(tall[flats], 6, 13) * 100
table[homes, 6] += (MODERN - style[homes]) * STYLE
table[homes, 5] = np.where(tall[homes] < 4.5, ONE_STORY, TWO_STORIES) * 100

houses = [l for l in mapped if outline.contains_point(l.mean(0)) and l.mean(0)[0] >= local(HOTEL, -23.57)[0]]
gone, crossed = np.zeros(len(table), bool), 0
for line in houses:
    near = np.flatnonzero(homes & (np.hypot(*(spots - line.mean(0)).T) < 40))
    shape = Outline(line)
    for i in near:
        own = np.stack(np.meshgrid(*[np.linspace(-0.45, 0.45, 7)] * 2), -1).reshape(-1, 2)
        c = corners(table[i])
        points = c[2] + (own[:, :1] + 0.5) * (c[3] - c[2]) + (own[:, 1:] + 0.5) * (c[1] - c[2])
        gone[i] |= shape.contains_points(points).mean() > 0.15
fresh = []
for line in houses:
    pools = [p for p in shapes if np.hypot(*(p.mean(0) - line.mean(0))) < 45]
    luck, year = rng.integers(0, 65536), SEEN + rng.random() * 20
    for k, (p, wide, deep, a) in enumerate(blocks_of(line, pools)):
        height = TWO_STORIES if k == 0 and wide * deep > 60 else ONE_STORY if rng.random() < 0.6 else TWO_STORIES - 0.3
        fresh.append((*(p / SIZE * 65535), wide * 100, deep * 100, (a % math.pi) / math.pi * 65535, (height + 0.04 * k) * 100, MODERN * STYLE + int(year), luck))
fresh = np.round(np.array(fresh)).astype('<u2')

# What is left of the estimate, the larger first. Parts of one house touch, so they share their number, which gives the color and the roof.
order = sorted(np.flatnonzero(homes & ~gone), key=lambda i: -int(table[i, 2]) * int(table[i, 3]))
pool_points = np.concatenate([along(np.stack([p, np.roll(p, -1, axis=0)], 1), 0.5) for p in shapes])
painted_points = along(painted, 0.5)
# Neither does a house stand across a gate.
for gate in json.loads((city / 'gates.json').read_text()):
    if gate['model'] == 'mainGate':
        a, p = math.radians(gate['turn']), local(gate['lon'], gate['lat'])
        out, side = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)])
        painted_points = np.vstack([painted_points, *[p + out * u + side * np.arange(-12.5, 12.6, 0.5)[:, None] for u in range(-9, 10)]])
kept = [corners(r) for r in fresh]
for i in order:
    shape, small = Outline(corners(table[i], 0.4)), Outline(corners(table[i], -0.6))
    d, at = street_tree.query(spots[i], k=60)
    if small.contains_points(street_points[at]).any() or shape.contains_points(pool_points).any() or shape.contains_points(painted_points).any():
        gone[i] = True
        crossed += 1
        continue
    c = corners(table[i], -0.5)
    ring = along(np.stack([c, np.roll(c, -1, axis=0)], 1), 1.0)
    if any(Outline(k).contains_points(ring).any() for k in kept if np.hypot(*(k.mean(0) - spots[i])) < 45):
        gone[i] = True
        crossed += 1
        continue
    kept.append(corners(table[i]))
painted_tree = cKDTree(painted_points)
for i in np.flatnonzero(~homes & (np.hypot(*(spots - middle_of).T) < 1800)):
    if painted_tree.query(spots[i])[0] < 30:
        gone[i] = Outline(corners(table[i], 0.4)).contains_points(painted_points).any()
left = np.flatnonzero(homes & ~gone)
for i in left:
    for j in left[np.hypot(*(spots[left] - spots[i]).T) < 25]:
        if j > i and np.hypot(*(corners(table[i])[:, None] - corners(table[j])[None]).transpose(2, 0, 1)).min() < 1.0:
            table[j, 6:8] = table[i, 6:8]
table = np.vstack([table[~gone], fresh])
table.tofile(city / 'buildings.bin')

near = np.hypot(*(table[:, :2] / 65535 * SIZE - middle_of).T) < 1800
solid = [Outline(corners(r)) for r in table[near]]
solid_at = cKDTree(table[near, :2] / 65535 * SIZE)
through = np.zeros(len(walls), bool)
for k, (a, b) in enumerate(ends):
    if walls[k, 4] == GREEN or np.hypot(*((a + b) / 2 - middle_of)) > 1700:
        continue
    line = a + (b - a) * np.linspace(0, 1, 12)[:, None]
    through[k] = any(solid[i].contains_points(line).any() for i in solid_at.query_ball_point((a + b) / 2, 30))
walls[~through].tofile(city / 'walls.bin')

ground = np.fromfile(city / 'ground.bin', '<i2').reshape(meta['ground']['rows'], meta['ground']['cols']) / 10
height = lambda p: nd.map_coordinates(ground, [[p[1] / DEPTH * ground.shape[0] - 0.5], [p[0] / WIDTH * ground.shape[1] - 0.5]], order=1)[0]
place = lambda p: {'lon': round(west + p[0] / WIDTH * lon_size, 6), 'lat': round(north - p[1] / DEPTH * lat_size, 6)}
flat_list = lambda line: np.round(line, 2).tolist()


def hull(points, by):
    ring = np.concatenate([points + by * np.array([math.cos(a), math.sin(a)]) for a in np.arange(0, 6.28, 0.524)])
    ring = ring[ConvexHull(ring).vertices]
    kept = [ring[0]]
    for p in ring[1:]:
        if np.hypot(*(p - kept[-1])) > 0.9:
            kept.append(p)
    return np.array(kept)


def wound(line):
    """Every outline goes the same way around, which the model counts on."""
    n = np.roll(line, -1, axis=0)
    return line if (line[:, 0] * n[:, 1] - n[:, 0] * line[:, 1]).sum() > 0 else line[::-1]


centers = table[near, :2] / 65535 * SIZE
listed = []
at_tip = [np.hypot(*(l.mean(0) - local(*TIP))) < 25 for l in shapes]
for line, tip in zip(shapes, at_tip):
    if tip:
        continue
    middle = (line.min(0) + line.max(0)) / 2
    deck = wound(hull(line, 1.9))
    away = middle - centers[np.argmin(np.hypot(*(centers - middle).T))]
    away /= max(np.hypot(*away), 0.1)
    side = np.array([-away[1], away[0]])
    edge = max((deck - middle) @ away)
    size = np.ptp(line, axis=0)
    # Small round ones are whirlpools, with no room for chairs.
    chairs = [] if size.max() < 4 else [[*np.round(away * (edge - 0.1) + side * k, 2).tolist(), round(math.atan2(away[1], away[0]), 2)] for k in (-0.7, 0.7)]
    beds = [] if not chairs else flat_list(hull(np.array([middle + np.array(c[:2]) for c in chairs]), 1.5) - middle)
    if beds:
        deck = wound(hull(np.vstack([hull(line, 1.9), np.array(beds) + middle]), 0.05))
    top = max(height(p) for p in [*deck, middle]) - height(middle) + 0.22
    listed.append({'id': f'pool{len(listed) + 1}', 'model': 'pool', **place(middle), 'from': 2001, 'clear': round(float(max(np.hypot(*(deck - middle).T))), 1), 'line': flat_list(wound(line) - middle), 'deck': flat_list(deck - middle), 'chairs': chairs, 'top': round(float(top), 2)})
pools = len(listed)
tip = [l for l, yes in zip(shapes, at_tip) if yes]
middle = np.concatenate(tip).mean(0)
ring = np.concatenate([l + 6.5 * np.array([math.cos(a), math.sin(a)]) for l in tip for a in np.arange(0, 6.28, 0.785)])
deck = ring[ConvexHull(ring).vertices]
# A straight side every few meters is enough for a wall.
side = [deck[0]]
for p in deck[1:]:
    if np.hypot(*(p - side[-1])) > 4:
        side.append(p)
# The deck is level, so it clears the highest ground under it.
top = max(height(p) for p in deck) - height(middle) + 0.5
inland = local(-45.2928, -23.57411) - middle
inland /= np.hypot(*inland)
across = np.array([-inland[1], inland[0]])
tents = [np.round(inland * 10.5 + across * k, 2).tolist() for k in (-3, 3)]
listed.append({'id': 'poolTerrace', 'model': 'poolTerrace', **place(middle), 'from': 2003, 'shapes': [flat_list(wound(l) - middle) for l in tip], 'deck': flat_list(wound(np.array(side)) - middle), 'tents': tents, 'top': round(float(top), 2)})
(city / 'pools.json').write_text('[\n' + ',\n'.join('  ' + json.dumps(l) for l in listed) + '\n]\n')

# Grass covers what is neither street, house, deck nor sand, from the outline down to the beach.
low, high = local(LAWN[0], LAWN[1]), local(LAWN[2], LAWN[3])
cols, rows = 1024, round(1024 * (high[1] - low[1]) / (high[0] - low[0]))
cell = (high - low) / [cols, rows]
to = lambda line: [tuple(p) for p in (line - low) / cell]


def drawn(lines, wide=None):
    image = Image.new('L', (cols, rows))
    pen = ImageDraw.Draw(image)
    for k, l in enumerate(lines):
        pen.polygon(to(l), fill=1) if wide is None else pen.line(to(l), fill=1, width=max(1, round(wide[k] / cell[0])))
    return np.array(image) > 0


water = np.array(Image.open(city / 'water.webp').convert('RGB')).astype('f4')
gx, gz = np.meshgrid((np.arange(cols) + 0.5) * cell[0] + low[0], (np.arange(rows) + 0.5) * cell[1] + low[1])
look = lambda band: nd.map_coordinates(water[..., band], [gz / DEPTH * water.shape[0] - 0.5, gx / WIDTH * water.shape[1] - 0.5], order=1, mode='nearest')
shore, sand = (look(0) - 128) / 2, look(2)
field = drawn([outline.vertices])
near_field = nd.distance_transform_edt(~field) * cell[0]
to_beach = nd.distance_transform_edt(sand < 128) * cell[0]
zone = (field | ((near_field < 140) & (to_beach < 260))) & (sand < 100) & (shore > 8)
zone &= gx < np.interp(gz, *np.array(sorted(map(tuple, np.array([p for s in painted for p in s])[:, ::-1]))).T)
# The headland is mown too, around its rows of flats.
tip_x, tip_z = local(-45.2908, -23.5719)
high_up = nd.map_coordinates(ground, [gz / DEPTH * ground.shape[0] - 0.5, gx / WIDTH * ground.shape[1] - 0.5], order=1) > 5.5
headland = (gx < tip_x) & (gz > tip_z) & high_up
paved = drawn(streets[here], roads[here, 4] / 100 + 3.6)
built = drawn([corners(r, 0.6) for r in table[near]])
decks = drawn([np.array(l['deck']) + local(l['lon'], l['lat']) for l in listed])
lawn = (zone | headland) & ~paved & ~built & ~decks
Image.fromarray((nd.gaussian_filter(lawn.astype('f4'), 0.8) * 255).astype('u1')).save(city / 'lawn.webp', lossless=True)
x0, z0 = low
meta['lawn'] = [round(float(v), 1) for v in (x0, z0, *(high - low))]
meta['buildings'], meta['walls'] = len(table), int((~through).sum())

# Coconut palms: a loose belt where the grass meets the sand, a few on the lawns, some along the streets.
inner = nd.distance_transform_edt(lawn) * cell[0]
to_sand = nd.distance_transform_edt(sand < 100) * cell[0]
to_street = nd.distance_transform_edt(~paved) * cell[0]
open_ground = nd.distance_transform_edt(~(built | decks)) * cell[0]
thick = nd.zoom(rng.random((rows // 24 + 2, cols // 24 + 2)), 24, order=1)[:rows, :cols]
chance = np.where(to_sand < 28, 0.10, np.where(to_street < 5, 0.035, 0.008)) * (0.35 + 1.3 * thick)
chance *= zone & (inner > 1.2) & (open_ground > 4.5)
spots = np.argwhere(rng.random(lawn.shape) < chance)[:, ::-1] + rng.random((1, 2))
spots = rng.permutation(spots * cell + low)
pairs, stands = cKDTree(spots).query_ball_point(spots, 4.0), np.zeros(len(spots), bool)
for i in range(len(spots)):
    stands[i] = not any(stands[j] for j in pairs[i])
np.round(spots[stands] / SIZE * 65535).astype('<u2').tofile(city / 'palms.bin')
meta['palms'] = int(stands.sum())
(city / 'city.json').write_text(json.dumps(meta, indent=2) + '\n')
print(int(flats.sum()), 'tiled,', len(houses), 'mapped houses in', len(fresh), 'blocks,', len(left), 'estimated,', crossed, 'left out,', pools, 'pools,', int(through.sum()), 'walls cut,', round(lawn.sum() * cell.prod() / 1e4), 'ha of grass,', meta['palms'], 'palms')
