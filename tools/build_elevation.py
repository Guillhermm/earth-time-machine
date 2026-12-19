"""Turn the PALEOMAP elevation archive into one small grayscale image per age.

Usage: python build_elevation.py <6minX6min_PaleoDEMS_nc.zip> <output_dir>

Elevation is stored as 128 + sign * 127 * sqrt(|meters| / 6000), which spends
most of the 8 bits near sea level, where the coastlines are.
"""
import io
import re
import sys
import zipfile
from multiprocessing import Pool

import h5py
import numpy as np
from PIL import Image

SIZE = (1440, 720)


def encode(meters):
    scaled = np.sqrt(np.clip(np.abs(meters) / 6000, 0, 1))
    return np.round(128 + np.sign(meters) * 127 * scaled).astype("uint8")


def convert(job):
    archive, name, out = job
    age = int(re.search(r"_(\d+)Ma", name).group(1))
    with zipfile.ZipFile(archive) as z, h5py.File(io.BytesIO(z.read(name)), "r") as f:
        grid = np.asarray(f["z"], dtype="float32")
        lat = np.asarray(f["lat" if "lat" in f else "latitude"])
    if lat[0] < lat[-1]:
        grid = grid[::-1]
    grid = np.nan_to_num(grid)
    small = np.asarray(Image.fromarray(grid).resize(SIZE, Image.BOX))
    Image.fromarray(encode(small)).save(f"{out}/{age}.webp", quality=88, method=4)
    return age


def main():
    archive, out = sys.argv[1:3]
    with zipfile.ZipFile(archive) as z:
        names = [n for n in z.namelist() if n.endswith(".nc") and "__MACOSX" not in n]
    with Pool(4) as pool:
        ages = sorted(pool.map(convert, [(archive, n, out) for n in names]))
    print(ages)


if __name__ == "__main__":
    main()
