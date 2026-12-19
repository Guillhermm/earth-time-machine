"""Build data/city/<id>/ from open data. Usage: python tools/build_city.py <source folder> <output folder>

The source folder holds: dem.npy (Copernicus GLO-30, rows from 23 S, columns from 46 W, 1 arc second),
tci.npy (Sentinel-2 true color, 10 m, UTM 23S, west edge 440000, north edge 7397000),
buildings.json (Microsoft footprints, list of rings), height.npy and presence.npy (Open Buildings 2.5D Temporal,
2023, 2 m, UTM 23S, west edge 442500, north edge 7395700), roads.json (Overpass, out geom),
depth.asc (GMRT GridServer, esriascii) and ghsl/ (GHS-BUILT-S 100 m tiles, R12 C14, unzipped).
"""
import json, math, sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

Image.MAX_IMAGE_PIXELS = None
src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)

WEST, EAST, SOUTH, NORTH = -45.56, -45.24, -23.76, -23.55
COLS, ROWS = 1152, 756
TEX = (3264, 2328)
MX = 111320 * math.cos(math.radians((SOUTH + NORTH) / 2))
MY = 110760
WIDTH, DEPTH = (EAST - WEST) * MX, (NORTH - SOUTH) * MY
YEARS = [1975, 1990, 2000, 2010, 2020]


def grid(cols, rows):
    lon = WEST + (np.arange(cols) + 0.5) / cols * (EAST - WEST)
    lat = NORTH - (np.arange(rows) + 0.5) / rows * (NORTH - SOUTH)
    return np.meshgrid(lon, lat)


def pick(a, row, col, order=1):
    return nd.map_coordinates(a, [row, col], order=order, mode='nearest')


def utm(lon, lat):
    a, f = 6378137.0, 1 / 298.257223563
    e2 = f * (2 - f)
    ep = e2 / (1 - e2)
    p, l = np.radians(lat), np.radians(lon + 45)
    n = a / np.sqrt(1 - e2 * np.sin(p) ** 2)
    t, c, q = np.tan(p) ** 2, ep * np.cos(p) ** 2, l * np.cos(p)
    m = a * ((1 - e2 / 4 - 3 * e2**2 / 64) * p - (3 * e2 / 8 + 3 * e2**2 / 32) * np.sin(2 * p) + 15 * e2**2 / 256 * np.sin(4 * p))
    x = 500000 + 0.9996 * n * (q + (1 - t + c) * q**3 / 6)
    y = 1e7 + 0.9996 * (m + n * np.tan(p) * (q**2 / 2 + (5 - t + 9 * c) * q**4 / 24))
    return x, y


def mollweide(lon, lat):
    p = np.radians(lat)
    t = p.copy()
    for _ in range(30):
        t -= (2 * t + np.sin(2 * t) - np.pi * np.sin(p)) / (2 + 2 * np.cos(2 * t))
    r = 6378137.0
    return 2 * math.sqrt(2) / np.pi * r * np.radians(lon) * np.cos(t), math.sqrt(2) * r * np.sin(t)


lon, lat = grid(COLS, ROWS)
dem = np.load(src / 'dem.npy', mmap_mode='r')[1900:2800, 1500:2800].astype('f4')
surface = pick(dem, (-23 - lat) * 3600 - 0.5 - 1900, (lon + 46) * 3600 - 0.5 - 1500)

# The satellite saw roofs and treetops. On flat ground, opening removes them.
low = nd.grey_opening(surface, size=(9, 9))
low = nd.gaussian_filter(low, 1.5)
flat = np.clip((30 - low) / 20, 0, 1) * np.clip((14 - (surface - low)) / 6, 0, 1)
ground = surface * (1 - flat) + np.minimum(surface, low) * flat

wet = surface <= 0.05
labels, count = nd.label(wet)
sizes = nd.sum(wet, labels, range(1, count + 1))
sea = labels == 1 + int(np.argmax(sizes))
lines = (src / 'depth.asc').read_text().split('\n')
head = {l.split()[0]: float(l.split()[1]) for l in lines[:6]}
rows = [l for l in lines if len(l.split()) > 50]
deep = np.array([[float(v) for v in l.split()] for l in rows], 'f4')
top = head['yllcorner'] + len(deep) * head['cellsize']
bed = pick(np.where(deep < -1000, 0, deep), (top - lat) / head['cellsize'] - 0.5, (lon - head['xllcorner']) / head['cellsize'] - 0.5)
offshore = nd.distance_transform_edt(sea) * 29
ground = np.where(sea, np.minimum(bed, -np.minimum(offshore * 0.01, 4)), np.maximum(ground, 0.3))
np.round(ground * 10).astype('<i2').tofile(out / 'ground.bin')

tlon, tlat = grid(*TEX)
x, y = utm(tlon, tlat)
tci = np.load(src / 'tci.npy').astype('f4')
today = np.stack([pick(tci[..., i], (7397000 - y) / 10 - 0.5, (x - 440000) / 10 - 0.5) for i in range(3)], 2) / 255
today = np.clip(today * 1.75, 0, 1) ** 0.8
Image.fromarray((today * 255).astype('u1')).save(out / 'today.webp', quality=82, method=6)

# Before the city: keep pixels that are forest now, sand along the shore, and grow forest over the rest.
zoom = (TEX[1] / ROWS, TEX[0] / COLS)
tsea = nd.zoom(sea.astype('f4'), zoom, order=1) > 0.5
shore = nd.distance_transform_edt(~tsea) * 10
r, g, b = np.moveaxis(nd.gaussian_filter(today, (1, 1, 0)), 2, 0)
height = nd.zoom(ground, zoom, order=1)
# The Paraibuna reservoir did not exist. The elevation model draws still water perfectly flat.
still = (nd.maximum_filter(surface, 3) - nd.minimum_filter(surface, 3) < 0.01) & ~sea & (surface > 100)
lake = nd.zoom(nd.binary_dilation(still, iterations=3).astype('f4'), zoom, order=1) > 0.3
forest = (g > r * 1.12) & (g > b * 1.05) & (r < 0.24) & ~tsea & ~lake
keep = nd.gaussian_filter(nd.binary_opening(forest, iterations=2).astype('f4'), 1.2)[..., None]
colors = today[forest & (height < 150)]
rng = np.random.default_rng(7)
grain = sum(nd.gaussian_filter(rng.standard_normal(forest.shape), s) * s * w for s, w in ((1, 1), (4, 0.8), (16, 0.6)))
grain = (grain / grain.std())[..., None]
grown = colors.mean(0) + colors.std(0) * 0.55 * grain
before = today * keep + grown * (1 - keep)
sand = (np.clip((45 - shore) / 15, 0, 1) * (height < 6) * (r > 0.3))[..., None]
before = np.where(tsea[..., None], today, before * (1 - sand) + today * sand)
Image.fromarray((np.clip(before, 0, 1) * 255).astype('u1')).save(out / 'before.webp', quality=80, method=6)

gcols, grows = 326, 233
mx, my = mollweide(*grid(gcols, grows))
built = []
for year in YEARS:
    a = np.array(Image.open(next((src / 'ghsl').glob(f'GHS_BUILT_S_E{year}_*.tif')))).astype('f4')
    a[a > 10000] = 0
    # Tile R12 C14 of the 1000 km Mollweide grid.
    built.append(pick(a, (-2000000 - my) / 100 - 0.5, (mx + 5041000) / 100 - 0.5))
built = np.maximum.accumulate(np.array(built), 0)
share = built[:-1] / np.maximum(built[-1], 1)
share[:, built[-1] < 50] = 1
(np.moveaxis(np.clip(share, 0, 1), 0, 2) * 255).astype('u1').tofile(out / 'growth.bin')


def local(p):
    return (p[:, 0] - WEST) * MX, (NORTH - p[:, 1]) * MY


high = np.load(src / 'height.npy', mmap_mode='r')
there = np.load(src / 'presence.npy', mmap_mode='r')


def survey(cx, cz, w, d, turn):
    """Height and share of roof inside a rotated rectangle, from the 2 m rasters."""
    u, v = np.meshgrid(np.linspace(-w / 2, w / 2, max(3, int(w / 2))), np.linspace(-d / 2, d / 2, max(3, int(d / 2))))
    px, pz = cx + u * math.cos(turn) - v * math.sin(turn), cz + u * math.sin(turn) + v * math.cos(turn)
    ux, uy = utm(WEST + px / MX, NORTH - pz / MY)
    row, col = ((7395700 - uy) / 2).astype(int), ((ux - 442500) / 2).astype(int)
    if row.min() < 0 or col.min() < 0 or row.max() >= high.shape[0] or col.max() >= high.shape[1]:
        return 3.2, 1.0, 0.0
    roof = there[row, col] > 0.4
    if not roof.any():
        return 3.2, 0.0, 0.0
    values = high[row, col][roof]
    return float(np.percentile(values, 75)), float(roof.mean()), float(np.percentile(values, 90) - np.percentile(values, 10))


boxes = []
for ring in json.loads((src / 'buildings.json').read_text()):
    px, pz = local(np.array(ring[:-1]))
    ex, ez = np.roll(px, -1) - px, np.roll(pz, -1) - pz
    k = np.hypot(ex, ez).argmax()
    turn = math.atan2(ez[k], ex[k])
    u, v = px * math.cos(turn) + pz * math.sin(turn), -px * math.sin(turn) + pz * math.cos(turn)
    w, d, cu, cv = np.ptp(u), np.ptp(v), (u.max() + u.min()) / 2, (v.max() + v.min()) / 2
    cx, cz = cu * math.cos(turn) - cv * math.sin(turn), cu * math.sin(turn) + cv * math.cos(turn)
    if not (2 < w < 250 and 2 < d < 250 and 0 < cx < WIDTH and 0 < cz < DEPTH):
        continue
    tall, cover, spread = survey(cx, cz, w, d, turn)
    if w * d < 420 or (cover > 0.85 and spread < 4):
        boxes.append((cx, cz, w, d, turn, tall))
        continue
    # A footprint this big and uneven is a block of neighbors merged into one: cut it into lots.
    nu, nv = max(1, round(w / 13)), max(1, round(d / 15))
    for i in range(nu):
        for j in range(nv):
            lu, lv = cu + (i + 0.5 - nu / 2) * w / nu, cv + (j + 0.5 - nv / 2) * d / nv
            at = lu * math.cos(turn) - lv * math.sin(turn), lu * math.sin(turn) + lv * math.cos(turn)
            tall, cover, _ = survey(*at, w / nu, d / nv, turn)
            if cover > 0.35:
                boxes.append((*at, w / nu * 0.94, d / nv * 0.9, turn, tall))
boxes = np.array(boxes)
row, col = boxes[:, 1] / DEPTH * ROWS - 0.5, boxes[:, 0] / WIDTH * COLS - 0.5
g = pick(ground, row, col)
tall = np.clip(boxes[:, 5], 2.8, 60)
# Very high readings on the slopes are trees and cliffs, not towers.
tall = np.where(g > 40, np.minimum(tall, 9), tall)

# Each building gets a year so that the share standing in its 100 m cell follows the GHSL curve.
luck = rng.random(len(boxes))
gr, gc = np.clip((boxes[:, 1] / DEPTH * grows).astype(int), 0, grows - 1), np.clip((boxes[:, 0] / WIDTH * gcols).astype(int), 0, gcols - 1)
curve = np.vstack([share[:, gr, gc], np.ones(len(boxes))])
known = built[-1][gr, gc] >= 50
curve[:, ~known] = np.median(curve[:, known], 1)[:, None]
born = np.empty(len(boxes))
for i in range(len(boxes)):
    born[i] = np.interp(luck[i], np.maximum.accumulate(curve[:, i]) + np.arange(5) * 1e-9, YEARS, left=1970)
table = np.column_stack([boxes[:, 0] / WIDTH * 65535, boxes[:, 1] / DEPTH * 65535, boxes[:, 2] * 100, boxes[:, 3] * 100, (boxes[:, 4] % math.pi) / math.pi * 65535, tall * 100, born, rng.integers(0, 65535, len(boxes))])
np.clip(table, 0, 65535).astype('<u2').tofile(out / 'buildings.bin')

WIDE = {'motorway': 14, 'trunk': 12, 'primary': 11, 'secondary': 10, 'tertiary': 9, 'residential': 7, 'unclassified': 6, 'service': 4}
ways = json.loads((src / 'roads.json').read_text())['elements']


def highway(tags):
    # The bypasses opened in 2023 and 2024, the new climb of the Tamoios in 2022.
    if '097/055' in tags.get('ref', '') or tags.get('name') == 'Rodovia Pelerson Soares Penido':
        return 2023
    return 2022 if '065/099' in tags.get('ref', '') else 0


touching = {}
for way in ways:
    for p in way['geometry']:
        touching[p['lat'], p['lon']] = max(touching.get((p['lat'], p['lon']), 0), highway(way['tags']))


def opened(way, x, z):
    tags = way['tags']
    if highway(tags):
        return highway(tags)
    if tags['highway'].endswith('_link') or (tags['highway'] == 'trunk' and not tags.get('name')):
        return max(touching[p['lat'], p['lon']] for p in way['geometry'])
    # Small roads away from the built area have no date; most serve recent works, so they wait until 2010.
    away = built[-1][min(int(z / DEPTH * grows), grows - 1), min(int(x / WIDTH * gcols), gcols - 1)] < 50
    return 2010 if away and tags['highway'] in ('service', 'residential', 'unclassified') else 0


roads = []
for way in ways:
    if way['tags'].get('tunnel') == 'yes':
        continue
    px, pz = local(np.array([[p['lon'], p['lat']] for p in way['geometry']]))
    wide = WIDE.get(way['tags']['highway'].replace('_link', ''))
    if not wide:
        continue
    for i in range(len(px) - 1):
        n = max(1, int(math.hypot(px[i + 1] - px[i], pz[i + 1] - pz[i]) // 60))
        for j in range(n):
            at = [px[i] + (px[i + 1] - px[i]) * k / n for k in (j, j + 1)], [pz[i] + (pz[i + 1] - pz[i]) * k / n for k in (j, j + 1)]
            if all(0 < v < WIDTH for v in at[0]) and all(0 < v < DEPTH for v in at[1]):
                roads.append((at[0][0] / WIDTH, at[1][0] / DEPTH, at[0][1] / WIDTH, at[1][1] / DEPTH, wide / 655.35, opened(way, at[0][0], at[1][0]) / 65535))
np.round(np.array(roads) * 65535).astype('<u2').tofile(out / 'roads.bin')

meta = {'west': WEST, 'east': EAST, 'south': SOUTH, 'north': NORTH, 'width': round(WIDTH, 1), 'depth': round(DEPTH, 1),
        'ground': {'cols': COLS, 'rows': ROWS}, 'growth': {'cols': gcols, 'rows': grows, 'years': YEARS},
        'buildings': len(boxes), 'roads': len(roads)}
(out / 'city.json').write_text(json.dumps(meta, indent=2) + '\n')
print(meta, 'heights', np.percentile(tall, [50, 95, 99.5, 100]), 'standing', {y: int((born <= y).sum()) for y in YEARS}, 'bed', ground[sea].min(), 'ground at center', g[:3])
