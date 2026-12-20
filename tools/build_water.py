"""Put the shoreline and the rivers where they are. Usage: python tools/build_water.py <coast.json> <water.json> <tci.npy> <city folder>

Runs after build_city.py and before build_landmarks.py and build_shore.py. The elevation model has a point every 28 m and misses
the shoreline by up to 50 m, so this takes it from OpenStreetMap, plus the dry sand that Sentinel-2 saw beyond it at river mouths.
Both JSON files come from Overpass, with "out geom": natural=coastline and beach, and waterway=* and natural=water.

Writes water.webp, whose channels are meters to the sea (red) and to wide rivers and lagoons (green), half a meter per step with 128 at the bank
and land above it, and the sand (blue): 200 where it is dry, 255 where the tide wets it. Writes streams.bin: both ends of each stretch of river over the size of the city,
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
# Follows the woods and then turns west over the flat that the tide leaves wet, as in the Sentinel-2 images of 2025 and 2026.
MOUTHS = {'Rio Tabatinga': [(-45.27637, -23.57842), (-45.27663, -23.57866), (-45.2769, -23.57874), (-45.2772, -23.57878), (-45.2775, -23.5788), (-45.2781, -23.57878)]}
# Wet sand is darker than this in red, from 0 to 255, and sand that stays dry is lighter.
WET = 205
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

at = lambda d, u, v: nd.map_coordinates(d, [v * ROWS - 0.5, u * COLS - 0.5], order=1, mode='nearest')
ways = []
for e in water:
    tags = e.get('tags', {})
    if tags.get('waterway') not in WIDTHS or tags.get('tunnel') == 'yes':
        continue
    for line in runs(e):
        if len(line) < 2:
            continue
        # Rivers stop at the mapped shore, and the sand goes on.
        end = at(land, *(line[-1:] / [WIDTH, DEPTH]).T)[0]
        if tags.get('name') in MOUTHS and end < 60:
            line = np.concatenate([line, [((x - west) / lon_size * WIDTH, (north - y) / lat_size * DEPTH) for x, y in MOUTHS[tags['name']]]])
        elif -5 < end < 40:
            way = line[-1] - line[max(-4, -len(line))]
            out = line[-1] + way / np.hypot(*way) * np.arange(10, 200, 10)[:, None]
            sunk = np.flatnonzero(at(land, *(out / [WIDTH, DEPTH]).T) < 0)
            if len(sunk):
                line = np.concatenate([line, out[:sunk[0] + 3]])
        ways.append((tags, line, NAMED.get(tags.get('name'), WIDTHS[tags['waterway']])))

# The sea goes up the mouth of each river in a funnel, which narrows until the river is all that is left.
coastal = land.copy()
for tags, line, wide in ways:
    path, _ = dense(line)
    over = np.flatnonzero(at(coastal, *(path / [WIDTH, DEPTH]).T) < 0)
    if wide < 5 or not len(over) or over[-1] < len(path) - 1:
        continue
    inland = np.flatnonzero(at(coastal, *(path / [WIDTH, DEPTH]).T) >= 0)
    if not len(inland):
        continue
    path = path[:inland[-1] + 1][::-1]
    up = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(path, axis=0).T))])
    path, half = path[up < 8 * wide], 1.8 * wide * (1 - up[up < 8 * wide] / (8 * wide)) ** 1.3
    i0, j0 = np.maximum(((path.min(0) - 60) / [WIDTH, DEPTH] * [COLS, ROWS]).astype(int), 0)
    i1, j1 = ((path.max(0) + 60) / [WIDTH, DEPTH] * [COLS, ROWS]).astype(int)
    box = np.s_[j0:j1, i0:i1]
    far, who = cKDTree(path).query(np.column_stack([px[box].ravel(), pz[box].ravel()]))
    land[box] = np.minimum(land[box], (far - half[who]).reshape(land[box].shape))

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
flat = main & (nd.gaussian_filter(r, 1) < WET)
print('wet by the tide', round(flat.sum() / max(main.sum(), 1) * 100), '% of it')
sand = np.where(flat, 255, np.where((np.array(beach) > 0) | main, 200, 0)) * (land > 0)
sand = np.where(land > 0, nd.gaussian_filter(sand.astype('f4'), 0.9), 0)
pack = lambda d: np.clip(np.round(128 + d * 2), 0, 255).astype('u1')
Image.fromarray(np.dstack([pack(land), pack(river), sand.astype('u1')])).save(city / 'water.webp', lossless=True, method=4)

gcols, grows = meta['ground']['cols'], meta['ground']['rows']
ground = np.fromfile(city / 'ground.bin', '<i2').reshape(grows, gcols) / 10
gx, gz = np.meshgrid((np.arange(gcols) + 0.5) / gcols, (np.arange(grows) + 0.5) / grows)
d = at(land, gx, gz)
near = abs(d) < 90
ground = np.where(near & (d > 0), np.maximum(ground, np.minimum(0.1 + 0.045 * d, 1.8)), ground)
ground = np.where(near & (d <= 0) & (ground > -0.1), -np.minimum(0.1 + 0.03 * -d, 3), ground)

rows = []
level_at, level = [], []
for tags, line, wide in ways:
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
    dry = at(land, (u[1:] + u[:-1]) / 2, (v[1:] + v[:-1]) / 2) > -16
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
