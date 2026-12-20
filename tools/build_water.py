"""Put the shoreline and the rivers where they are. Usage: python tools/build_water.py <coast.json> <water.json> <tci.npy> <city folder>

Runs after build_city.py and before build_landmarks.py and build_shore.py. The elevation model has a point every 28 m and misses
the shoreline by up to 50 m, so this takes it from OpenStreetMap, plus the dry sand that Sentinel-2 saw beyond it at river mouths.
Both JSON files come from Overpass, with "out geom": natural=coastline and beach, and waterway=* and natural=water.

Writes water.webp, whose channels are meters to the sea (red) and to wide rivers and lagoons (green), half a meter per step with 128 at the bank
and land above it, and the mapped beaches (blue). Writes streams.bin: both ends of each stretch of river over the size of the city,
its width in centimeters, and how far along the river it lies in meters, plus 32768 for canals and ditches.
Writes bridges.bin, with both ends of each bridge and its width in centimeters. Fits ground.bin to both, and drops from buildings.bin
the footprints that stand in water, which are boats.
"""
import json, math, sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.spatial import cKDTree

from places import utm

WIDTHS = {'river': 8, 'canal': 5, 'stream': 2.6, 'drain': 2, 'ditch': 1.6}
NAMED = {'Rio Juqueriquerê': 26, 'Rio Camburu': 14, 'Rio Tabatinga': 10, 'Rio Mocooca': 9, 'Rio Santo Antônio': 12, 'Rio Guaxinduba': 10, 'Rio Cocanha': 8, 'Riacho do Ipiranga': 5.5}
DUG = 32768
DECKS = {'trunk': 13, 'primary': 12, 'secondary': 11, 'tertiary': 10, 'residential': 8.5, 'unclassified': 7.5, 'service': 6, 'footway': 2.5, 'path': 2, 'cycleway': 3, 'pedestrian': 4, 'trunk_link': 8, 'motorway': 13}
# A photo of 2005 shows this one leaving along the rocks at the east end of the beach.
MOUTHS = {'Rio Tabatinga': [(-45.27651, -23.57862), (-45.27699, -23.57905), (-45.27746, -23.5794), (-45.27793, -23.57959)]}
COLS, ROWS = 4096, 2920
coast, water = (json.loads(Path(p).read_text())['elements'] for p in sys.argv[1:3])
city = Path(sys.argv[4])
meta = json.loads((city / 'city.json').read_text())
west, north, WIDTH, DEPTH = meta['west'], meta['north'], meta['width'], meta['depth']
lon_size, lat_size = meta['east'] - west, north - meta['south']


def runs(element):
    """Overpass leaves gaps, as nulls, where a way goes out of the box asked for."""
    for g in [element['geometry']] if 'geometry' in element else [m['geometry'] for m in element.get('members', []) if 'geometry' in m]:
        run = []
        for p in g + [None]:
            if p:
                run.append(((p['lon'] - west) / lon_size * WIDTH, (north - p['lat']) / lat_size * DEPTH))
            elif run:
                yield np.array(run)
                run = []


def rings(element):
    # The bank of a long river comes as several ways, to be joined end to end.
    loose = [l for l in runs(element) if len(l) > 1]
    while loose:
        ring = loose.pop()
        while np.hypot(*(ring[0] - ring[-1])) > 1:
            k = next((k for k, l in enumerate(loose) if min(np.hypot(*(l[0] - ring[-1])), np.hypot(*(l[-1] - ring[-1]))) < 1), None)
            if k is None:
                break
            l = loose.pop(k)
            ring = np.concatenate([ring, l if np.hypot(*(l[0] - ring[-1])) < 1 else l[::-1]])
        else:
            yield ring


def dense(line, step=2.0):
    ends = np.diff(line, axis=0)
    size = np.hypot(*ends.T)
    line, ends, size = line[:-1][size > 0], ends[size > 0], size[size > 0]
    count = np.maximum(1, np.ceil(size / step)).astype(int)
    which = np.repeat(np.arange(len(size)), count)
    part = (np.arange(len(which)) - np.repeat(np.cumsum(count) - count, count) + 0.5) / count[which]
    return line[which] + ends[which] * part[:, None], (ends / size[:, None])[which]


px, pz = np.meshgrid((np.arange(COLS) + 0.5) / COLS * WIDTH, (np.arange(ROWS) + 0.5) / ROWS * DEPTH)


def signed(lines, inside, reach=80):
    """Meters to the nearest line, positive to its left as seen on the map, which is where OpenStreetMap puts the land."""
    points, along = map(np.concatenate, zip(*(dense(l) for l in lines)))
    mark = np.zeros((ROWS, COLS), bool)
    mark[np.clip((points[:, 1] / DEPTH * ROWS).astype(int), 0, ROWS - 1), np.clip((points[:, 0] / WIDTH * COLS).astype(int), 0, COLS - 1)] = True
    close = nd.distance_transform_edt(~mark) * WIDTH / COLS < reach
    far, at = cKDTree(points).query(np.column_stack([px[close], pz[close]]), workers=-1)
    gap = np.column_stack([px[close], pz[close]]) - points[at]
    left = gap[:, 0] * along[at, 1] - gap[:, 1] * along[at, 0] > 0
    out = np.where(inside, 99.0, -99.0)
    # Right at a corner the side is ambiguous, and beyond a pixel the filled map knows better.
    out[close] = far * np.where(far < 8, np.where(left, 1, -1), np.where(inside[close], 1, -1))
    return out


lines = [r for e in coast if e.get('tags', {}).get('natural') == 'coastline' for r in runs(e) if len(r) > 1]
wall = Image.new('L', (COLS, ROWS))
pen = ImageDraw.Draw(wall)
for l in lines:
    pen.line([(x / WIDTH * COLS, z / DEPTH * ROWS) for x, z in l], fill=1)
parts, _ = nd.label(np.array(wall) == 0)
sea = parts == parts[ROWS // 2, COLS - 2]
land = signed(lines, ~sea)

lon, lat = west + px / WIDTH * lon_size, north - pz / DEPTH * lat_size
x, y = utm(lon, lat)
tci = np.load(sys.argv[3]).astype('f4')
r, g, b = (nd.map_coordinates(tci[..., i], [(7397000 - y) / 10 - 0.5, (x - 440000) / 10 - 0.5], order=1, mode='nearest') for i in range(3))
sand = (r > b * 1.12) & (r > 95) & (land < 6) & (land > -130)
sand = nd.binary_opening(sand, iterations=2)
blobs, count = nd.label(sand | (land >= 6))
main = np.isin(blobs, np.unique(blobs[(land >= 6) & (land < 20)])) & sand
sizes = nd.sum(main, nd.label(main)[0], range(1, nd.label(main)[1] + 1))
main &= np.isin(nd.label(main)[0], 1 + np.flatnonzero(sizes > 25))
grown = nd.gaussian_filter((main | (land > 0)).astype('f4'), 1.0)
land = np.where(nd.binary_dilation(main, iterations=3), np.maximum(land, (grown - 0.5) * 22), land)
print('sand beyond the mapped shore', round(main.sum() * WIDTH / COLS * DEPTH / ROWS / 1e4, 1), 'ha')

pools = [l for e in water if e.get('tags', {}).get('natural') == 'water' and e['tags'].get('water') != 'reservoir' for l in rings(e)]
fill = Image.new('L', (COLS, ROWS))
pen = ImageDraw.Draw(fill)
banks = []
for l in pools:
    pen.polygon([(x / WIDTH * COLS, z / DEPTH * ROWS) for x, z in l], fill=1)
    area = np.sum(l[:-1, 0] * l[1:, 1] - l[1:, 0] * l[:-1, 1])
    banks.append(l if area > 0 else l[::-1])
river = signed(banks, np.array(fill) == 0)

beach = Image.new('L', (COLS, ROWS))
pen = ImageDraw.Draw(beach)
for e in coast:
    if e.get('tags', {}).get('natural') == 'beach':
        for l in runs(e):
            if len(l) > 3:
                pen.polygon([(x / WIDTH * COLS, z / DEPTH * ROWS) for x, z in l], fill=255)
pack = lambda d: np.clip(np.round(128 + d * 2), 0, 255).astype('u1')
Image.fromarray(np.dstack([pack(land), pack(river), (np.maximum(np.array(beach), main * 255) * (land > 0)).astype('u1')])).save(city / 'water.webp', lossless=True, method=4)

gcols, grows = meta['ground']['cols'], meta['ground']['rows']
ground = np.fromfile(city / 'ground.bin', '<i2').reshape(grows, gcols) / 10
gx, gz = np.meshgrid((np.arange(gcols) + 0.5) / gcols, (np.arange(grows) + 0.5) / grows)
at = lambda d, u, v: nd.map_coordinates(d, [v * ROWS - 0.5, u * COLS - 0.5], order=1, mode='nearest')
d = at(land, gx, gz)
near = abs(d) < 90
ground = np.where(near & (d > 0), np.maximum(ground, np.minimum(0.1 + 0.045 * d, 1.8)), ground)
ground = np.where(near & (d <= 0) & (ground > -0.1), -np.minimum(0.1 + 0.03 * -d, 3), ground)

ways = [(e['tags'], l) for e in water if e.get('tags', {}).get('waterway') in WIDTHS and e['tags'].get('tunnel') != 'yes' for l in runs(e) if len(l) > 1]
rows = []
level_at, level = [], []
for tags, line in ways:
    # Rivers stop at the mapped shore, and the sand goes on.
    if tags.get('name') in MOUTHS and at(land, *(line[-1:] / [WIDTH, DEPTH]).T)[0] < 60:
        line = np.concatenate([line, [((x - west) / lon_size * WIDTH, (north - y) / lat_size * DEPTH) for x, y in MOUTHS[tags['name']]]])
    elif 0 < at(land, *(line[-1:] / [WIDTH, DEPTH]).T)[0] < 40:
        way = line[-1] - line[max(-4, -len(line))]
        out = line[-1] + way / np.hypot(*way) * np.arange(10, 200, 10)[:, None]
        sunk = np.flatnonzero(at(land, *(out / [WIDTH, DEPTH]).T) < 0)
        if len(sunk):
            line = np.concatenate([line, out[:sunk[0] + 1]])
    size = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line, axis=0).T))])
    if size[-1] < 4:
        continue
    s = np.linspace(0, size[-1], max(2, math.ceil(size[-1] / 14) + 1))
    p = np.column_stack([np.interp(s, size, line[:, 0]), np.interp(s, size, line[:, 1])])
    u, v = p[:, 0] / WIDTH, p[:, 1] / DEPTH
    ok = (u > 0) & (u < 1) & (v > 0) & (v < 1)
    h = nd.map_coordinates(ground, [v * grows - 0.5, u * gcols - 0.5], order=1, mode='nearest')
    # Water never climbs, and OpenStreetMap draws rivers downstream.
    h = np.maximum(np.minimum.accumulate(nd.gaussian_filter1d(h, 3, mode='nearest')), 0.35)
    wide = NAMED.get(tags.get('name'), WIDTHS[tags['waterway']])
    dry = at(land, (u[1:] + u[:-1]) / 2, (v[1:] + v[:-1]) / 2) > -4
    # Where the banks are mapped, water.webp draws the river.
    dry &= at(river, (u[1:] + u[:-1]) / 2, (v[1:] + v[:-1]) / 2) > -1
    for i in range(len(p) - 1):
        if ok[i] and ok[i + 1] and dry[i]:
            rows.append((u[i] * 65535, v[i] * 65535, u[i + 1] * 65535, v[i + 1] * 65535, wide * 100, s[i] % 30000 + DUG * (tags['waterway'] in ('canal', 'drain', 'ditch'))))
    low = ok & (h < 60) & (at(land, u, v) > 3)
    level_at.append(p[low])
    level.append(h[low])
level_at, level = np.concatenate(level_at), np.concatenate(level)
far, who = cKDTree(level_at).query(np.column_stack([gx.ravel() * WIDTH, gz.ravel() * DEPTH]), distance_upper_bound=60)
far, who = far.reshape(ground.shape), who.reshape(ground.shape)
hit = np.isfinite(far) & (d > 3)
ground[hit] = np.minimum(ground[hit], level[who[hit]] + 0.15 + np.maximum(far[hit] - 24, 0) * 0.3)
wet = at(river, gx, gz)
ground = np.where((wet < 0) & (d > 0) & (ground < 12), np.minimum(ground, 0.3), ground)
np.round(np.array(rows)).astype('<u2').tofile(city / 'streams.bin')

decks = []
for e in water:
    tags = e.get('tags', {})
    if tags.get('bridge') and tags.get('highway') in DECKS:
        for l in runs(e):
            # Long viaducts follow the road already. What is wanted here is the crossing of a river.
            if len(l) > 1 and np.hypot(*(l[-1] - l[0])) < 120 and (l > 0).all() and (l < [WIDTH, DEPTH]).all():
                decks.append((*(l[0] / [WIDTH, DEPTH] * 65535), *(l[-1] / [WIDTH, DEPTH] * 65535), DECKS[tags['highway']] * 100, 0))
np.round(np.array(decks)).astype('<u2').tofile(city / 'bridges.bin')

table = np.fromfile(city / 'buildings.bin', '<u2').reshape(-1, 8)
u, v = table[:, 0] / 65535, table[:, 1] / 65535
afloat = (at(land, u, v) < -2) | (at(river, u, v) < -2)
# A house by the water lifts the four points of ground around it.
gi, gj = np.clip(np.floor(u[~afloat] * gcols - 0.5).astype(int), 0, gcols - 2), np.clip(np.floor(v[~afloat] * grows - 0.5).astype(int), 0, grows - 2)
for a in (0, 1):
    for b in (0, 1):
        ground[gj + b, gi + a] = np.maximum(ground[gj + b, gi + a], 0.5)
np.round(ground * 10).astype('<i2').tofile(city / 'ground.bin')
table[~afloat].tofile(city / 'buildings.bin')
meta['buildings'], meta['streams'], meta['bridges'] = int((~afloat).sum()), len(rows), len(decks)
(city / 'city.json').write_text(json.dumps(meta, indent=2) + '\n')
h = nd.map_coordinates(ground, [v[~afloat] * grows - 0.5, u[~afloat] * gcols - 0.5], order=1)
print(len(rows), 'stretches of river,', int(afloat.sum()), 'footprints in water dropped,', int((h < 0.3).sum()), 'buildings still at sea level')
