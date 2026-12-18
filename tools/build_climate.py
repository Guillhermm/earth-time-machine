"""Modeled temperature for a place through time, next to the global mean.

Usage: python build_climate.py <gmst_csv-grid.zip> <track.json> > climate.json

Each row is [age in Ma, global mean in C, mean at the place in C].
"""
import io
import json
import re
import sys
import zipfile

import numpy as np


def load_grid(raw):
    rows = np.genfromtxt(io.BytesIO(raw), delimiter=",")
    return rows


def main():
    archive, track_path = sys.argv[1:3]
    track = {age: (lon, lat) for age, lon, lat in json.load(open(track_path))}
    ages = sorted(track)
    out = []
    with zipfile.ZipFile(archive) as z:
        names = [n for n in z.namelist() if re.search(r"\d+_temp\.csv$", n) and "MACOSX" not in n]
        for name in names:
            age = int(re.search(r"(\d+)_temp", name).group(1))
            if age > ages[-1]:
                continue
            grid = load_grid(z.read(name))
            if grid.shape != (181, 361):
                raise SystemExit(f"{name}: unexpected grid {grid.shape}")
            lats = np.linspace(90, -90, 181)
            weights = np.cos(np.radians(lats))
            mean = float(np.average(grid[:, :360].mean(axis=1), weights=weights))
            lon = np.interp(age, ages, [track[a][0] for a in ages])
            lat = np.interp(age, ages, [track[a][1] for a in ages])
            local = float(grid[round(90 - lat), round(lon + 180)])
            out.append([age, round(mean, 1), round(local, 1)])
    out.sort()
    print("[\n" + ",\n".join("  " + json.dumps(r) for r in out) + "\n]")


if __name__ == "__main__":
    main()
