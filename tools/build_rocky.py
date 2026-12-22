"""How the rock stands along the Tabatinga headland. Usage: python tools/build_rocky.py <city folder>

STRETCHES was taken by eye from Esri World Imagery at zoom 18, seen in December 2026: what rock shows between the crowns and the
water. A stretch named belt is graded like the others and keeps the rocks of the
unlisted shore. Each runs along the points of shore.bin from one end to the other, from the river mouth round the point,
then from the point to the Galhetas. How wide each kind is drawn is a preset of src/city/rocks.js. For every point it writes
where the waterline is drawn today, in meters from the point toward the open water: the shader keeps the coarse ground where the
rock mask of the shore is strong, and follows water.webp elsewhere. On this headland it follows water.webp whatever the mask.

It first grades the ground at the water. The elevation model puts a flat seabed beside land of anything from 0.1 to 40 m, so the
ground crossed sea level in steps of its 28 m grid, up to 20 m off the mapped coast. The points of the grid on both sides of the
coast of these stretches, all but sand, are cut only as far as that needs: inland, to no more than STEEPEST times their distance
to the mapped waterline, and never a point more than one step inland; in the water, to a bed that falls from the line at BED
times the slope of the land beside it, and no deeper than the bed the model had there, or 2 m, which would show as dark patches
under a higher sea. No other point of ground.bin changes, and a second run changes nothing.
Writes ground.bin, notch.bin and rocky.json. Run it again after shore.bin, ground.bin or water.webp change. To change the constants,
shore.bin or water.webp, first restore ground.bin from before the grading.
"""
import json, sys
from pathlib import Path

import numpy as np
from PIL import Image

# Meters of height for each meter from the waterline. 45 degrees is about the slope of the untouched hill behind; a point of the
# land side at or under the sea is raised just enough to stand out of it. A bed as steep as the land draws the line exactly, but
# the mesh then rises from the point in the water and the sea is painted meters up the slope; a flat one brings the steps back.
STEEPEST, LOWEST, BED = 1.0, 0.1, 0.3
# The same point and name as in shaders.js.
HEADLAND = np.array([28704.0, 3843.0])
# The granite ledge at the mouth is built to the measured ground, which stays as it is this close to it.
LEDGE_CLEAR = 45
# The cut of src/city/notch.js. The grid still stands meters high at the mapped line in places, since grading it that far would
# change the hill. There the squares of the grid are drawn in CUTS by CUTS, level with the sea up to FLAT meters behind the
# line, more than the diagonal of a fine square, and rising from there STEEP meters for each meter, never cut more than DEPTH.
CUTS, FLAT, STEEP, DEPTH = 8, 5.0, 1.5, 10.0
BLOCK, RELIEF = 7.0, 4.0

STRETCHES = [
    ('sand', (-45.277398, -23.579147), (-45.277291, -23.579583)),
    ('belt', (-45.27732, -23.579628), (-45.277374, -23.580189)),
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


def local(lon, lat):
    return np.array([(lon - meta['west']) / (meta['east'] - meta['west']), (meta['north'] - lat) / (meta['north'] - meta['south'])]) * size


def grade(listed):
    """Set the grid points beside the coast of the listed shore points so that the ground meets the sea at the mapped line."""
    cell = size / [cols, rows]
    ledge = next(l for l in json.loads((city / 'landmarks.json').read_text()) if l['id'] == 'tabatingaLedge')
    ledge = np.array([local(*p[:2]) for p in ledge['path']])
    stored = np.fromfile(city / 'ground.bin', '<i2').reshape(rows, cols)
    near = set()
    for n in listed:
        i, j = (places[n] // cell).astype(int)
        near.update((x, y) for y in range(j - 2, j + 3) for x in range(i - 2, i + 3))
    beside = [(a, b) for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b]
    land, water = [], []
    for x, y in sorted(near):
        at = (np.array([x, y]) + 0.5) * cell
        if np.hypot(*(places[listed] - at).T).min() > 45 or np.hypot(*(ledge - at).T).min() < LEDGE_CLEAR:
            continue
        here = read(ashore, at)
        others = [(x + a, y + b, read(ashore, at + cell * [a, b])) for a, b in beside]
        if any((other > 0) != (here > 0) for _, _, other in others):
            (land if here > 0 else water).append((x, y, here, others))
    for x, y, here, _ in land:
        if here <= cell[0]:
            stored[y, x] = round(10 * min(max(stored[y, x] / 10, LOWEST * here), STEEPEST * here))
    for x, y, here, others in water:
        rise = [min(max(stored[j, i] / 10 / other, LOWEST), STEEPEST) for i, j, other in others if other > 0]
        stored[y, x] = round(10 * max(BED * np.mean(rise) * here, min(-2.0, stored[y, x] / 10)))
    stored.tofile(city / 'ground.bin')
    return stored / 10


def smooth(a, b, v):
    t = min(1, max(0, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)


def height(p):
    """shoreGround in shaders.js, today: under zero the point is drawn as water."""
    coarse, bank = read(ground, p), read(ashore, p)
    if tuple((p / size * [cols, rows] - 0.5).astype(int)) in notches:
        coarse = max(min(coarse, STEEP * max(bank - FLAT, 0)), coarse - DEPTH, min(coarse, 0))
    head = smooth(750, 700, np.hypot(*(p - HEADLAND)))
    trust = smooth(60, 35, abs(bank)) * (smooth(7 + 2 * head, 4 + 2 * head, coarse) if bank < 0 else smooth(3.2, 1.6, coarse))
    if bank < 4 and coarse > 0.1:
        trust *= 1 - smooth(0.1, 0.4, coarse) * smooth(0.3, 0.6, read(mask, p)) * (1 - smooth(0.2, 0.6, read(shelter, p))) * (1 - head)
    return coarse + ((0.045 if bank > 0 else 0.035) * bank - coarse) * trust


def drawn(p):
    """surfaceAt in relief.js at today's sea."""
    q = np.clip(p / size * [cols, rows] - 0.5, 0, [cols - 1.001, rows - 1.001])
    i, j = q.astype(int)
    f, g = q - [i, j]
    a, b, c, d = (max(ground[y, x], 0) for x, y in ((i, j), (i + 1, j), (i, j + 1), (i + 1, j + 1)))
    return a + (b - a) * f + (c - a) * g if f + g < 1 else d + (c - d) * (1 - f) + (b - d) * (1 - g)


def luck(i, j, k):
    return (np.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453) % 1


def block(p):
    """How far the rounded block of rock at p stands out from the face, from -0.5 to 0.5. Blocks are about BLOCK meters."""
    q = np.array([p[0] + 0.5 * p[1], p[1] - 0.3 * p[0]]) / BLOCK
    i, j = np.floor(q).astype(int)
    near = min((np.hypot(*(q - [x + luck(x, y, 1), y + luck(x, y, 2)])), x, y) for x in range(i - 1, i + 2) for y in range(j - 1, j + 2))
    return 0.5 * luck(near[1], near[2], 3) + 0.5 * max(0, 1 - (near[0] / 0.8) ** 2) - 0.5


def face(p, bank):
    """The height the cut face may reach at p: nothing up to FLAT meters behind the line, then rounded slabs and ledges."""
    d = bank - FLAT
    return 0.0 if d <= 0 else max(0.0, STEEP * d + RELIEF * min(d / 2, 1) * block(p))


def notch(listed):
    """The squares of the grid near the listed shore points that are cut, each with the height its fine points may reach."""
    cell = size / [cols, rows]
    ledge = next(l for l in json.loads((city / 'landmarks.json').read_text()) if l['id'] == 'tabatingaLedge')
    ledge = np.array([local(*p[:2]) for p in ledge['path']])
    near = set()
    for n in listed:
        i, j = (places[n] / cell - 0.5).astype(int)
        near.update((x, y) for y in range(j - 2, j + 3) for x in range(i - 2, i + 3))
    def fine(i, j):
        points = [(np.array([i + 0.5 + a / CUTS, j + 0.5 + b / CUTS]) * cell) for b in range(CUTS + 1) for a in range(CUTS + 1)]
        if min(np.hypot(*(ledge - p).T).min() for p in points) < LEDGE_CLEAR:
            return None, None
        return points, [face(p, read(ashore, p)) for p in points]

    found = {}
    for i, j in sorted(near, key=lambda s: (s[1], s[0])):
        points, caps = fine(i, j)
        if points is None or min(np.hypot(*(places[listed] - p).T).min() for p in points) > 30:
            continue
        if any(cap < drawn(p) - 0.25 for p, cap in zip(points, caps)):
            found[i, j] = caps
    # A square beside a cut one is cut too where the sea comes up to the side or corner they share, or water would be painted
    # up the point of the grid left there.
    grown = True
    while grown:
        grown = False
        for i, j in list(found):
            for x, y in ((i + a, j + b) for a in (-1, 0, 1) for b in (-1, 0, 1)):
                if (x, y) in found:
                    continue
                points, caps = fine(x, y)
                if points is None:
                    continue
                shared = [n for n, p in enumerate(points) if np.all(p / cell - 0.5 >= np.array([i, j]) - 1e-6) and np.all(p / cell - 0.5 <= np.array([i + 1, j + 1]) + 1e-6)]
                if any(read(ashore, points[n]) <= FLAT and caps[n] < drawn(points[n]) - 0.5 for n in shared):
                    found[x, y] = caps
                    grown = True
    # A point that a square left whole also touches, at a side or only at a corner, stays on the grid, or the ground would open
    # there. Every cut square around it sees the same neighbors, so they agree on it.
    def around(i, n):
        return (i - 1, i) if n == 0 else (i, i + 1) if n == CUTS else (i,)

    for (i, j), caps in found.items():
        for n, cap in enumerate(caps):
            b, a = divmod(n, CUTS + 1)
            if all((x, y) in found for x in around(i, a) for y in around(j, b)):
                continue
            # The height itself, not one far above: the shaders and notch.js read caps between the points.
            h = drawn(np.array([i + 0.5 + a / CUTS, j + 0.5 + b / CUTS]) * cell)
            if cap < h:
                caps[n] = np.ceil(10 * h) / 10
    if len(found) > 254:
        raise SystemExit(f'{len(found)} squares, and the mask of the shaders numbers at most 254')
    np.array([v for (i, j), caps in found.items() for v in [i, j, *(min(10000, round(10 * c)) for c in caps)]], '<u2').tofile(city / 'notch.bin')
    return found


def edge(n):
    heading = shore[n, 2] * 2 * np.pi
    out = np.array([np.cos(heading), np.sin(heading)])
    found = [s + 0.5 for s in range(-30, 30) if height(places[n] + out * s) > 0 >= height(places[n] + out * (s + 1))]
    return min(found, key=abs, default=0.0)


spans = []
for kind, start, end in STRETCHES:
    a = nearest(*start)
    spans.append((kind, start, end, a, nearest(*end, first=a, last=a + 81)))
sand = {n for kind, _, _, a, b in spans if kind == 'sand' for n in range(a, b + 1)}
ground = grade([n for _, _, _, a, b in spans for n in range(a, b + 1) if n not in sand])
mask = rock_mask(sand)
notches = notch([n for kind, _, _, a, b in spans if kind != 'sand' for n in range(a, b + 1)])
found_rows = []
for kind, start, end, a, b in spans:
    edges = [edge(n) for n in range(a, b + 1)]
    # One odd point would throw its rocks out to sea, so each takes the middle one of itself and its neighbors.
    edges = [round(float(np.median(edges[max(i - 1, 0):i + 2]))) for i in range(len(edges))]
    found_rows.append({'kind': kind, 'from': list(start), 'to': list(end), 'edge': edges})
(city / 'rocky.json').write_text('[\n' + ',\n'.join('  ' + json.dumps(r) for r in found_rows) + '\n]\n')
print(len(found_rows), 'stretches,', sum(len(r['edge']) for r in found_rows), 'points')
