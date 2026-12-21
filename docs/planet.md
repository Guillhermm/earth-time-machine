# The planet

[README](../README.md) · [Shared code](shared.md) · [Planet](planet.md) · [City](city.md) · [Data pipeline](data-pipeline.md) · [Deploy](deploy.md)

| File | Job |
|---|---|
| `src/planet/timeline.js` | The times on offer, and which city time each one opens |
| `src/planet/camera.js` | Turning, zooming, flying and finding the point under the cursor |
| `src/planet/scene.js`, `src/planet/shaders.js` | The globe in WebGL 2: today's image, the maps of the past, ice, lava, clouds and air |
| `src/planet/main.js`, `src/planet/strings.js` | Movement and text, in Portuguese and English |
| `src/globe.js`, `src/track.js` | Shader helpers, and a position through time |
| `data/elevation/` | One elevation map every 5 million years, back to 540 million |
| `data/planet/` | Today's images, made by `tools/build_planet.py`, the northern ice of 21,000 years ago, made by `tools/build_ice.py`, the average wind, made by `tools/build_wind.py`, and the path of each continent, made by `tools/build-continents.mjs` |

The clouds are noise carried by the wind map, traced back in four steps per pixel. Wind would tear a single pattern apart, so two take turns. With reduced motion on, they stand still.

Known limits: the maps of the past have one point every 28 km or so and one map every 5 million years, with a blend in between; before 540 million years ago there is no map and the globe is invented. Plants, deserts, clouds and the outline of the older ice are illustration.
