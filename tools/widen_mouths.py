"""Widen the last meters of the rivers listed in places.WIDENS on a streams.bin made before them, without rebuilding anything
else, as build_water.py now does. Usage: python tools/widen_mouths.py <city folder>

A river is found by the end of its MOUTHS line: the stretches of its width or wider that chain back from the one ending
nearest to it, through shared ends.
Running it again changes nothing.
"""
import json, sys
from pathlib import Path

import numpy as np

from places import MOUTHS, WIDENS, wide_at

NAMED = {'Rio Tabatinga': 10}
city = Path(sys.argv[1])
meta = json.loads((city / 'city.json').read_text())
west, north, lon_size, lat_size = meta['west'], meta['north'], meta['east'] - meta['west'], meta['north'] - meta['south']
rows = np.fromfile(city / 'streams.bin', '<u2').reshape(-1, 6).astype('f8')
for name in WIDENS:
    lon, lat = MOUTHS[name][-1]
    end = np.array([(lon - west) / lon_size * 65535, (north - lat) / lat_size * 65535])
    ours = rows[:, 4] >= NAMED[name] * 100
    # The last stretch is cut where the sand dries out, short of the end of the line: the one ending nearest to it.
    gap = np.where(ours, np.hypot(*(rows[:, 2:4] - end).T), np.inf)
    chain, at = [], int(np.argmin(gap))
    while at is not None:
        chain.append(at)
        prior = np.flatnonzero(ours & (np.abs(rows[:, 2:4] - rows[at, 0:2]).max(1) < 1))
        at = prior[0] if len(prior) else None
    # Meters still to run to the end, from the size of each stretch on the ground.
    size = np.hypot((rows[chain, 2] - rows[chain, 0]) / 65535 * meta['width'], (rows[chain, 3] - rows[chain, 1]) / 65535 * meta['depth'])
    # As build_water.py counts it, to the end of the line, past the last stretch drawn.
    left = np.concatenate([[0], np.cumsum(size)[:-1]]) + gap[chain[0]] / 65535 * meta['width']
    rows[chain, 4] = np.round(wide_at(name, NAMED[name], left) * 100)
    print(name, len(chain), 'stretches,', int((left < WIDENS[name][1]).sum()), 'widened')
rows.astype('<u2').tofile(city / 'streams.bin')
