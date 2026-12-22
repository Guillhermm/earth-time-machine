"""How the rock stands along the Tabatinga headland. Usage: python tools/build_rocky.py <city folder>

STRETCHES was taken by eye from Esri World Imagery at zoom 18, seen in December 2026: what rock shows between the crowns and the
water, and how wide. Each runs along the points of shore.bin from one end to the other, from the river mouth round the point,
then from the point to the Galhetas. For every point it writes where the drawn waterline of water.webp lies, in meters from the
point toward the open water, since that line can be 20 m from the coastline shore.bin follows.
Writes rocky.json. Run it again after shore.bin or water.webp change.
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
    ('ledge', (-45.279254, -23.583236), (-45.279932, -23.583999)),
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
ashore = (np.array(Image.open(city / 'water.webp').convert('RGB'))[:, :, 0].astype(float) - 128) * 0.5
size = np.array([meta['width'], meta['depth']])
shore = np.fromfile(city / 'shore.bin', '<u2').reshape(-1, 3) / 65535
places = shore[:, :2] * size


def nearest(lon, lat, first=0, last=None):
    at = np.array([(lon - meta['west']) / (meta['east'] - meta['west']), (meta['north'] - lat) / (meta['north'] - meta['south'])]) * size
    far = np.hypot(*(places[first:last] - at).T)
    if far.min() > 20:
        raise SystemExit(f'no shore point within 20 m of {lon}, {lat}')
    return first + int(far.argmin())


def distance(p):
    """Meters to the drawn water, positive inland, read between the pixels as the shader does."""
    u, v = np.clip(p / size * ashore.shape[::-1] - 0.5, 0, np.array(ashore.shape[::-1]) - 1.001)
    i, j = int(u), int(v)
    a = ashore[j:j + 2, i:i + 2]
    return a[0] @ [1 - u + i, u - i] * (1 - v + j) + a[1] @ [1 - u + i, u - i] * (v - j)


def edge(n):
    heading = shore[n, 2] * 2 * np.pi
    out = np.array([np.cos(heading), np.sin(heading)])
    found = [s + 0.5 for s in range(-30, 30) if distance(places[n] + out * s) > 0 >= distance(places[n] + out * (s + 1))]
    return min(found, key=abs, default=0.0)


rows = []
for kind, start, end in STRETCHES:
    a = nearest(*start)
    b = nearest(*end, first=a, last=a + 81)
    edges = [edge(n) for n in range(a, b + 1)]
    # One odd point would throw its rocks out to sea, so each takes the middle one of itself and its neighbors.
    edges = [round(float(np.median(edges[max(i - 1, 0):i + 2]))) for i in range(len(edges))]
    rows.append({'kind': kind, 'from': list(start), 'to': list(end), 'edge': edges})
(city / 'rocky.json').write_text('[\n' + ',\n'.join('  ' + json.dumps(r) for r in rows) + '\n]\n')
print(len(rows), 'stretches,', sum(len(r['edge']) for r in rows), 'points')
