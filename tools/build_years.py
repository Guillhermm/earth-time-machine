"""Build y1975.webp and y2000.webp, the ground of the city in those years, from Landsat.

Usage: python tools/build_years.py <source folder> <city folder>
The source folder holds 8-bit crops of the model's rectangle, 1088 x 777, named <year>_<band>.png:
1975 from LM02_L1TP_234076_19750216_02_T2 (green, red, nir08, nir09, rescaled 0 to 150) and
2000 from LE07_L2SP_218076_20000626_02_T1 (blue, green, red, nir08, swir16, rescaled 7000 to 20000).
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

src, city = Path(sys.argv[1]), Path(sys.argv[2])
BANDS = {1975: ['green', 'red', 'nir08', 'nir09'], 2000: ['blue', 'green', 'red', 'nir08', 'swir16']}
SIZE = (1632, 1164)
SMALL = (1088, 777)


def read(path, size, mode='RGB'):
    return np.asarray(Image.open(path).convert(mode).resize(size, Image.LANCZOS), 'f4') / 255


sharp = read(city / 'today.webp', SIZE)
soft = read(city / 'today.webp', SMALL)
ground = np.fromfile(city / 'ground.bin', '<i2').reshape(756, 1152) / 10
height = np.asarray(Image.fromarray(ground.astype('f4')).resize(SMALL, Image.BILINEAR))
land = height > 0.2
gy, gx = np.gradient(height, 30)
steep = np.hypot(gx, gy)


def widen(a):
    return np.stack([np.asarray(Image.fromarray(a[..., i].astype('f4')).resize(SIZE, Image.BICUBIC)) for i in range(a.shape[2])], 2)


# Today's boats, and a jetty that neither old picture shows, are smoothed out of the sea.
quiet = np.stack([nd.median_filter(np.where(land, np.nanmedian(np.where(land, np.nan, soft[..., i])), soft[..., i]), 31) for i in range(3)], 2)
thing = ~land & (np.abs(soft - quiet).max(2) > 0.07) & (nd.distance_transform_edt(~land) > 2)
water = widen(nd.gaussian_filter(nd.binary_dilation(thing, iterations=2).astype('f4'), 1)[..., None])
calm = sharp * (1 - water) + widen(quiet) * water

for year, names in BANDS.items():
    bands = np.stack([np.asarray(Image.open(src / f'{year}_{n}.png').convert('LA'), 'f4')[..., 0] / 255 for n in names], 2)
    red, nir = bands[..., names.index('red')], bands[..., names.index('nir08')]
    green = (nir - red) / (nir + red + 0.01)
    terms = np.concatenate([np.ones((*bands.shape[:2], 1)), bands, np.sqrt(bands), green[..., None]], 2)
    blurred = nd.gaussian_filter(soft, (1, 1, 0))
    fit = land & (steep < 0.25)
    keep = fit.copy()
    # Most of the land did not change, so the pixels that disagree are dropped and the colors fitted again.
    for _ in range(8):
        weights = np.linalg.lstsq(terms[keep], blurred[keep], rcond=None)[0]
        guess = terms @ weights
        off = np.abs(guess - blurred).max(2)
        keep = fit & (off < np.percentile(off[fit], 70))
    guess = np.clip(guess, 0.03, 0.95)
    # Very bright ground lies outside what was fitted and came out pink.
    guess[..., 0] = np.minimum(guess[..., 0], guess[..., 1] * 1.14)
    guess[..., 2] = np.minimum(guess[..., 2], guess[..., 1] * 0.96)
    # Slopes in forest then and now only differ in shadow: keep the sharper picture there.
    wooded = (blurred[..., 1] > blurred[..., 0] * 1.1) & (blurred[..., 0] < 0.25) & (green > np.percentile(green[land], 25))
    changed = np.clip((nd.gaussian_filter(off, 1) - 0.05) / 0.05, 0, 1) * land * np.where(wooded & (steep > 0.12), 0, 1)
    changed = nd.gaussian_filter(nd.grey_closing(changed, 3), 0.8)[..., None]
    share = np.clip(widen(changed), 0, 1)
    result = calm * (1 - share) + widen(guess) * share
    print(year, 'fit error', off[keep].mean().round(3), 'changed', float(changed[land].mean().round(3)))
    Image.fromarray((np.clip(result, 0, 1) * 255).astype('u1')).save(city / f'y{year}.webp', quality=82, method=6)
