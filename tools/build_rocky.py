"""How the rock stands along the Tabatinga headland. Usage: python tools/build_rocky.py <city folder>

STRETCHES was taken by eye from Esri World Imagery at zoom 18, seen in December 2026: what rock shows between the crowns and the
water. Each runs along the points of shore.bin from one end to the other, from the river mouth round the point,
then from the point to the Galhetas. How wide each kind is drawn is a preset of src/city/rocks.js. For every point it writes
where the waterline is drawn today, in meters from the point toward the open water: the shader keeps the coarse ground where the
rock mask of the shore is strong, and follows water.webp elsewhere.
Writes rocky.json. Run it again after shore.bin, ground.bin or water.webp change.
"""
import json, sys
from pathlib import Path

import numpy as np
from PIL import Image

STRETCHES = [
    ('sand', (-45.277398, -23.579147), (-45.277291, -23.579583)),
    ('thin', (-45.27732, -23.579628), (-45.277374, -23.580189)),
    ('boulders', (-45.277369, -23.580243), (-45.277344, -23.580733)),
    ('sand', (-45.277335, -23.580788), (-45.277252, -23.581893)),
    ('boulders', (-45.277271, -23.581945), (-45.277554, -23.582483)),
    ('sand', (-45.277569, -23.582534), (-45.277598, -23.583012)),
    ('cobbles', (-45.277632, -23.583057), (-45.278663, -23.58321)),
    ('boulders', (-45.278721, -23.583207), (-45.27919, -23.58321)),
    ('boulders', (-45.279254, -23.583236), (-45.279932, -23.583999)),
    ('thin', (-45.279932, -23.58406), (-45.279952, -23.584402)),
    ('hidden', (-45.279937, -23.584457), (-45.279825, -23.585546)),
    ('boulders', (-45.27981, -23.585601), (-45.279571, -23.586046)),
    ('hidden', (-45.279586, -23.586107), (-45.278492, -23.587914)),
    ('thin', (-45.278467, -23.587962), (-45.278355, -23.588337)),
    ('thin', (-45.278223, -23.588401), (-45.277818, -23.588645)),
    ('ledge', (-45.277803, -23.588677), (-45.277105, -23.588562)),
    ('boulders', (-45.277076, -23.588482), (-45.276793, -23.588164)),
    ('ledge', (-45.27671, -23.588158), (-45.276119, -23.5876)),
    ('boulders', (-45.276055, -23.587584), (-45.275909, -23.587325)),
]

city = Path(sys.argv[1])
meta = json.loads((city / 'city.json').read_text())
Image.MAX_IMAGE_PIXELS = None
water = np.array(Image.open(city / 'water.webp').convert('RGB')).astype(float)
ashore, shelter = (water[:, :, 0] - 128) * 0.5, water[:, :, 2] / 255
cols, rows = meta['ground']['cols'], meta['ground']['rows']
ground = np.fromfile(city / 'ground.bin', '<i2').reshape(rows, cols) / 10
size = np.array([meta['width'], meta['depth']])
shore = np.fromfile(city / 'shore.bin', '<u2').reshape(-1, 3) / 65535
places = shore[:, :2] * size


def nearest(lon, lat, first=0, last=None):
    at = np.array([(lon - meta['west']) / (meta['east'] - meta['west']), (meta['north'] - lat) / (meta['north'] - meta['south'])]) * size
    far = np.hypot(*(places[first:last] - at).T)
    if far.min() > 20:
        raise SystemExit(f'no shore point within 20 m of {lon}, {lat}')
    return first + int(far.argmin())


def read(grid, p):
    """A grid over the city read at p between its cells, as a texture is."""
    u, v = np.clip(p / size * grid.shape[::-1] - 0.5, 0, np.array(grid.shape[::-1]) - 1.001)
    i, j = int(u), int(v)
    a = grid[j:j + 2, i:i + 2]
    return a[0] @ [1 - u + i, u - i] * (1 - v + j) + a[1] @ [1 - u + i, u - i] * (v - j)


def rock_mask(sand):
    """The mask stainMap in rocks.js hands the shader to tell where water may not be painted."""
    mask = np.zeros((rows, cols))
    cell = size / [cols, rows]
    for n, p in enumerate(places):
        most, reach = (0.25, 20) if n in sand else (1, 30)
        i, j = (p // cell).astype(int)
        for y in range(max(0, j - 2), min(rows - 1, j + 2) + 1):
            for x in range(max(0, i - 2), min(cols - 1, i + 2) + 1):
                far = np.hypot(*((np.array([x, y]) + 0.5) * cell - p))
                mask[y, x] = max(mask[y, x], min(most, max(0, 1.7 - far / reach)))
    return mask


def smooth(a, b, v):
    t = min(1, max(0, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)


def height(p):
    """shoreGround in shaders.js, today: under zero the point is drawn as water."""
    coarse, bank = read(ground, p), read(ashore, p)
    trust = smooth(60, 35, abs(bank)) * (smooth(7, 4, coarse) if bank < 0 else smooth(3.2, 1.6, coarse))
    if bank < 4 and coarse > 0.1:
        trust *= 1 - smooth(0.1, 0.4, coarse) * smooth(0.3, 0.6, read(mask, p)) * (1 - smooth(0.2, 0.6, read(shelter, p)))
    return coarse + ((0.045 if bank > 0 else 0.035) * bank - coarse) * trust


def edge(n):
    heading = shore[n, 2] * 2 * np.pi
    out = np.array([np.cos(heading), np.sin(heading)])
    found = [s + 0.5 for s in range(-30, 30) if height(places[n] + out * s) > 0 >= height(places[n] + out * (s + 1))]
    return min(found, key=abs, default=0.0)


spans = []
for kind, start, end in STRETCHES:
    a = nearest(*start)
    spans.append((kind, start, end, a, nearest(*end, first=a, last=a + 81)))
mask = rock_mask({n for kind, _, _, a, b in spans if kind == 'sand' for n in range(a, b + 1)})
found_rows = []
for kind, start, end, a, b in spans:
    edges = [edge(n) for n in range(a, b + 1)]
    # One odd point would throw its rocks out to sea, so each takes the middle one of itself and its neighbors.
    edges = [round(float(np.median(edges[max(i - 1, 0):i + 2]))) for i in range(len(edges))]
    found_rows.append({'kind': kind, 'from': list(start), 'to': list(end), 'edge': edges})
(city / 'rocky.json').write_text('[\n' + ',\n'.join('  ' + json.dumps(r) for r in found_rows) + '\n]\n')
print(len(found_rows), 'stretches,', sum(len(r['edge']) for r in found_rows), 'points')
