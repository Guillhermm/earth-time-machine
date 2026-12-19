"""Build data/planet/wind.webp: the average wind that carries the clouds, longitude by latitude, every 2.5 degrees.

Usage: uv run --with netCDF4 --with pillow python tools/build_wind.py <uwnd.nc> <vwnd.nc> <output file>
Both files are the 1991-2020 monthly means by pressure level of the NCEP/NCAR Reanalysis 1.
Top half: red is the wind to the east, green to the north, blue the average to the east over all longitudes.
Bottom half: red and green hold invented storms, which turn the right way in each hemisphere.
Values are 128 plus four times the speed in m/s. Columns start at 180 W and rows at the north pole.
"""
import sys

import netCDF4
import numpy as np
from PIL import Image

LEVEL, STORMS, EARTH = 850, 90, 6371

east, north = (netCDF4.Dataset(path) for path in sys.argv[1:3])
level = list(east['level'][:]).index(LEVEL)
u, v = (np.roll(np.asarray(book[name][:, level]).mean(0), 72, 1) for book, name in ((east, 'uwnd'), (north, 'vwnd')))

lat, lon = np.meshgrid(np.radians(np.linspace(90, -90, 73)), np.radians(np.arange(144) * 2.5 - 180), indexing='ij')
rng = np.random.default_rng(850)
storms = np.zeros((2, 73, 144))
for k in range(STORMS):
    side = 1 if k % 2 else -1
    at = side * np.radians(np.clip(rng.normal(48, 14), 12, 74))
    around = rng.uniform(-np.pi, np.pi)
    reach = rng.uniform(500, 1000)
    # Fronts and lows near the poles are stronger than anything that forms in the tropics.
    speed = rng.uniform(7, 15) * np.sin(abs(at)) * (1 if rng.random() < 0.75 else -0.5)
    cosine = np.sin(lat) * np.sin(at) + np.cos(lat) * np.cos(at) * np.cos(lon - around)
    away = np.arccos(np.clip(cosine, -1, 1)) * EARTH / reach
    # Directions from the center, along the surface.
    x = np.cos(at) * np.sin(lon - around)
    y = np.sin(lat) * np.cos(at) * np.cos(lon - around) - np.cos(lat) * np.sin(at)
    size = np.maximum(np.hypot(x, y), 1e-6)
    pull = side * speed * away * np.exp((1 - away**2) / 2)
    storms += np.stack([-y / size * pull, x / size * pull])

flat = np.zeros((73, 144))
picture = np.concatenate([np.stack([u, v, np.repeat(u.mean(1, keepdims=True), 144, 1)], -1), np.stack([*storms, flat], -1)])
Image.fromarray(np.clip(np.round(128 + 4 * picture), 0, 255).astype(np.uint8)).save(sys.argv[3], lossless=True, quality=100, method=6)
print(picture.shape, np.abs(picture).max((0, 1)))
