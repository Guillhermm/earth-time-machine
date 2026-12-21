"""Lay the seafront of Porto Novo into landmarks.json. Usage: python tools/build_porto_novo.py <overpass.json> <city folder>

overpass.json is the Overpass answer, with out geom, to
  way(-23.70,-45.445,-23.65,-45.415)[highway]; way(-23.70,-45.445,-23.65,-45.415)[natural=coastline];
  way(-23.70,-45.445,-23.65,-45.415)[waterway];
The Avenida Miramar is two one-way roads. A drone video and Esri World Imagery show what lies between and beyond them: a lawn
down the middle with an open concrete channel and a row of royal palms on the sea side of it, a row of royal palms along the
sea side of the avenue, then the cycle path and a lawn with scattered trees out to the sand, whose edge is the mapped coastline.
Entries made here are replaced on each run.
"""
import json, math, sys
from pathlib import Path

MX, MY = 111320 * math.cos(math.radians((-23.76 - 23.55) / 2)), 110760
LON, LAT = -45.4, -23.62
ROAD = 5
WIDE = {'primary': 11, 'secondary': 10, 'tertiary': 9, 'residential': 7, 'unclassified': 6, 'service': 4, 'living_street': 6}
# The way toward the town runs south, the way toward the sea north.
TOWN, SEA = [361099630], [538069237, 538069202, 538069205, 887407724, 538069230, 887407726, 538069156, 538069153, 538069150]
CYCLE = 398857877
# The palms along the sea side of the avenue stand on its sidewalk, 3 m past the edge of the road, one every 10 m.
ROW_OUT, ROW_STEP = 3, 10
# The lawn starts past the cycle path and its curb, and ends 8 m short of the coastline, leaving the strip of dark sand the imagery shows.
LAWN_FROM, LAWN_SHORT = 2.5, 8
# Seen in recent imagery and in the video. When it was built is not known, so it shows only today.
BUILT = 2020
# The streams that cross the lawn to the sea are left open this wide.
STREAM = 3

ways = {e['id']: e for e in json.loads(Path(sys.argv[1]).read_text())['elements'] if e['type'] == 'way'}
city = Path(sys.argv[2])


def local(geometry):
    return [((p['lon'] - LON) * MX, (p['lat'] - LAT) * MY) for p in geometry]


def lonlat(p):
    return [round(p[0] / MX + LON, 6), round(p[1] / MY + LAT, 6)]


def chain(ids):
    line = []
    for i in ids:
        part = local(ways[i]['geometry'])
        line += part if not line else part[1:]
    return line


def resample(line, step):
    out, carried = [line[0]], 0
    for a, b in zip(line, line[1:]):
        size, t = math.dist(a, b), step - carried
        while t <= size:
            out.append((a[0] + (b[0] - a[0]) * t / size, a[1] + (b[1] - a[1]) * t / size))
            t += step
        carried = size - (t - step)
    return out


def nearest(p, line):
    best = (math.inf, None)
    for a, b in zip(line, line[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy or 1)))
        q = (a[0] + t * dx, a[1] + t * dy)
        best = min(best, (math.dist(p[:2], q), q))
    return best


def smooth(line, k):
    def mean(i):
        near = line[max(0, i - k):i + k + 1]
        return tuple(sum(p[c] for p in near) / len(near) for c in range(len(line[0])))
    return [mean(i) for i in range(len(line))]


def runs(points, keep, least=4):
    out, run = [], []
    for p in points + [None]:
        if p is not None and keep(p):
            run.append(p)
        elif run:
            out.append(run)
            run = []
    return [r for r in out if len(r) >= least]


def gaps(line, skip, water=False):
    """Stretches along the line, in meters, where another street crosses it, or with water, a stream."""
    far = [0]
    for a, b in zip(line, line[1:]):
        far.append(far[-1] + math.dist(a[:2], b[:2]))
    out = []
    for way in ways.values():
        kind = 'stream' if water else way['tags'].get('highway', '').replace('_link', '')
        if way['id'] in skip or (water and 'waterway' not in way['tags']) or (not water and kind not in WIDE):
            continue
        street = local(way['geometry'])
        for a, b in zip(street, street[1:]):
            for i, (p, q) in enumerate(zip(line, line[1:])):
                den = (b[0] - a[0]) * (q[1] - p[1]) - (b[1] - a[1]) * (q[0] - p[0])
                if abs(den) < 1e-9:
                    continue
                t = ((p[0] - a[0]) * (q[1] - p[1]) - (p[1] - a[1]) * (q[0] - p[0])) / den
                u = ((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / den
                if 0 <= t <= 1 and 0 <= u <= 1:
                    at = far[i] + (far[i + 1] - far[i]) * u
                    out.append([round(at - STREAM / 2 - 1, 1), round(at + STREAM / 2 + 1, 1)] if water else [round(at - WIDE[kind] / 2 - 1, 1), round(at + WIDE[kind] / 2 + 1, 1)])
    return sorted(out)


def toward(p, q, r):
    """Which side of the way from p to q the point r is on: 1 on the map's right, which is the app's left."""
    return 1 if (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) < 0 else -1


town, sea = chain(TOWN), chain(SEA)
avenue = set(TOWN + SEA)
cycle = local(ways[CYCLE]['geometry'])
coast = [local(w['geometry']) for w in ways.values() if w['tags'].get('natural') == 'coastline']
marks = []

middle = []
for p in resample(sea, 10):
    apart, q = nearest(p, town)
    middle.append(((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (apart - 2 * ROAD) / 2))
# Past the ends of the town road the nearest point of it is far off, and that is no median.
for n, run in enumerate(runs(smooth(middle, 1), lambda p: 1.5 <= p[2] <= 8)):
    i = len(run) // 2
    # Seen along the path, across grows to the app's left; the sea is on the side of the sea road.
    side = toward(run[i - 1], run[i + 1], nearest(run[i], sea)[1])
    marks.append({'id': f'portoNovoCanteiro{n + 1}', 'model': 'canalMedian', 'side': side,
                  'path': [lonlat(p) + [round(p[2], 1)] for p in run], 'gaps': gaps(run, avenue)})

row = []
skip = avenue | {CYCLE}
for p in resample(sea, ROW_STEP):
    size, q = nearest(p, town)
    # Only along the stretch where the two ways run side by side, which says which side is the sea.
    if size > 2 * (ROAD + 8):
        continue
    row.append((p[0] + (p[0] - q[0]) / size * (ROAD + ROW_OUT), p[1] + (p[1] - q[1]) / size * (ROAD + ROW_OUT)))
far = [0]
for a, b in zip(row, row[1:]):
    far.append(far[-1] + math.dist(a, b))
cut = gaps(row, skip)
palms = [p for p, d in zip(row, far) if not any(a - 2 < d < b + 2 for a, b in cut)]
marks.append({'id': 'portoNovoPalmeiras', 'model': 'palmRows', 'kind': 'royal', 'path': [lonlat(p) for p in palms]})

band = []
for p in resample(cycle, 10):
    gap, q = min(nearest(p, line) for line in coast)
    size = gap or 1
    width = gap - LAWN_FROM - LAWN_SHORT
    t = LAWN_FROM + width / 2
    band.append((p[0] + (q[0] - p[0]) / size * t, p[1] + (q[1] - p[1]) / size * t, width / 2))
for n, run in enumerate(runs(smooth(band, 2), lambda p: 8 <= p[2] <= 70)):
    marks.append({'id': f'portoNovoGramado{n + 1}', 'model': 'lawn', 'path': [lonlat(p) + [round(p[2], 1)] for p in run], 'gaps': gaps(run, set(), True)})

for m in marks:
    m['from'] = BUILT
path = city / 'landmarks.json'
kept = [l for l in json.loads(path.read_text()) if not l['id'].startswith('portoNovo')]
path.write_text('[\n' + ',\n'.join('  ' + json.dumps(l, ensure_ascii=False) for l in kept + marks) + '\n]\n')
print(', '.join(f"{m['id']} {len(m['path'])} points, {len(m.get('gaps', []))} gaps" for m in marks))
