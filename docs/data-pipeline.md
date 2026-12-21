# Rebuilding the data

[README](../README.md) · [Shared code](shared.md) · [Planet](planet.md) · [City](city.md) · [Data pipeline](data-pipeline.md) · [Deploy](deploy.md)

## The city of Caraguatatuba

`python tools/build_city.py <sources> data/city/caraguatatuba` rebuilds the data. `tools/build_years.py`, `tools/build_water.py`, `tools/build_landmarks.py`, `tools/build_shore.py`, `tools/build_beach.py`, `tools/build_seafront.py <roads.json> data/city/caraguatatuba` and `tools/build_monuments.py` run after it, in this order, and then `python tools/build_gates.py <gated.json> <roads.json> data/city/caraguatatuba`. `python tools/build_tabatinga.py <tabatinga.json> data/city/caraguatatuba` comes once, right after it, followed by `python tools/build_courts.py <tabatinga.json> data/city/caraguatatuba`, which can run again any time; then come `python tools/tidy_buildings.py data/city/caraguatatuba` and `python tools/build_bank_woods.py <near.json> data/city/caraguatatuba`. `build_monuments.py` clears the guessed buildings from where the landmarks stand, along the walks and medians too, and levels the hilltop. `tidy_buildings.py` goes after every script that writes `buildings.bin`: it counts each street with the 1.8 m sidewalk the shader draws on each side, cuts back a front that reaches into it, pushes back a building when cutting would leave too little of it, and leaves out footprints standing in a river, reaching more than 1.5 m past the sidewalk or covering a larger neighbor. The first run, without sidewalks, took 88,660 buildings down to 71,432; the run with them took that to 70,332; a second run changes nothing. Each script lists the files it expects. `build_city.py` stores a one-way street one centimeter wider than its width, so the shader paints its middle line white instead of yellow; `python tools/mark_oneway.py <roads.json> data/city/caraguatatuba` puts that mark on a `roads.bin` made before the rule, without rebuilding anything else (3,018 of 33,325 stretches). After any of them, `node tools/write_sizes.mjs` brings the loading bar's list of sizes up to date. They need `numpy`, `scipy` and `pillow`, and `build_gates.py` also `matplotlib`.

## Adding a place to search

Add it to `src/places.js`, then run `node tools/build-places.mjs > data/places.json`, which asks the GPlates Web Service for its positions.

`tools/build_elevation.py` rebuilds the maps from the 6-minute archive. The Python tools need `numpy`, `h5py` and `pillow`.
