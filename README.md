# Here, Before

A time machine that never leaves one spot. You stand in Caraguatatuba, on the coast of São Paulo, or in Campinas, inland, pull a lever down through a core of rock, and land in the deep past of that same place. From there the machine only goes forward, stopping along the way, until it reaches today.

Status: prototype, two places, English and Portuguese. Spanish, German and French are planned.

Caraguatatuba opens by default. `?place=campinas` opens Campinas, and so does the link under the place name before a trip starts.

The whole of Caraguatatuba is also a 3D model at `/city.html`: fly between places, stand on the ground, and move the city from today to 21,000 years ago.

## Run

```sh
npm start   # http://127.0.0.1:8444 and http://127.0.0.1:8444/city.html
npm test
```

No build step and no dependencies. It needs Node 24 for the tests, Python 3 for the local server and a browser with WebGL 2.

## How it works

| File | Job |
|---|---|
| `src/journey.js` | The rule of the trip: back only from today, forward only from the past |
| `src/scale.js` | Lever scale, true scale, pace of the return |
| `src/places.js` | The places on offer and the one in the address |
| `src/eras.js` | Blends a place's landscape between eras, and changes it during the impact |
| `src/shaders.js`, `src/renderer.js` | Landscape and globe, drawn in WebGL 2 |
| `src/silhouettes.js` | Plants, animals and canoe |
| `src/core.js`, `src/card.js`, `src/main.js` | Lever, card, and the loop that ties them together |
| `data/elevation/` | One elevation map every 5 million years, back to 540 million |
| `data/places/<id>/` | Everything about one place: stops, text, landscape, position and temperature through time |

## The city model

| File | Job |
|---|---|
| `src/city/timeline.js` | The times on offer and the blend between them |
| `src/city/camera.js` | Gaze, limits and flights between places |
| `src/city/scene.js`, `src/city/shaders.js` | Ground, water, buildings, streets and trees in WebGL 2 |
| `src/city/main.js`, `src/city/strings.js` | Controls and text, in Portuguese and English |
| `data/city/caraguatatuba/` | Ground, buildings, streets, growth and colors, made by `tools/build_city.py`; `views.json` is written by hand |

`python tools/build_city.py <sources> data/city/caraguatatuba` rebuilds the data. The script lists the files it expects. It needs `numpy`, `scipy` and `pillow`.

Known limits: the ground has one point every 28 m, towers come out far too low, merged footprints turn some blocks into one big roof, and the model stops at 21,000 years. Older times need a relief that nobody has measured.

## Adding a place

```sh
node tools/build-track.mjs <lon> <lat> > data/places/<id>/track.json
python tools/build_climate.py <gmst_csv-grid.zip> data/places/<id>/track.json > data/places/<id>/climate.json
```

Then write `place.json`, `landscape.json` and one text file per language, and add the place to `src/places.js`. `src/eras.js` explains the landscape fields. The tests check structure, order, languages, landscape and temperatures.

`tools/build_elevation.py` rebuilds the maps. The Python tools need `numpy`, `h5py` and `pillow`.

## What is real and what is not

Every card says whether it rests on direct evidence, a model or a hypothesis. Landscapes of the trip are illustrations; the city model starts from measured ground. Sources and open checks are in [SOURCES.md](SOURCES.md).
