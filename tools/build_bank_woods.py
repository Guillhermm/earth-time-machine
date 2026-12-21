"""Put the woods and the granite ledge on the south bank of the Rio Tabatinga into landmarks.json.
Usage: python tools/build_bank_woods.py <near.json> <city folder>

near.json is an Overpass answer (out tags geom) with the river, the Estrada das Galhetas and the coastline around the mouth.
In Sentinel-2 the forest runs down to the water along the last 300 m of the river, between it and the road, as far as the
corner where the river leaves it for the open sand, and from there along the foot of the headland. Photos taken from the
river show a bare granite ledge sloping straight out of the water under the trees, and going on past the corner along the
foot of the woods to the rocks of the point; further up the river the bank is earth. The color picture the model reads is
too coarse to see a strip that narrow, so the trees are listed here, one every 4.5 m or so, kept off the water, the road,
the sand and the ledge. The ones nearest the water lean out over it, and a row stands along the back of the ledge, where the
photos show the trees hanging over the rock. Both entries are replaced on each run.
"""
import json, math, random, struct, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from places import MOUTHS

MX, MY = 111320 * math.cos(math.radians((-23.76 - 23.55) / 2)), 110760
LON, LAT = -45.2768, -23.5786
RIVER, ROAD, COAST = 359448843, 912232978, {523092630, 696375481, 696375482}
REACH, STEP = 300, 4.5
# Where the forest ends at the river in Sentinel-2: the second point of the mouth.
CORNER = MOUTHS['Rio Tabatinga'][1]
# The river is 10 m wide in the model upstream and wider at the mouth. The ledge's line runs this far outside the bank drawn in
# streams.bin, and its foot reaches into the water.
HALF_RIVER = 5
OUTSIDE = -1.5
# Meters from the middle of each line that stay clear of trunks. Crowns lean over the water and the road, as they do there.
OFF_RIVER, OFF_ROAD, OFF_COAST = 8, 7, 3
# The ledge runs this far up the bank from the corner, and its bare face reaches this far inland, to the forest floor past its
# crest; the row behind it stands this far from its line, one tree every EDGE_STEP, so the crowns hang over the rock.
LEDGE_UP, LEDGE_DEEP = 260, 5.4
# The granite shows only this far up from the corner; above it the bank is earth under the forest.
ROCK_UP = 42
# Past the corner the granite goes on along the foot of the woods, as the photos from the river show, to where the rocks of
# the point begin in the aerial pictures, this far along the coastline. Its foot stands this far out of the coastline's line.
COAST_RUN, COAST_OUT = 165, 1.0
EDGE, EDGE_STEP = 6.5, 3.4
# Trees this near the bank or the shore lean toward the water.
LEAN = 14
# Along the foot of the headland the woods go on this far from the corner.
HEADLAND = 90

ways = {e['id']: e for e in json.loads(Path(sys.argv[1]).read_text())['elements']}
city = Path(sys.argv[2])
bounds = json.loads((city / 'city.json').read_text())


def local(points):
    return [((lon - LON) * MX, (lat - LAT) * MY) for lon, lat in points]


def way(i):
    return local((p['lon'], p['lat']) for p in ways[i]['geometry'])


def lonlat(p):
    return [round(p[0] / MX + LON, 6), round(p[1] / MY + LAT, 6)]


def lonlat_back(t):
    return ((t[0] - LON) * MX, (t[1] - LAT) * MY)


def near(p, line):
    """Distance to a polyline, the side of it the point is on (positive to the left of its direction) and how far along."""
    best, walked = (math.inf, 0, 0), 0
    for a, b in zip(line, line[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]
        size = math.hypot(dx, dz) or 1
        t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / size**2))
        d = math.dist(p, (a[0] + dx * t, a[1] + dz * t))
        if d < best[0]:
            best = (d, math.copysign(1, dx * (p[1] - a[1]) - dz * (p[0] - a[0])), walked + t * size)
        walked += size
    return best


def at(line, far):
    """The point far meters along a polyline and the unit vector to its left there."""
    for a, b in zip(line, line[1:]):
        size = math.dist(a, b)
        if far <= size or b is line[-1]:
            t = far / size
            dx, dz = (b[0] - a[0]) / size, (b[1] - a[1]) / size
            return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), (-dz, dx)
        far -= size


def drawn_streams():
    """The stretches of river the model draws, from streams.bin, in local meters with their half width."""
    raw = (city / 'streams.bin').read_bytes()
    rows = struct.unpack(f'<{len(raw) // 2}H', raw)
    lon = lambda v: bounds['west'] + v / 65535 * (bounds['east'] - bounds['west'])
    lat = lambda v: bounds['north'] - v / 65535 * (bounds['north'] - bounds['south'])
    out = []
    for k in range(0, len(rows), 6):
        a, b = local([(lon(rows[k]), lat(rows[k + 1])), (lon(rows[k + 2]), lat(rows[k + 3]))])
        if math.dist(a, (0, 0)) < 600:
            out.append((a, b, rows[k + 4] / 200))
    return out


def off_water(p):
    """Meters from p to the edge of the nearest drawn river."""
    return min(near(p, [a, b])[0] - half for a, b, half in streams)


river, road = way(RIVER), way(ROAD)
streams = drawn_streams()
river += local(MOUTHS['Rio Tabatinga'])
coast = [way(w) for w in COAST if w in ways]
corner = local([CORNER])[0]
_, _, corner_far = near(corner, river)
road_side = near(road[len(road) // 2], river)[1]
river_side = near(corner, road)[1]

# The ledge: its line follows the bank, ordered so that the land lies on its right, as the model expects.
ledge = []
for far in range(int(corner_far - LEDGE_UP), int(corner_far) + 1):
    (x, z), (lx, lz) = at(river, far)
    half = min(streams, key=lambda s: near((x, z), [s[0], s[1]])[0])[2]
    ledge.append((x + lx * road_side * (half + OUTSIDE), z + lz * road_side * (half + OUTSIDE)))
if road_side > 0:
    ledge.reverse()
assert math.dist(ledge[0], corner) < 15, 'the ledge should start at the corner'
# The coastline that runs from the river down the foot of the headland, with the land on its left.
foot = max(coast, key=len)
_, _, from_corner = near(ledge[0], foot)
seaward = -1
shore = []
for far in range(int(from_corner) + 6, int(from_corner + COAST_RUN) + 1):
    (x, z), (lx, lz) = at(foot, far)
    shore.append((x + lx * seaward * COAST_OUT, z + lz * seaward * COAST_OUT))
# Walked back toward the corner the land is on the right; the turn at the corner is rounded over a few meters.
joined = shore[::-1] + ledge
for _ in range(3):
    joined = [joined[0]] + [p for a, b in zip(joined, joined[1:]) for p in ((a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25), (a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75))] + [joined[-1]]
ledge, walked = [joined[0]], 0.0
for p in joined[1:]:
    if math.dist(p, ledge[-1]) >= 1.0:
        ledge.append(p)
corner_at = near(local([CORNER])[0], ledge)[2]
# Meters along the ledge's line where the granite shows: all along the coast and up the river as far as ROCK_UP.
granite = [0, round(corner_at + ROCK_UP)]

def toward_water(p):
    """The heading, in degrees, from p to the nearest point of the river or the shore, in the model's frame, where z runs south."""
    best = min((math.dist(p, q), q) for line in [river, *coast] for a, b in zip(line, line[1:]) for q in [a, b, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)])[1]
    return round(math.degrees(math.atan2(-(best[1] - p[1]), best[0] - p[0])) % 360, 1)


luck = random.Random(7)
trees = []
far = 1.0
while far < len(ledge) - 2:
    (x, z), (lx, lz) = at(ledge, far + luck.uniform(-0.8, 0.8))
    # The land lies on the right of the ledge's line.
    back = EDGE + luck.uniform(-0.6, 0.9)
    p = (x - lx * back, z - lz * back)
    if near(p, road)[0] > OFF_ROAD and off_water(p) > 3:
        # Straight out over the rock, which this close to it is not always toward the nearest point of the river.
        trees.append([*lonlat(p), round(math.degrees(math.atan2(-(z - p[1]), x - p[0])) % 360, 1)])
    far += EDGE_STEP
xs = [p[0] for p in river[-40:]] + [corner[0] - HEADLAND, corner[0] + 60]
zs = [p[1] for p in river[-40:]] + [corner[1] - HEADLAND, corner[1] + 40]
z = min(zs) - 40
while z < max(zs) + 40:
    x = min(xs) - 40
    while x < max(xs) + 40:
        p = (x + luck.uniform(-1.4, 1.4), z + luck.uniform(-1.4, 1.4))
        to_river, side, along = near(p, river)
        to_road, road_flank, _ = near(p, road)
        upstream = corner_far - REACH < along < corner_far + 1
        bank = upstream and to_river < 35 and side == road_side and road_flank == river_side
        foot = math.dist(p, corner) < HEADLAND and road_flank == river_side and side == road_side
        # The coastline comes in several ways; the side of the nearest one says land or sea.
        shore, land_side, _ = min(near(p, line) for line in coast)
        on_land = land_side > 0 or shore > 60
        clear = to_river > OFF_RIVER and off_water(p) > OFF_RIVER - HALF_RIVER and to_road > OFF_ROAD and all(near(p, line)[0] > OFF_COAST for line in coast)
        # Trunks keep off the bare face of the ledge; behind its crest they may stand.
        rock, _, _ = near(p, ledge)
        if (bank or foot) and on_land and clear and rock > LEDGE_DEEP and min(math.dist(p, lonlat_back(t)) for t in trees[:200] or [[0, 0]]) > 3:
            trees.append([*lonlat(p), toward_water(p)] if min(to_river - HALF_RIVER, shore) < LEAN else lonlat(p))
        x += STEP
    z += STEP

path = city / 'landmarks.json'
kept = [l for l in json.loads(path.read_text()) if l['id'] not in ('tabatingaWoods', 'tabatingaLedge')]
kept.append({'id': 'tabatingaWoods', 'model': 'grove', 'path': trees})
kept.append({'id': 'tabatingaLedge', 'model': 'ledge', 'path': [lonlat(p) for p in ledge], 'rock': granite, 'beach': round(corner_at)})
path.write_text('[\n' + ',\n'.join('  ' + json.dumps(l, ensure_ascii=False) for l in kept) + '\n]\n')
print(len(trees), 'trees,', len(ledge), 'points of ledge')
