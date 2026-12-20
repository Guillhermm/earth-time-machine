"""Put the woods on the south bank of the Rio Tabatinga into landmarks.json. Usage: python tools/build_bank_woods.py <near.json> <city folder>

near.json is an Overpass answer (out tags geom) with the river, the Estrada das Galhetas and the coastline around the mouth.
In Sentinel-2 the forest runs down to the water along the last 300 m of the river, between it and the road, and photos from
the beach show trees over the bank. The color picture the model reads is too coarse to see a strip that narrow, so its trees
are listed here, one every 5 m or so, kept off the water, the road and the sand. The entry is replaced on each run.
"""
import json, math, random, sys
from pathlib import Path

MX, MY = 111320 * math.cos(math.radians((-23.76 - 23.55) / 2)), 110760
LON, LAT = -45.2768, -23.5786
RIVER, ROAD, COAST = 359448843, 912232978, {523092630, 696375481, 696375482}
REACH, STEP = 300, 5.0
# Meters from the middle of each line that stay clear of trunks: half the width plus room for the crown.
OFF_RIVER, OFF_ROAD, OFF_COAST = 8, 7, 8

ways = {e['id']: e for e in json.loads(Path(sys.argv[1]).read_text())['elements']}
city = Path(sys.argv[2])


def local(way):
    return [((p['lon'] - LON) * MX, (p['lat'] - LAT) * MY) for p in ways[way]['geometry']]


def lonlat(p):
    return [round(p[0] / MX + LON, 6), round(p[1] / MY + LAT, 6)]


def near(p, line):
    """Distance to a polyline and the side of it the point is on, positive to the left of its direction."""
    best = (math.inf, 0)
    for a, b in zip(line, line[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]
        t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz or 1)))
        d = math.dist(p, (a[0] + dx * t, a[1] + dz * t))
        if d < best[0]:
            best = (d, math.copysign(1, dx * (p[1] - a[1]) - dz * (p[0] - a[0])))
    return best


river, road = local(RIVER), local(ROAD)
coast = [local(w) for w in COAST if w in ways]
# The last REACH meters of the river, walking up from the sea.
tail, walked = [river[-1]], 0
for a, b in zip(river[::-1], river[-2::-1]):
    walked += math.dist(a, b)
    tail.append(b)
    if walked > REACH:
        break
xs, zs = [p[0] for p in tail], [p[1] for p in tail]
# Woods grow on the road side of the river and the river side of the road.
road_side = near(road[len(road) // 2], tail)[1]
river_side = near(tail[len(tail) // 2], road)[1]
luck = random.Random(7)
trees = []
z = min(zs) - 40
while z < max(zs) + 40:
    x = min(xs) - 40
    while x < max(xs) + 40:
        p = (x + luck.uniform(-1.6, 1.6), z + luck.uniform(-1.6, 1.6))
        to_river, _ = near(p, tail)
        to_road, _ = near(p, road)
        to_whole, _ = near(p, river)
        between = to_river < 35 and near(p, tail)[1] == road_side and near(p, road)[1] == river_side
        on_land = all(near(p, line)[1] > 0 or near(p, line)[0] > 60 for line in coast)
        clear = to_whole > OFF_RIVER and to_road > OFF_ROAD and all(near(p, line)[0] > OFF_COAST for line in coast)
        if between and on_land and clear:
            trees.append(lonlat(p))
        x += STEP
    z += STEP

path = city / 'landmarks.json'
kept = [l for l in json.loads(path.read_text()) if l['id'] != 'tabatingaWoods']
kept.append({'id': 'tabatingaWoods', 'model': 'grove', 'path': trees})
path.write_text('[\n' + ',\n'.join('  ' + json.dumps(l, ensure_ascii=False) for l in kept) + '\n]\n')
print(len(trees), 'trees')
