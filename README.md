# Earth Time Machine

The Earth in 3D, through time, with one real place you can go into: Caraguatatuba, on the coast of São Paulo. Turn the planet, take it from today back to 4.5 billion years ago and watch the continents move, then click Caraguatatuba to land there at that same time.

Inside, fly over the whole city or stand on its beaches, and take the city back as well: it shrinks, the forest returns, the sea leaves, and then mountains, lava, desert and ice take its place.

The earlier idea is still here as the trip: a time machine that never leaves one spot. You pull a lever down through a core of rock, land in the deep past, and can only go forward until today.

Status: prototype, two places, English and Portuguese. Spanish, German and French are planned.

`/` opens the planet and `/city.html` the city. They pass each other the time and the language in the address: `?time=pangaea&lang=pt`. `/trip.html` opens the trip, in Caraguatatuba by default and in Campinas with `?place=campinas`. The pages link to each other.

## Run

```sh
npm start   # http://127.0.0.1:8444
npm test
```

No build step and no dependencies. It needs Node 24 for the tests, Python 3 for the local server and a browser with WebGL 2.

## The planet

| File | Job |
|---|---|
| `src/planet/timeline.js` | The times on offer, and which city time each one opens |
| `src/planet/camera.js` | Turning, zooming, flying and finding the point under the cursor |
| `src/planet/scene.js`, `src/planet/shaders.js` | The globe in WebGL 2: today's image, the maps of the past, ice, lava, clouds and air |
| `src/planet/main.js`, `src/planet/strings.js` | Controls and text, in Portuguese and English |
| `src/address.js` | What the planet and the city hand each other |
| `data/planet/` | Today's images, made by `tools/build_planet.py`, and the path of each continent, made by `tools/build-continents.mjs` |

Known limits: the maps of the past have one point every 28 km or so and one map every 5 million years, with a blend in between; before 540 million years ago there is no map and the globe is invented. Plants, deserts, clouds and the outline of the ice are illustration.

## The trip

| File | Job |
|---|---|
| `src/journey.js` | The rule of the trip: back only from today, forward only from the past |
| `src/scale.js` | Lever scale, true scale, pace of the return |
| `src/places.js` | The places on offer and the one in the address |
| `src/eras.js` | Blends a place's landscape between eras, and changes it during the impact |
| `src/shaders.js`, `src/renderer.js` | Landscape and globe, drawn in WebGL 2 |
| `src/silhouettes.js` | Plants, animals and canoe |
| `src/core.js`, `src/card.js`, `src/main.js` | Lever, card, and the loop that ties them together |
| `data/elevation/` | One elevation map every 5 million years, back to 540 million; the planet uses them too |
| `data/places/<id>/` | Everything about one place: stops, text, landscape, position and temperature through time |

## The city model

| File | Job |
|---|---|
| `src/city/timeline.js` | The times on offer and the blend between them |
| `src/city/relief.js` | Invented ground for the times whose relief nobody has measured |
| `src/city/camera.js` | Gaze, limits and flights between places |
| `src/city/scene.js`, `src/city/shaders.js` | Ground, water, buildings, streets, plants and dinosaurs in WebGL 2 |
| `src/city/main.js`, `src/city/strings.js` | Controls and text, in Portuguese and English |
| `data/city/caraguatatuba/` | Ground, buildings, streets, growth and colors, made by `tools/build_city.py`; `views.json` is written by hand |

`python tools/build_city.py <sources> data/city/caraguatatuba` rebuilds the data. The script lists the files it expects. It needs `numpy`, `scipy` and `pillow`.

Known limits: the ground has one point every 28 m; building heights are a satellite estimate, capped at 60 m; footprints that merge a whole block are cut into regular lots; walls, trees and palms are illustration. From 66 million years back the relief is invented and the card says so.

## Adding a place to the trip

```sh
node tools/build-track.mjs <lon> <lat> > data/places/<id>/track.json
python tools/build_climate.py <gmst_csv-grid.zip> data/places/<id>/track.json > data/places/<id>/climate.json
```

Then write `place.json`, `landscape.json` and one text file per language, and add the place to `src/places.js`. `src/eras.js` explains the landscape fields. The tests check structure, order, languages, landscape and temperatures.

`tools/build_elevation.py` rebuilds the maps from the 6-minute archive. The Python tools need `numpy`, `h5py` and `pillow`.

## What is real and what is not

Every card says whether it rests on direct evidence, a model or a hypothesis. Landscapes of the trip are illustrations; the city model starts from measured ground. Sources and open checks are in [SOURCES.md](SOURCES.md).
