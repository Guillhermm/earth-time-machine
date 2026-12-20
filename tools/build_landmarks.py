"""Put right the buildings on the headland at the west end of Tabatinga. Usage: python tools/build_landmarks.py <dem.npy> <city folder>

Runs after build_city.py, as often as wanted. The elevation model saw the long buildings on the crest as part of the hill, so the
ground under them is lowered by their height, and the rectangles guessed there give way to rows that follow the real outlines.
Outlines come from Open Buildings. Photos of December 2005 on Wikimedia Commons show the stepped rows, and Landsat shows the
headland still bare around 2000. A building's style, 1 for the crest and 2 for the tiled blocks by the beach, is 4096 times that
number added to its year.
"""
import json, math, sys
from pathlib import Path

import numpy as np
from scipy import ndimage as nd

STYLE, BUILT, TALL, UNIT, DEEP = 4096, 2003, 13, 9, 13
ROWS_OF = [
    [(-45.29311, -23.57237), (-45.29295, -23.57261), (-45.29281, -23.5729)],
    [(-45.29274, -23.57307), (-45.29267, -23.57332), (-45.29261, -23.57359), (-45.29274, -23.57387), (-45.2928, -23.57411)],
    [(-45.29204, -23.57302), (-45.2921, -23.57338), (-45.29221, -23.57372), (-45.29246, -23.5739)],
]
TILED = (-45.2913, -45.2894, -23.5732, -23.57195)
city = Path(sys.argv[2])
meta = json.loads((city / 'city.json').read_text())
west, north, WIDTH, DEPTH = meta['west'], meta['north'], meta['width'], meta['depth']
lon_size, lat_size = meta['east'] - west, north - meta['south']
COLS, ROWS = meta['ground']['cols'], meta['ground']['rows']


def local(points):
    return np.array([((x - west) / lon_size * WIDTH, (north - y) / lat_size * DEPTH) for x, y in points])


units = []
for row in ROWS_OF:
    line = local(row)
    ends = np.diff(line, axis=0)
    size = np.hypot(*ends.T)
    far = np.concatenate([[0], np.cumsum(size)])
    count = round(far[-1] / UNIT)
    for k in range(count):
        s = (k + 0.5) * far[-1] / count
        i = min(np.searchsorted(far, s, 'right') - 1, len(ends) - 1)
        along = ends[i] / size[i]
        # Neighbors step in and out and up and down, as in the photos.
        step = (k % 3 - 1) * 0.9
        x, z = line[i] + along * (s - far[i]) + np.array([-along[1], along[0]]) * step
        units.append((x, z, UNIT * 1.02, DEEP, math.atan2(along[1], along[0]) % math.pi, TALL - 1.2 * (k % 2)))
units = np.array(units)

lon = west + (np.arange(COLS) + 0.5) / COLS * lon_size
lat = north - (np.arange(ROWS) + 0.5) / ROWS * lat_size
gx, gz = np.meshgrid((lon - west) / lon_size * WIDTH, (north - lat) / lat_size * DEPTH)
ground = np.fromfile(city / 'ground.bin', '<i2').reshape(ROWS, COLS)
away = np.full(ground.shape, 1e9)
close = (abs(gx - units[:, 0].mean()) < 400) & (abs(gz - units[:, 1].mean()) < 400)
away[close] = np.hypot(gx[close][:, None] - units[:, 0], gz[close][:, None] - units[:, 1]).min(1)
dem = np.load(sys.argv[1], mmap_mode='r')[1900:2800, 1500:2800].astype('f4')
lons, lats = np.meshgrid(lon, lat)
surface = nd.map_coordinates(dem, [(-23 - lats[close]) * 3600 - 0.5 - 1900, (lons[close] + 46) * 3600 - 0.5 - 1500], order=1)
under = np.clip((50 - away[close]) / 30, 0, 1)
now = ground[close]
ground[close] = np.where((under > 0) & (now > 0), np.round(np.maximum(surface - TALL * under, 0.3) * 10), now)
ground.tofile(city / 'ground.bin')

table = np.fromfile(city / 'buildings.bin', '<u2').reshape(-1, 8)
x, z = table[:, 0] / 65535 * WIDTH, table[:, 1] / 65535 * DEPTH
table = table[np.hypot(x[:, None] - units[:, 0], z[:, None] - units[:, 1]).min(1) > 16]
x, z = west + table[:, 0] / 65535 * lon_size, north - table[:, 1] / 65535 * lat_size
tiled = (x > TILED[0]) & (x < TILED[1]) & (z > TILED[2]) & (z < TILED[3])
table[tiled, 5] = np.minimum(table[tiled, 5], 1300)
table[tiled, 6] = STYLE * 2 + BUILT
luck = (np.arange(len(units)) * 40503) % 65536
rows = np.column_stack([units[:, 0] / WIDTH * 65535, units[:, 1] / DEPTH * 65535, units[:, 2] * 100, units[:, 3] * 100, units[:, 4] / math.pi * 65535, units[:, 5] * 100, np.full(len(units), STYLE + BUILT), luck])
table = np.concatenate([table, np.round(rows).astype('<u2')])
table.astype('<u2').tofile(city / 'buildings.bin')
meta['buildings'] = len(table)
(city / 'city.json').write_text(json.dumps(meta, indent=2) + '\n')
print(len(units), 'units on the crest,', int(tiled.sum()), 'tiled blocks,', len(table), 'buildings, ground under the rows', np.round(nd.map_coordinates(ground / 10, [units[:, 1] / DEPTH * ROWS - 0.5, units[:, 0] / WIDTH * COLS - 0.5], order=1)[::4], 1))
