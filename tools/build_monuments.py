"""Make room for the landmarks. Usage: python tools/build_monuments.py <dem.npy> <city folder>

Runs last, as often as wanted. landmarks.json, written by hand, says where each landmark stands. Guessed buildings that stood on
those places give way, and the top of Morro Santo Antônio is leveled: the elevation model sees the crowns around the clearing and
steps 28 m at a time, so the lawn on the summit came out as a slope.
"""
import json, math, sys
from pathlib import Path

import numpy as np
from scipy import ndimage as nd

LAWN, EDGE = 46, 95
city = Path(sys.argv[2])
meta = json.loads((city / 'city.json').read_text())
west, north, WIDTH, DEPTH = meta['west'], meta['north'], meta['width'], meta['depth']
lon_size, lat_size = meta['east'] - west, north - meta['south']
COLS, ROWS = meta['ground']['cols'], meta['ground']['rows']
marks = json.loads((city / 'landmarks.json').read_text())


def local(lon, lat):
    return (lon - west) / lon_size * WIDTH, (north - lat) / lat_size * DEPTH


table = np.fromfile(city / 'buildings.bin', '<u2').reshape(-1, 8)
x, z, wide, deep = table[:, 0] / 65535 * WIDTH, table[:, 1] / 65535 * DEPTH, table[:, 2] / 100, table[:, 3] / 100
reach = np.minimum(wide, deep) * 0.4
gone = np.zeros(len(table), bool)
# Half sizes along and across the way each model looks, and how far ahead of its place the middle is.
ROOM = {'church': (21, 11.5, -19), 'churchSquare': (28, 17, 0), 'fountainSquare': (39, 15, 0), 'stageRoof': (60, 15, 0)}
for m in marks:
    if m['model'] in ROOM:
        a, b, ahead = ROOM[m['model']]
        (cx, cz), t = local(m['lon'], m['lat']), math.radians(m['turn'])
        u = (x - cx) * math.cos(t) + (z - cz) * math.sin(t) - ahead
        v = -(x - cx) * math.sin(t) + (z - cz) * math.cos(t)
        gone |= (abs(u) < a + reach) & (abs(v) < b + reach)
    # A median gives its half width at each corner, a walk once for all, with the cycle path beside it.
    for (ax, az, wide), (bx, bz, _) in zip(*[[(*local(*p[:2]), p[2] if len(p) > 2 else m.get('half', 4.6)) for p in m.get('path', [])][i:] for i in (0, 1)]):
        dx, dz = bx - ax, bz - az
        t = np.clip(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
        gone |= np.hypot(x - ax - t * dx, z - az - t * dz) < wide + abs(m.get('bike', 0)) + reach
table[~gone].tofile(city / 'buildings.bin')
meta['buildings'] = int((~gone).sum())
(city / 'city.json').write_text(json.dumps(meta, indent=2) + '\n')

ground = np.fromfile(city / 'ground.bin', '<i2').reshape(ROWS, COLS)
gx, gz = np.meshgrid((np.arange(COLS) + 0.5) / COLS * WIDTH, (np.arange(ROWS) + 0.5) / ROWS * DEPTH)
cx, cz = local(*next((m['lon'], m['lat']) for m in marks if m['model'] == 'today'))
away = np.hypot(gx - cx, gz - cz)
close = away < EDGE
dem = np.load(sys.argv[1], mmap_mode='r')[1900:2800, 1500:2800].astype('f4')
lon, lat = west + gx[close] / WIDTH * lon_size, north - gz[close] / DEPTH * lat_size
surface = nd.map_coordinates(dem, [(-23 - lat) * 3600 - 0.5 - 1900, (lon + 46) * 3600 - 0.5 - 1500], order=1)
level = np.median(surface[away[close] < LAWN])
share = np.clip((EDGE - away[close]) / (EDGE - LAWN), 0, 1)
ground[close] = np.round((surface + (level - surface) * share) * 10)
ground.tofile(city / 'ground.bin')
print(int(gone.sum()), 'buildings gone,', meta['buildings'], 'left, summit at', round(float(level), 1))
