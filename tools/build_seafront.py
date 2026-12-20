"""Lay the seafronts of the Centro and of Martim de Sá into landmarks.json. Usage: python tools/build_seafront.py <roads.json> <city folder>

roads.json is the Overpass answer build_city.py reads. In the Centro the avenue is two one-way roads: the median is the room
left between them, and the walks run along their outer edges, with the cycle path on the sea side. Side streets cut the walks
and the median. At Martim de Sá the walk is mapped; it widens into a square where its two ways meet, and a double row of
coconut palms stands on the sand to the south of it. Widths and places come from drone videos (SOURCES.md). Entries made here
are replaced on each run; run build_monuments.py after it.
"""
import json, math, random, sys
from pathlib import Path

MX, MY = 111320 * math.cos(math.radians((-23.76 - 23.55) / 2)), 110760
LON, LAT = -45.4, -23.62
TOWARD_SEA, TOWARD_TOWN, BIKE, ROAD, BUILT = 7, 4, 2.5, 5, 2022
WIDE = {'primary': 11, 'secondary': 10, 'tertiary': 9, 'residential': 7, 'unclassified': 6, 'service': 4, 'living_street': 6}
AVENUE = {482580027, 482580028, 34903274, 42433659, 1146955326, 1146955327, 256221648}
# Martim de Sá: the two ways of the walk, which meet in front of the square, and the avenue beside it.
MARTIM, MARTIM_AVENUE = (475805050, 475653958), ('Avenida Paulo Ferraz da Silva Porto', 'Avenida Doutor Aldino Schiavi')
MARTIM_HALF, PLAZA_HALF = 3.5, 55
# The grove runs from 205 to 60 m before the square, in two rows 3 and 10 m out from the walk's edge, a palm every 7 m.
GROVE, GROVE_ROWS, GROVE_STEP = (-205, -60), (3, 10), 7

ways = {e['id']: e for e in json.loads(Path(sys.argv[1]).read_text())['elements']}
city = Path(sys.argv[2])


def local(geometry):
    return [((p['lon'] - LON) * MX, (p['lat'] - LAT) * MY) for p in geometry]


def lonlat(p):
    return [round(p[0] / MX + LON, 6), round(p[1] / MY + LAT, 6)]


def resample(line, step):
    out, carried = [line[0]], 0
    for a, b in zip(line, line[1:]):
        size, t = math.dist(a, b), step - carried
        while t <= size:
            out.append((a[0] + (b[0] - a[0]) * t / size, a[1] + (b[1] - a[1]) * t / size))
            t += step
        carried = size - (t - step)
    if math.dist(out[-1], line[-1]) > step * 0.3:
        out.append(line[-1])
    return out


def nearest(p, line):
    best = (math.inf, None)
    for a, b in zip(line, line[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)))
        q = (a[0] + t * dx, a[1] + t * dy)
        best = min(best, (math.dist(p, q), q))
    return best


def smooth(line, k):
    def mean(i):
        near = line[max(0, i - k):i + k + 1]
        return tuple(sum(p[c] for p in near) / len(near) for c in range(len(line[0])))
    return [mean(i) for i in range(len(line))]


def offset(line, by, other):
    """The line moved sideways by the given distance, away from the other road."""
    out = []
    for i, p in enumerate(line):
        a, b = line[max(0, i - 1)], line[min(len(line) - 1, i + 1)]
        size = math.dist(a, b)
        nx, ny = -(b[1] - a[1]) / size, (b[0] - a[0]) / size
        q = nearest(p, other)[1]
        if (q[0] - p[0]) * nx + (q[1] - p[1]) * ny > 0:
            nx, ny = -nx, -ny
        out.append((p[0] + nx * by, p[1] + ny * by))
    return out


def gaps(line):
    """Stretches along the line, in meters, where a side street crosses it."""
    far = [0]
    for a, b in zip(line, line[1:]):
        far.append(far[-1] + math.dist(a[:2], b[:2]))
    out = []
    for way in ways.values():
        # The links are the turns across the median.
        kind = way['tags'].get('highway', '').replace('_link', '')
        if way['id'] in AVENUE or kind not in WIDE:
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
                    out.append([round(at - WIDE[kind] / 2 - 1, 1), round(at + WIDE[kind] / 2 + 1, 1)])
    return sorted(out)


sea = local(ways[482580027]['geometry'])[::-1] + local(ways[482580028]['geometry'])[1:]
town = local(ways[34903274]['geometry']) + local(ways[42433659]['geometry'])[::-1][1:]
sea_line, town_line = smooth(resample(sea, 12), 2), smooth(resample(town, 12), 2)

marks = []
walk = offset(sea_line, ROAD + TOWARD_SEA / 2, town_line)
# The cycle path goes on the sea side. The app turns the map upside down (z grows southward), so its left is the map's right.
i = len(walk) // 2
right = (walk[i + 1][1] - walk[i - 1][1], -(walk[i + 1][0] - walk[i - 1][0]))
road = nearest(walk[i], sea_line)[1]
side = 1 if right[0] * (walk[i][0] - road[0]) + right[1] * (walk[i][1] - road[1]) > 0 else -1
marks.append({'id': 'orlaMar', 'model': 'waves', 'path': [lonlat(p) for p in walk], 'half': TOWARD_SEA / 2, 'bike': side * BIKE, 'lamps': True, 'gaps': gaps(walk)})
walk = offset(town_line, ROAD + TOWARD_TOWN / 2, sea_line)
marks.append({'id': 'orlaTerra', 'model': 'waves', 'path': [lonlat(p) for p in walk], 'half': TOWARD_TOWN / 2, 'gaps': gaps(walk)})

middle = []
for p in resample(sea, 10):
    apart, q = nearest(p, town)
    middle.append(((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (apart - 2 * ROAD) / 2))
runs, run = [], []
for p in smooth(middle, 1) + [(0, 0, 0)]:
    if p[2] >= 1.5:
        run.append(p)
    elif run:
        runs.append(run)
        run = []
for n, run in enumerate([r for r in runs if len(r) >= 4]):
    marks.append({'id': f'canteiro{n + 1}', 'model': 'median', 'path': [lonlat(p) + [round(p[2], 1)] for p in run], 'gaps': gaps(run)})


def along(line):
    far = [0]
    for a, b in zip(line, line[1:]):
        far.append(far[-1] + math.dist(a, b))
    return far


first, second = (local(ways[i]['geometry']) for i in MARTIM)
meet = first[-1]
walk = smooth(resample(first + second[::-1][1:], 6), 2)
far = along(walk)
middle = far[min(range(len(walk)), key=lambda i: math.dist(walk[i], meet))]
avenue = [local(w['geometry']) for w in ways.values() if w['tags'].get('name') in MARTIM_AVENUE]
# The models put across on the map's right of the way, since the app turns the map upside down. The sea is away from the avenue.
i = far.index(middle)
right = (walk[i + 1][1] - walk[i - 1][1], -(walk[i + 1][0] - walk[i - 1][0]))
road = min((nearest(walk[i], line) for line in avenue))[1]
side = -1 if right[0] * (road[0] - walk[i][0]) + right[1] * (road[1] - walk[i][1]) > 0 else 1
start = max(k for k in range(len(walk)) if far[k] <= middle - PLAZA_HALF)
end = min(k for k in range(len(walk)) if far[k] >= middle + PLAZA_HALF)
marks.append({'id': 'orlaMartim', 'model': 'waves', 'path': [lonlat(p) for p in walk], 'half': MARTIM_HALF, 'tone': 1, 'lamps': True,
              'gaps': [[round(far[start], 1), round(far[end], 1)]]})
marks.append({'id': 'orlaMartimPraca', 'model': 'martimPlaza', 'path': [lonlat(p) for p in walk[start:end + 1]], 'half': MARTIM_HALF, 'side': side,
              'start': round(far[start], 1)})


def spot(d, across):
    k = max(1, next(k for k in range(len(walk)) if far[k] >= d))
    a, b = walk[k - 1], walk[k]
    t = (d - far[k - 1]) / (far[k] - far[k - 1])
    size = math.dist(a, b)
    nx, ny = (b[1] - a[1]) / size * side, -(b[0] - a[0]) / size * side
    return (a[0] + (b[0] - a[0]) * t + nx * across, a[1] + (b[1] - a[1]) * t + ny * across)


luck = random.Random(475653958)
palms = [spot(d + luck.uniform(-1.2, 1.2), MARTIM_HALF + out + luck.uniform(-0.8, 0.8))
         for n, out in enumerate(GROVE_ROWS) for d in range(int(middle + GROVE[0]) + n * 3, int(middle + GROVE[1]), GROVE_STEP)]
marks.append({'id': 'orlaMartimCoqueiral', 'model': 'palmRows', 'path': [lonlat(p) for p in palms]})

for m in marks:
    m['from'] = BUILT
path = city / 'landmarks.json'
kept = [l for l in json.loads(path.read_text()) if not l['id'].startswith(('orla', 'canteiro'))]
path.write_text('[\n' + ',\n'.join('  ' + json.dumps(l, ensure_ascii=False) for l in kept + marks) + '\n]\n')
print(', '.join(f"{m['id']} {len(m['path'])} points, {len(m.get('gaps', []))} gaps" for m in marks))
