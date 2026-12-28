"""Mark the highway in roads.bin. Usage: python tools/mark_highway.py <roads.json> <city folder>

A stretch of the state and federal roads is stored two centimeters wider, beside the one-way mark of mark_oneway.py, and the
shader keeps it paved in the years when other streets are drawn as earth. build_city.py writes the same mark; this script puts
it on a roads.bin made before it did. Each stretch is a piece of one way's edge, so both its ends lie on that way.

A link or a piece the map tags as a lesser road, where the highway stops at one end of it and starts again at the
other, is marked too (join_ends): otherwise the past would break the highway with earth. Only stretches of the highway with no
opening year are joined: where a new bypass has yet to open there is nothing to break.

The bypasses carry their year from build_city.py; the pieces of their interchanges that the map does not date by itself are
given it here too (interchange_years).
What is dated but only bridges two ends of the old highway on its own line stands in every time (keep_old_line). It also writes into bridges.bin the year each deck's road opens (date_decks), as
build_water.py does.
"""
import heapq, json, math, sys
from collections import defaultdict
from pathlib import Path
import numpy as np

WEST, EAST, SOUTH, NORTH = -45.56, -45.24, -23.76, -23.55
MX, MY = 111320 * math.cos(math.radians((SOUTH + NORTH) / 2)), 110760
WIDTH, DEPTH = (EAST - WEST) * MX, (NORTH - SOUTH) * MY
CELL = 50


def is_highway(tags):
    refs = tags.get('ref', '').split(';')
    return 'SP-055' in refs or 'SP-099' in refs or tags.get('highway', '').replace('_link', '') in ('motorway', 'trunk')


def bypass_year(tags):
    # The bypasses opened in 2023 and 2024, the new climb of the Tamoios in 2022.
    if '097/055' in tags.get('ref', '') or tags.get('name') == 'Rodovia Pelerson Soares Penido':
        return 2023
    return 2022 if '065/099' in tags.get('ref', '') else 0


def interchange_years(ways):
    """{way id: year} for what a bypass brought with it but the map's refs do not date: the roundabouts its ramps run into,
    the short ways that end on those, and the unnamed trunk links that go on from a dated one."""
    points = lambda way: {(p['lat'], p['lon']) for p in way['geometry']}
    long = lambda way: sum(math.hypot((b['lon'] - a['lon']) * MX, (b['lat'] - a['lat']) * MY) for a, b in zip(way['geometry'], way['geometry'][1:]))
    def on_points(year_of):
        found = defaultdict(int)
        for way in ways:
            for p in points(way):
                found[p] = max(found[p], year_of(way))
        return lambda way: max(found[p] for p in points(way))

    # A ramp has the year of the bypass it serves (build_city.py), and a roundabout that of the ramps that run into it.
    bypass = on_points(lambda way: bypass_year(way['tags']))
    link = lambda tags: tags.get('highway', '').endswith('_link') or (tags.get('highway') == 'trunk' and not tags.get('name'))
    served = {way['id']: bypass_year(way['tags']) or (bypass(way) if link(way['tags']) else 0) for way in ways}
    ramps = on_points(lambda way: served[way['id']])
    found = {}
    rings = [w for w in ways if w['tags'].get('junction') == 'roundabout' and not served[w['id']]]
    for way in rings:
        if ramps(way):
            found[way['id']] = ramps(way)
    # A ramp that only meets another ramp of the bypass goes with it.
    dated = [(points(way), served[way['id']]) for way in ways if way['tags'].get('highway') == 'trunk_link' and served[way['id']]]
    on_ring = {p: found[w['id']] for w in rings if w['id'] in found for p in points(w)}
    for way in ways:
        ends = [(way['geometry'][i]['lat'], way['geometry'][i]['lon']) for i in (0, -1)]
        years = [on_ring[p] for p in ends if p in on_ring]
        if not served[way['id']]:
            if years and way['id'] not in found and long(way) < 70:
                found[way['id']] = max(years)
            if way['tags'].get('highway') == 'trunk_link':
                near = [year for at, year in dated if at & points(way)]
                if near:
                    found[way['id']] = max(near)
    return found


def lying_on(roads, ways):
    """Which of the stretches lie on one of the ways."""
    grid = defaultdict(list)
    for way in ways:
        pts = [((p['lon'] - WEST) * MX, (NORTH - p['lat']) * MY) for p in way['geometry']]
        for a, b in zip(pts, pts[1:]):
            for gx in range(int(min(a[0], b[0]) // CELL), int(max(a[0], b[0]) // CELL) + 1):
                for gz in range(int(min(a[1], b[1]) // CELL), int(max(a[1], b[1]) // CELL) + 1):
                    grid[gx, gz].append((a, b))

    def on(p):
        for a, b in grid.get((int(p[0] // CELL), int(p[1] // CELL)), []):
            dx, dz = b[0] - a[0], b[1] - a[1]
            t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz or 1)))
            if math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz) < 0.6:
                return True
        return False

    found = np.zeros(len(roads), bool)
    for i, row in enumerate(roads):
        a = (row[0] / 65535 * WIDTH, row[1] / 65535 * DEPTH)
        b = (row[2] / 65535 * WIDTH, row[3] / 65535 * DEPTH)
        # A side street starts on the highway, so both ends and the middle must lie on it.
        found[i] = on(a) and on(b) and on(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2))
    return found


def join_ends(roads, reach=150):
    """Mark the shortest run of other stretches, up to reach meters, between two places where the highway stops.
    roads: uint16, six to a stretch."""
    scale = np.array([WIDTH, DEPTH]) / 65535
    touching = defaultdict(list)
    for i, row in enumerate(roads):
        a, b = (int(row[0]), int(row[1])), (int(row[2]), int(row[3]))
        length = math.hypot(*((row[2:4].astype(float) - row[0:2]) * scale))
        touching[a].append((b, i, length))
        touching[b].append((a, i, length))
    highway = roads[:, 4] % 4 >= 2
    old = highway & (roads[:, 5] == 0)
    ends = {p for p, out in touching.items() if sum(bool(old[i]) for _, i, _ in out) == 1}
    joined = set()
    for start in sorted(ends):
        best, queue = {start: 0}, [(0, start, [])]
        while queue:
            far, p, path = heapq.heappop(queue)
            if p != start and p in ends:
                joined.update(path)
                break
            for q, i, length in touching[p]:
                if not highway[i] and far + length < min(reach, best.get(q, reach)):
                    best[q] = far + length
                    heapq.heappush(queue, (far + length, q, path + [i]))
    for i in joined:
        roads[i, 4] += 2
    return len(joined)


def keep_old_line(roads, reach=400, stray=10):
    """A dated run of the highway that only bridges two ends of the old one, in a straight enough line, is a road rebuilt where
    it already ran: it loses its year and stands in every time. A new alignment leaves the line and keeps it."""
    scale = np.array([WIDTH, DEPTH]) / 65535
    touching, old = defaultdict(list), defaultdict(int)
    for i, row in enumerate(roads):
        if row[4] % 4 < 2:
            continue
        a, b = (int(row[0]), int(row[1])), (int(row[2]), int(row[3]))
        if row[5]:
            length = math.hypot(*((row[2:4].astype(float) - row[0:2]) * scale))
            touching[a].append((b, i, length))
            touching[b].append((a, i, length))
        else:
            old[a] += 1
            old[b] += 1
    ends = {p for p, count in old.items() if count == 1}
    rebuilt = set()
    for start in sorted(ends & set(touching)):
        best, queue = {start: 0}, [(0, start, [], [start])]
        while queue:
            far, p, path, through = heapq.heappop(queue)
            if p != start and p in ends:
                a, b = np.array(start) * scale, np.array(p) * scale
                way = (b - a) / max(math.hypot(*(b - a)), 1e-9)
                off = np.array(through) * scale - a
                if max(abs(off[:, 0] * way[1] - off[:, 1] * way[0])) < stray:
                    rebuilt.update(path)
                break
            for q, i, length in touching[p]:
                if far + length < min(reach, best.get(q, reach)):
                    best[q] = far + length
                    heapq.heappush(queue, (far + length, q, path + [i], through + [q]))
    for i in rebuilt:
        roads[i, 5] = 0
    return len(rebuilt)


def date_decks(decks, roads):
    """Write into each deck of bridges.bin the year the first road running along it opens, 0 for none or for one without a date."""
    scale = np.array([WIDTH, DEPTH]) / 65535
    a, b = roads[:, 0:2] * scale, roads[:, 2:4] * scale
    way = b - a
    way /= np.maximum(np.hypot(*way.T), 1e-9)[:, None]
    for deck in decks:
        start, end = deck[0:2] * scale, deck[2:4] * scale
        middle, along = (start + end) / 2, (end - start) / max(np.hypot(*(end - start)), 1e-9)
        t = np.clip(((middle - a) * (b - a)).sum(1) / np.maximum(((b - a) ** 2).sum(1), 1e-9), 0, 1)
        years = roads[(np.abs(way @ along) > 0.8) & (np.hypot(*(a + (b - a) * t[:, None] - middle).T) < 8), 5]
        deck[5] = years.min() if len(years) else 0


def mark(roads, ways):
    """The highway's mark, the years of the interchanges and the joins, written into the rows: build_city.py's and this tool's."""
    highway = lying_on(roads, [w for w in ways if w.get('tags', {}).get('tunnel') != 'yes' and is_highway(w.get('tags', {}))])
    roads[:, 4] = roads[:, 4] // 100 * 100 + roads[:, 4] % 2 + 2 * highway
    for year in (2022, 2023):
        those = {i for i, y in interchange_years(ways).items() if y == year}
        roads[lying_on(roads, [w for w in ways if w['id'] in those]) & (roads[:, 5] == 0), 5] = year
    joined = join_ends(roads)
    keep_old_line(roads)
    return highway.sum(), joined


def main():
    ways = json.loads(Path(sys.argv[1]).read_text())['elements']
    path = Path(sys.argv[2]) / 'roads.bin'
    roads = np.fromfile(path, '<u2').reshape(-1, 6)
    highway, joined = mark(roads, ways)
    roads.tofile(path)
    decks = np.fromfile(path.with_name('bridges.bin'), '<u2').reshape(-1, 6)
    date_decks(decks, roads)
    decks.tofile(path.with_name('bridges.bin'))
    print(highway, 'of', len(roads), 'stretches on the highway, and', joined, 'that join two ends of it')


if __name__ == '__main__':
    main()
