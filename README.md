# Here, Before

A time machine that never leaves one spot. You stand in Caraguatatuba, on the coast of São Paulo, pull a lever down through a core of rock, and land in the deep past of that same place. From there the machine only goes forward, stopping along the way, until it reaches today.

Status: prototype, one place, English and Portuguese. Spanish, German and French are planned. So is a second place, Campinas.

## Run

```sh
npm start   # http://127.0.0.1:8444
npm test
```

No build step and no dependencies. It needs Node 24 for the tests, Python 3 for the local server and a browser with WebGL 2.

## How it works

| File | Job |
|---|---|
| `src/journey.js` | The rule of the trip: back only from today, forward only from the past |
| `src/scale.js` | Lever scale, true scale, pace of the return |
| `src/eras.js` | Colors and shape of the landscape at each age, blended in between |
| `src/shaders.js`, `src/renderer.js` | Landscape and globe, drawn in WebGL 2 |
| `src/silhouettes.js` | Plants, animals and canoe |
| `src/core.js`, `src/card.js`, `src/main.js` | Lever, card, and the loop that ties them together |
| `data/elevation/` | One elevation map every 5 million years, back to 540 million |
| `data/places/<id>/` | Everything about one place: stops, text, position and temperature through time |

## Adding a place

```sh
node tools/build-track.mjs <lon> <lat> > data/places/<id>/track.json
python tools/build_climate.py <gmst_csv-grid.zip> data/places/<id>/track.json > data/places/<id>/climate.json
```

Then write `place.json` and one text file per language. The tests check structure, order, languages and temperatures. Two parts are still tied to Caraguatatuba: the landscape in `src/eras.js` and the place chosen in `src/main.js`. They move into the place folder with the second place.

`tools/build_elevation.py` rebuilds the maps. The Python tools need `numpy`, `h5py` and `pillow`.

## What is real and what is not

Every card says whether it rests on direct evidence, a model or a hypothesis. Landscapes are illustrations. Sources and open checks are in [SOURCES.md](SOURCES.md).
