"""Put the forest of the headland south of the Rio Tabatinga into landmarks.json.
Usage: python tools/build_headland_forest.py <wood.json> <city folder>

wood.json is the Overpass answer for relation 7560181 (natural=wood), out geom. Sentinel-2 sees part of that forest in the
olive of dry and dead crowns, which the model would take for pasture, while the aerial pictures show closed canopy from the
river to the rocks. The relation is cut to the headland, holes and all, and the model grows full forest inside it.
Replaces its own entry on each run.
"""
import json, sys
from pathlib import Path

WOOD = 7560181
# The headland between the river mouth and the Galhetas: west, south, east, north.
BOX = (-45.2800, -23.5900, -45.2680, -23.5770)

relation = next(e for e in json.loads(Path(sys.argv[1]).read_text())['elements'] if e['id'] == WOOD)
city = Path(sys.argv[2])


def rings(role):
    """Join the member ways of a role end to end into closed rings."""
    parts = [[(p['lon'], p['lat']) for p in m['geometry']] for m in relation['members'] if m['role'] == role and m.get('geometry')]
    done = []
    while parts:
        ring = parts.pop()
        while ring[0] != ring[-1]:
            k = next((i for i, w in enumerate(parts) if ring[-1] in (w[0], w[-1])), None)
            if k is None:
                raise SystemExit(f'an {role} ring of {WOOD} does not close')
            way = parts.pop(k)
            ring += (way if way[0] == ring[-1] else way[::-1])[1:]
        done.append(ring)
    return done


def clip(ring):
    """Sutherland and Hodgman against BOX, which is convex."""
    west, south, east, north = BOX
    edges = [(lambda p: p[0] >= west, 0, west), (lambda p: p[0] <= east, 0, east), (lambda p: p[1] >= south, 1, south), (lambda p: p[1] <= north, 1, north)]
    out = ring[:-1]
    for inside, axis, value in edges:
        points, out = out, []
        for i, p in enumerate(points):
            q = points[i - 1]
            if inside(p) != inside(q):
                t = (value - q[axis]) / (p[axis] - q[axis])
                out.append(tuple(q[k] + (p[k] - q[k]) * t if k != axis else value for k in (0, 1)))
            if inside(p):
                out.append(p)
    return [[round(x, 6), round(y, 6)] for x, y in out]


kept = [r for r in (clip(r) for r in rings('outer') + rings('inner')) if len(r) >= 3]
path = city / 'landmarks.json'
landmarks = [l for l in json.loads(path.read_text()) if l['id'] != 'tabatingaForest']
west, south, east, north = BOX
landmarks.append({'id': 'tabatingaForest', 'model': 'woods', 'lon': round((west + east) / 2, 6), 'lat': round((south + north) / 2, 6), 'rings': kept})
path.write_text('[\n' + ',\n'.join('  ' + json.dumps(l, ensure_ascii=False) for l in landmarks) + '\n]\n')
print(len(kept), 'rings,', sum(map(len, kept)), 'points')
