"""Put boats on the sea and people on the beaches. Usage: python tools/build_beach.py <tci.npy> <city folder>

Runs after build_shore.py. Boats are the small bright spots that Sentinel-2 saw on the water on 19 July 2026. Umbrellas and people follow
a rule: dry sand of the mapped beaches, more of them close to buildings.

Writes beach.bin, four numbers each: where it is over the size of the city, 4096 times its kind plus a number of its own,
and its heading, 65536 to a turn. Kinds: 0 umbrella, 1 table, 2 standing, 3 sitting, 4 walking, 5 bathing, 6 open motorboat, 7 yacht,
8 fishing boat, 9 motorboat with a cabin, 10 sailboat, 11 inflatable, 12 mooring buoy. The share of each follows a drone video of Tabatinga from January 2026.
"""
import json, sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree

from places import utm

Image.MAX_IMAGE_PIXELS = None
UMBRELLA, TABLE, STANDING, SITTING, WALKING, BATHING, MOTORBOAT, YACHT, FISHING, CRUISER, SAILBOAT, INFLATABLE, BUOY = range(13)
# Surf looks like boats from above. Close to the shore only these waters are calm enough to tell them apart: west, south, east, north.
CALM = [(-45.318, -23.600, -45.255, -23.570), (-45.440, -23.760, -45.330, -23.712)]
VILLAGES = [(-45.3985, -23.6290), (-45.3153, -23.5775)]
tci = np.load(sys.argv[1], mmap_mode='r')
city = Path(sys.argv[2])
meta = json.loads((city / 'city.json').read_text())
west, north, WIDTH, DEPTH = meta['west'], meta['north'], meta['width'], meta['depth']
lon_size, lat_size = meta['east'] - west, north - meta['south']
place = lambda lon, lat: np.array([(lon - west) / lon_size * WIDTH, (north - lat) / lat_size * DEPTH])
rng = np.random.default_rng(19)

water = np.array(Image.open(city / 'water.webp').convert('RGB')).astype('f4')
ROWS, COLS = water.shape[:2]
cell = (DEPTH / ROWS, WIDTH / COLS)
shore = (water[..., 0] - 128) / 2
river = (water[..., 1] - 128) / 2
offshore = nd.distance_transform_edt(shore < 0, sampling=cell)
look = lambda grid, p: nd.map_coordinates(grid, [p[:, 1] / cell[0] - 0.5, p[:, 0] / cell[1] - 0.5], order=1, mode='nearest')

# Where each satellite pixel is in the city, from a fit to the exact way around: utm() only goes from degrees to meters.
gx, gz = np.meshgrid(np.linspace(0, WIDTH, 60), np.linspace(0, DEPTH, 45))
x, y = utm(west + gx / WIDTH * lon_size, north - gz / DEPTH * lat_size)
terms = lambda u, v: np.stack([np.ones_like(u), u, v, u * v, u * u, v * v], -1)
base = terms(((x - 440000) / 1e4).ravel(), ((7397000 - y) / 1e4).ravel())
fits = [np.linalg.lstsq(base, g.ravel(), rcond=None)[0] for g in (gx, gz)]
rows, cols = np.mgrid[0:tci.shape[0], 0:tci.shape[1]]
X, Z = (terms((cols + 0.5) / 1e3, (rows + 0.5) / 1e3) @ f for f in fits)
off = nd.map_coordinates(offshore, [Z / cell[0] - 0.5, X / cell[1] - 0.5], order=1, mode='constant')
dim = np.asarray(tci).astype('f4').min(axis=2)
bright = dim - nd.median_filter(dim, size=9)
lon, lat = west + X / WIDTH * lon_size, north - Z / DEPTH * lat_size
calm = np.any([(lon > w) & (lon < e) & (lat > s) & (lat < n) for w, s, e, n in CALM], axis=0)
sea = (X > 0) & (X < WIDTH) & (Z > 0) & (Z < DEPTH) & (off > np.where(calm, 45, 450))
top = bright == nd.maximum_filter(bright, size=3)
size = nd.uniform_filter((bright > 12).astype('f4'), 5) * 25
found = sea & top & (bright > 14) & (size <= 8)
boats = np.stack([X[found], Z[found]], -1)
glow = bright[found]
villages = np.array([place(*v) for v in VILLAGES])
kinds = np.where(glow > 55, YACHT, MOTORBOAT)
# The kind of each boat is drawn by lot, apart from the numbers of the rest of the beach.
lot = np.random.default_rng(35)
draw = lot.random(len(boats))
small = kinds == MOTORBOAT
kinds[small] = np.select([draw[small] < 0.36, draw[small] < 0.70, draw[small] < 0.80, draw[small] < 0.87], [MOTORBOAT, CRUISER, INFLATABLE, SAILBOAT], FISHING)
kinds[(cKDTree(villages).query(boats)[0] < 1500) & (draw < 0.85)] = FISHING
# Boats at anchor face the wind, which comes from the east-northeast.
things = [np.column_stack([boats, kinds, np.radians(-22) + rng.normal(0, 0.35, len(boats))])]

buildings = np.fromfile(city / 'buildings.bin', '<u2').reshape(-1, 8)
houses = cKDTree(np.column_stack([buildings[:, 0] / 65535 * WIDTH, buildings[:, 1] / 65535 * DEPTH]))
streams = np.fromfile(city / 'streams.bin', '<u2').reshape(-1, 6) / 65535
part = np.linspace(0, 1, 6)[:, None, None]
course = ((streams[:, :2] * (1 - part) + streams[:, 2:4] * part) * [WIDTH, DEPTH]).reshape(-1, 2)
banks = np.tile(streams[:, 4] * 655.35 / 2, 6)
middle = np.stack(np.meshgrid((np.arange(COLS) + 0.5) * cell[1], (np.arange(ROWS) + 0.5) * cell[0]), -1)
beach = water[..., 2] > 128
gap = np.full(beach.shape, 99.0)
off, which = cKDTree(course).query(middle[beach])
gap[beach] = off - banks[which]
sand = np.argwhere(beach & (river > 6) & (gap > 7))
# Nobody opens an umbrella where the tide will come.
tide = nd.distance_transform_edt((shore > 0) & (water[..., 2] < 230), sampling=cell)
spread = np.repeat(sand[:, ::-1], 4, axis=0) + rng.random((len(sand) * 4, 2))
spots = spread * [cell[1], cell[0]]
smooth = nd.gaussian_filter(shore, 3)
slope = np.gradient(smooth)
seaward = lambda p: np.arctan2(-look(slope[0], p), -look(slope[1], p))
dry = look(shore, spots)
crowd = np.clip((150 - houses.query(spots)[0]) / 110, 0.03, 1)
patches = nd.zoom(rng.random((ROWS // 14 + 2, COLS // 14 + 2)), 14, order=1)[:ROWS, :COLS]
crowd *= np.clip(look(patches, spots) * 2.2 - 0.55, 0, 1)


def apart(chosen, gap, by=rng):
    """Keep those that stand at least a gap from the ones kept before."""
    order = by.permutation(len(chosen))
    pairs = cKDTree(chosen).query_ball_point(chosen, gap)
    kept = np.zeros(len(chosen), bool)
    for i in order:
        kept[i] = not any(kept[j] for j in pairs[i])
    return chosen[kept]


rooms = (look(tide, spots) > 9) & (look(tide, spots) < 34)
umbrellas = apart(spots[rooms & (rng.random(len(spots)) < crowd * 0.45)], 4.2)
facing = seaward(umbrellas)
luck = rng.random(len(umbrellas))
things.append(np.column_stack([umbrellas, np.full(len(umbrellas), UMBRELLA), facing]))
around = lambda p, turn, far: p + np.stack([np.cos(turn), np.sin(turn)], -1) * np.reshape(far, (-1, 1))
set_ = luck < 0.4
things.append(np.column_stack([around(umbrellas[set_], facing[set_] + 2.6, 1.5), np.full(set_.sum(), TABLE), facing[set_]]))
for side, share in ((0.9, 0.75), (-0.8, 0.55)):
    chosen = rng.random(len(umbrellas)) < share
    things.append(np.column_stack([around(umbrellas[chosen], facing[chosen] + side, 1.15 + 0.5 * rng.random(chosen.sum())), np.full(chosen.sum(), SITTING), facing[chosen] + rng.normal(0, 0.35, chosen.sum())]))
for kind, low, high, share, gap in ((STANDING, 4, 30, 0.10, 2.2), (WALKING, 1.5, 6, 0.12, 5)):
    chosen = apart(spots[(dry > low) & (dry < high) & (rng.random(len(spots)) < crowd * share)], gap)
    things.append(np.column_stack([chosen, np.full(len(chosen), kind), seaward(chosen) + (np.pi / 2 if kind == WALKING else rng.uniform(-3, 3, len(chosen)))]))
edge = spots[(dry > 0.5) & (dry < 4) & (rng.random(len(spots)) < crowd * 0.2)]
out = seaward(edge)
bathers = around(edge, out, 6 + 13 * rng.random(len(edge)))
wet = look(shore, bathers) < -2.5
things.append(np.column_stack([bathers[wet], np.full(wet.sum(), BATHING), out[wet] + rng.uniform(-2, 2, wet.sum())]))

# Free mooring buoys lie between the boats of the sheltered waters.
tries = np.repeat(boats, 4, 0) + lot.normal(0, 55, (len(boats) * 4, 2))
lons, lats = west + tries[:, 0] / WIDTH * lon_size, north - tries[:, 1] / DEPTH * lat_size
good = np.any([(lons > w) & (lons < e) & (lats > s) & (lats < n) for w, s, e, n in CALM], axis=0) & (look(offshore, tries) > 60) & (cKDTree(boats).query(tries)[0] > 16)
buoys = apart(tries[good], 22, lot)
things.append(np.column_stack([buoys, np.full(len(buoys), BUOY), np.zeros(len(buoys))]))

table = np.concatenate(things)
packed = np.column_stack([table[:, 0] / WIDTH * 65535, table[:, 1] / DEPTH * 65535, table[:, 2] * 4096 + rng.integers(0, 4096, len(table)), (table[:, 3] / (2 * np.pi) % 1) * 65535])
# By the coves the coarse ground climbs the hill right behind the sand. Nobody sits up there.
rows, cols = meta['ground']['rows'], meta['ground']['cols']
land = np.maximum(np.fromfile(city / 'ground.bin', '<i2').reshape(rows, cols) / 10, 0)
# The two triangles of each square, as surfaceAt in src/city/relief.js has them.
u, v = np.clip(table[:, 0] / WIDTH * cols - 0.5, 0, cols - 1.001), np.clip(table[:, 1] / DEPTH * rows - 0.5, 0, rows - 1.001)
i, j = u.astype(int), v.astype(int)
f, g = u - i, v - j
a, b, c, d = land[j, i], land[j, i + 1], land[j + 1, i], land[j + 1, i + 1]
high = np.where(f + g < 1, a + (b - a) * f + (c - a) * g, d + (c - d) * (1 - f) + (b - d) * (1 - g))
low = (high < 5) | (table[:, 2] >= MOTORBOAT)
table, packed = table[low], packed[low]
np.round(packed).astype('<u2').tofile(city / 'beach.bin')
meta['beach'] = len(table)
(city / 'city.json').write_text(json.dumps(meta, indent=2) + '\n')
print(dict(zip(*[v.tolist() for v in np.unique(table[:, 2].astype(int), return_counts=True)])), 'kinds')
