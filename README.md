# Earth Time Machine

**[earthtimemachine.zenus.systems](https://earthtimemachine.zenus.systems)** · Portuguese title: *Máquina do Tempo da Terra*

A way to look at the past of the planet on a scientific footing, and to show plainly what is concrete evidence and what is hypothesis.

Turn the Earth in 3D and take it from today back to 4.5 billion years ago: the continents drift, oceans open and close, ice comes and goes. Then go down into a real place at that same moment. For now that place is Caraguatatuba, on the coast of São Paulo, Brazil: fly over the city or stand on its beaches, and take it back as well. The city shrinks, the forest returns, the sea leaves, and then mountains, lava, desert and ice take its place.

## Evidence or hypothesis

Everything on screen is labeled. "How we know" lists, for each time, every claim the scene makes, at one of four levels:

| Level | Meaning |
|---|---|
| **Evidence** | Something found, measured or dated |
| **Reconstruction** | A model fitted to the evidence |
| **Hypothesis** | An accepted or debated explanation, without direct proof |
| **Illustration** | Drawn for this app |

Each claim also says how it was dated and where it comes from. Nothing is called evidence without a source, and the tests enforce it. The sources, and the claims still open to checking, are in [SOURCES.md](SOURCES.md).

The aim is that anyone can see how much of the picture rests on measurements and how much on models, inference or drawing.

## Why it exists

The idea came from a conversation between Guilherme Almeida Zeni and his friend Kaue Melo about the philosophy of science: what a hypothesis is, and what happens when science is treated as absolute truth that cannot be questioned, when hypotheses so often carry what people already believe. They used geology as the object of that discussion. That is why each claim on screen says whether it is evidence, reconstruction, hypothesis or illustration.

## Every place, the same way

Each city model follows the same rule as the planet: show the place at each time, and say claim by claim how it is known. Caraguatatuba is the first and so far the only one in 3D. Other cities can already be found in search and are shown on the globe, where they stood at each time.

The goal is a community that models places together: people who know a place, its rocks, its rivers, its archaeology or its history, adding what the sources support, until each place shows as fully as science allows how it changed over time.

## Status

Prototype, in English and Portuguese. One city in 3D.

Planned, in this order:

1. Contributions through GitHub, with a source required for every claim. The guide for it is not written yet.
2. An editor and accounts, only if contributors show up.
3. Spanish, German and French.

## Run it locally

```sh
npm start   # http://127.0.0.1:8444
npm test
```

No build step and no dependencies: vanilla ES modules and WebGL 2. `npm test` runs two test files at a time, since the ones that shape the streets take up to 1 GB each. The tests need Node 24, the local server Python 3, and the browser WebGL 2.

## Documentation

| Document | What it covers |
|---|---|
| [docs/shared.md](docs/shared.md) | Code both pages share: search, timeline, evidence panel, addresses, pins |
| [docs/planet.md](docs/planet.md) | The globe: maps of the past, ice, clouds, known limits |
| [docs/city.md](docs/city.md) | The city model: ground, water, waves, buildings, landmarks, known limits |
| [docs/data-pipeline.md](docs/data-pipeline.md) | Rebuilding the data and adding a place to search |
| [docs/performance.md](docs/performance.md) | Quality by device, the light mode, and a measured baseline to compare against |
| [docs/deploy.md](docs/deploy.md) | Vercel, headers and cache, installable app, analytics, search metadata |
| [SOURCES.md](SOURCES.md) | Every data source and claim, with its license and what is still to check |

## Citing

Concept DOI, for all versions: [10.5281/zenodo.25509813](https://doi.org/10.5281/zenodo.25509813). Version 0.1.1: [10.5281/zenodo.25509814](https://doi.org/10.5281/zenodo.25509814). The archive is the repository at the release tag, code and data together, each under the license given in [DATA-LICENSE.md](DATA-LICENSE.md). Citation details are in [CITATION.cff](CITATION.cff), which GitHub shows as "Cite this repository".

## License

The code is under the MIT license, in [LICENSE](LICENSE). Copyright (c) 2026 Guilherme Almeida Zeni.

The databases in `data/city/` derived from OpenStreetMap and Microsoft building footprints are under the ODbL 1.0, with building heights from Google Open Buildings (CC BY 4.0). The rest of `data/` keeps the license of its source, listed in `SOURCES.md`. The full note, with the Copernicus credit, is in [DATA-LICENSE.md](DATA-LICENSE.md). The fonts are under the SIL Open Font License 1.1, in `fonts/OFL.txt`.
