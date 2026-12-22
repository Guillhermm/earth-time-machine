#!/usr/bin/env python3
"""Levels single cells of ground.bin where the surface model read a roof or a crown as ground, on lots where the street photos show no
rise: a correction by eye, not a measurement.
Run it after build_city.py and before the tools that read the ground. Running it twice changes nothing."""
import json
from pathlib import Path

import numpy as np

city = Path(__file__).resolve().parent.parent / 'data/city/caraguatatuba'
meta = json.loads((city / 'city.json').read_text())
COLS, ROWS = meta['ground']['cols'], meta['ground']['rows']
# Longitude and latitude of each, checked by eye against street photos.
SPIKES = [(-45.27541, -23.57680), (-45.27569, -23.57681), (-45.27542, -23.57708)]

ground = np.fromfile(city / 'ground.bin', '<i2').reshape(ROWS, COLS)
for lon, lat in SPIKES:
    col = int((lon - meta['west']) / (meta['east'] - meta['west']) * COLS)
    row = int((meta['north'] - lat) / (meta['north'] - meta['south']) * ROWS)
    around = np.delete(ground[row - 1:row + 2, col - 1:col + 2].ravel(), 4)
    ground[row, col] = min(ground[row, col], int(np.median(around)))
ground.tofile(city / 'ground.bin')
