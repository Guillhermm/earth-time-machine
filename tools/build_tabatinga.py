"""Dress Tabatinga after photos and a drone video of the beach. Usage: python tools/build_tabatinga.py <tabatinga.json> <city folder>

Runs after build_gates.py, as often as wanted. tabatinga.json is an Overpass answer (out tags geom) with leisure, building and amenity
ways between -23.58, -45.296 and -23.564, -45.27. Two things change. Inside Costa Verde, the buildings near the hotel take the
tiled style (2), and the rest become white houses of two stories (style 4). Every mapped pool goes to pools.json, read like
landmarks.json, in groups small enough to skip when out of view.
"""
import json, math, sys
from pathlib import Path

import numpy as np
from scipy import ndimage as nd
from scipy.spatial import ConvexHull

TILED, MODERN, STYLE = 2, 4, 4096
TWO_STORIES, GROUP = 6.8, 200
COSTA_VERDE, HOTEL = (-45.2906, -45.2738, -23.5758, -23.5664), -45.2868
TIP = (-45.2931, -23.5744)
city = Path(sys.argv[2])
meta = json.loads((city / 'city.json').read_text())
WIDTH, DEPTH = meta['width'], meta['depth']
west, north, lon_size, lat_size = meta['west'], meta['north'], meta['east'] - meta['west'], meta['north'] - meta['south']
local = lambda lon, lat: np.array([(lon - west) / lon_size * WIDTH, (north - lat) / lat_size * DEPTH])

table = np.fromfile(city / 'buildings.bin', '<u2').reshape(-1, 8)
lon, lat = west + table[:, 0] / 65535 * lon_size, north - table[:, 1] / 65535 * lat_size
w, e, s, n = COSTA_VERDE
style, tall = table[:, 6] // STYLE, table[:, 5] / 100
within = (lon > w) & (lon < e) & (lat > s) & (lat < n) & (style >= 3)
# The concrete block by the hotel is the only tall one there, and keeps its height.
flats, homes = within & (lon < HOTEL) & (tall < 16), within & (lon >= HOTEL)
table[flats, 6] += (TILED - style[flats]) * STYLE
table[flats, 5] = np.clip(tall[flats], 6, 13) * 100
table[homes, 6] += (MODERN - style[homes]) * STYLE
table[homes, 5] = np.clip(tall[homes], 3.4, TWO_STORIES) * 100
table.tofile(city / 'buildings.bin')

shapes = []
for way in json.loads(Path(sys.argv[1]).read_text())['elements']:
    if way.get('tags', {}).get('leisure') == 'swimming_pool' and way['type'] == 'way':
        line = np.array([local(p['lon'], p['lat']) for p in way['geometry'] if p])
        shapes.append(line[:-1] if np.allclose(line[0], line[-1]) else line)
at_tip = [np.hypot(*(l.mean(0) - local(*TIP))) < 25 for l in shapes]


def place(middle):
    return {'lon': round(west + middle[0] / WIDTH * lon_size, 6), 'lat': round(north - middle[1] / DEPTH * lat_size, 6)}


def around(lines, middle):
    return [np.round(l - middle, 2).tolist() for l in lines]


groups = {}
for line, tip in zip(shapes, at_tip):
    if not tip:
        groups.setdefault(tuple((line.mean(0) // GROUP).astype(int)), []).append(line)
listed = []
for lines in groups.values():
    middle = np.concatenate(lines).mean(0)
    listed.append({'id': f'pools{len(listed) + 1}', 'model': 'pools', **place(middle), 'from': 2001, 'shapes': around(lines, middle)})
tip = [l for l, yes in zip(shapes, at_tip) if yes]
middle = np.concatenate(tip).mean(0)
ring = np.concatenate([l + 6.5 * np.array([math.cos(a), math.sin(a)]) for l in tip for a in np.arange(0, 6.28, 0.785)])
deck = ring[ConvexHull(ring).vertices]
# A straight side every few meters is enough for a wall.
kept = [deck[0]]
for p in deck[1:]:
    if np.hypot(*(p - kept[-1])) > 4:
        kept.append(p)
ground = np.fromfile(city / 'ground.bin', '<i2').reshape(meta['ground']['rows'], meta['ground']['cols']) / 10
height = lambda p: nd.map_coordinates(ground, [[p[1] / DEPTH * ground.shape[0] - 0.5], [p[0] / WIDTH * ground.shape[1] - 0.5]], order=1)[0]
# The deck is level, so it clears the highest ground under it.
top = max(height(p) for p in deck) - height(middle) + 0.5
inland = local(-45.2928, -23.57411) - middle
inland /= np.hypot(*inland)
side = np.array([-inland[1], inland[0]])
tents = [np.round(inland * 10.5 + side * k, 2).tolist() for k in (-3, 3)]
listed.append({'id': 'poolTerrace', 'model': 'poolTerrace', **place(middle), 'from': 2003, 'shapes': around(tip, middle), 'deck': around([np.array(kept)], middle)[0], 'tents': tents, 'top': round(float(top), 2)})
(city / 'pools.json').write_text('[\n' + ',\n'.join('  ' + json.dumps(l) for l in listed) + '\n]\n')
print(int(flats.sum()), 'tiled,', int(homes.sum()), 'houses,', len(shapes), 'pools in', len(listed), 'groups,', len(tip), 'on the terrace')
