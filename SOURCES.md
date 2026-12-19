# Sources

## Data

| Data | Source | License |
|---|---|---|
| Elevation, 0 to 540 Ma | Scotese and Wright 2018, PALEOMAP PaleoDEMs, [zenodo.5460860](https://doi.org/10.5281/zenodo.5460860) | CC BY 4.0 |
| Position through time | [GPlates Web Service](https://gws.gplates.org), PALEOMAP model | to check |
| Today's planet | [Blue Marble: Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/), topography and bathymetry, September 2004, NASA Earth Observatory, by Reto Stöckli | credit asked; NASA content is [generally not under copyright in the US](https://www.nasa.gov/nasa-brand-center/images-and-media/) |
| Fonts | Young Serif, Schibsted Grotesk | SIL Open Font License |
| City ground | Copernicus DEM GLO-30, [AWS open data](https://registry.opendata.aws/copernicus-dem/) | free with credit; wording to check |
| City colors | Copernicus Sentinel-2, 19 July 2026, tile 23KMP | free with credit |
| Seabed | [GMRT](https://www.gmrt.org), GridServer | to check |
| Buildings | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | ODbL |
| Building heights | [Open Buildings 2.5D Temporal](https://sites.research.google/gr/open-buildings/temporal), Google Research, 2023. Not Google Maps content | CC BY 4.0 or ODbL |
| Streets | [OpenStreetMap](https://www.openstreetmap.org/copyright) | ODbL |
| City growth, 1975 to 2020 | [GHS-BUILT-S R2023A](https://human-settlement.emergency.copernicus.eu/), European Commission | to check |

Google Maps, Street View and Google Elevation are not used: their [terms](https://cloud.google.com/maps-platform/terms), section 3.2.3, forbid building content and terrain models from them.

The elevation maps are reduced to 1440 by 720 and 8 bits. The globes add invented fine texture to the coastlines.

## Checked claims

The claims shown under "How we know" carry their own source in `src/evidence.js`. The tables below hold what supports the rest of the text and the model.

### Evidence panel

| Claim | Support |
|---|---|
| Age of the Earth, 4.54 billion years | [USGS](https://pubs.usgs.gov/gip/geotime/age.html) |
| Oldest crystal, 4.4 billion years | [Valley 2014](https://doi.org/10.1038/ngeo2075) |
| Magma ocean, as theory | [Elkins-Tanton 2012](https://doi.org/10.1146/annurev-earth-042711-105503), abstract |
| Ice near the equator, 716.5 Ma | [Macdonald 2010](https://doi.org/10.1126/science.1183325), abstract |
| Ice in Salto and Itu | [Terræ Didatica 2016](https://periodicos.sbu.unicamp.br/ojs/index.php/td/article/view/8647898) |
| Last ice of the Paraná Basin, 307.7 Ma, and first layers without it, 298.8 Ma | [Cagliari 2016](https://doi.org/10.1144/jgs2015-161), abstract |
| Extinction at 251.9 Ma | [Burgess 2014](https://doi.org/10.1073/pnas.1317692111), abstract |
| Same rocks and fossils across the Atlantic, stripes on its floor | [USGS, This Dynamic Earth](https://pubs.usgs.gov/gip/dynamic/continents.html) |
| Dunes inland, age debated | Pirambóia Formation, [PeerJ 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC5961629); a [2024 abstract](https://gsa.confex.com/gsa/2024AM/webprogram/Paper403681.html) argues for the Jurassic |
| Lava at about 133 Ma | [Rocha 2020](https://doi.org/10.1130/G47766.1), abstract |
| Impact and extinction on the same date | [Renne 2013](https://doi.org/10.1126/science.1230492), abstract |
| The crater | [Hildebrand 1991](https://doi.org/10.1130/0091-7613(1991)019%3C0867:CCAPCT%3E2.3.CO;2) |
| Long-necked giants inland | [Salgado and Carvalho 2008](https://doi.org/10.1111/j.1475-4983.2008.00781.x), found in Minas Gerais |
| India's speed, 15 to 4 cm a year | [Copley 2010](https://doi.org/10.1029/2009JB006634), abstract |
| India meets Asia at about 50 Ma, debated | [Meng 2012](https://doi.org/10.1038/srep00925), abstract |
| Sea 120 to 135 m lower | [Lambeck 2014](https://doi.org/10.1073/pnas.1411762111) gives 134 m; other estimates start at 115 to 121 m |
| Forest in São Paulo during the ice age | [Colônia crater pollen, 2020](https://repositorio.usp.br/bitstreams/0a9ee186-a3bd-4c51-8807-5d2b2eb0fd53), search extract. It goes against the open vegetation drawn in the city |
| Shells above today's waterline | [Angulo 2006](https://doi.org/10.1016/j.quascirev.2005.03.008), known through papers that cite it |
| Radiocarbon reaches 50,000 to 55,000 years | [IntCal20](https://doi.org/10.1017/RDC.2020.41) |
| Name from Tupi | [IBGE](https://biblioteca.ibge.gov.br/visualizacao/dtb/saopaulo/caraguatatuba.pdf) |

### City model

| Claim | Support |
|---|---|
| The ground is the real one | Skyline computed from the DEM against a [2009 photo of Indaiá beach](https://commons.wikimedia.org/wiki/File%3AIndai%C3%A1_-_panoramio_-_Silvio_Emanuel_Ferna%E2%80%A6.jpg): median error of 2 pixels in 1,000, after fitting heading, tilt and a position 280 m from the geotag. One photo only |
| Built share in 1975, 1990, 2000 and 2010 | GHS-BUILT-S, 100 m cells. Which building stood in each cell is drawn by lot |
| Mountains over the bay, 66 Ma | Hypothesis: the range rose at the Santos fault, on today's shelf, and wore back. Almeida and Carneiro 1998, Revista Brasileira de Geociências 28(2), known here through search extracts only. Uplift between the Late Cretaceous and the Paleocene: [Siqueira Ribeiro et al. 2011](https://rbgeomorfologia.org.br/rbg/article/download/254/188/1009), abstract |
| Lava, desert and ice at 133, 250 and 300 Ma | See the evidence panel. The relief is invented |

### Planet

| Claim | Support |
|---|---|
| Where the continents and Caraguatatuba were | PALEOMAP, through the GPlates Web Service, one point per continent |
| India still crossing the ocean at 50 Ma | Same model: the point in central India is at 4° S. When the collision began is debated |
| 7,200 km from the impact | Great circle between both PALEOMAP positions at 66 Ma: 7,179 km |
| Where each searchable city was | PALEOMAP, one point per city. It gives nothing for Tokyo before 245 Ma |
| The impact's place | Position of Chicxulub at 66 Ma in the same model |
| Snowball Earth, ice over Gondwana, molten Earth | See the evidence panel |

## To check before publishing

- Planet: the ice of 21,000 years ago is drawn as circles over North America, Greenland and northern Europe, and the ice of 300 Ma as a ragged cap around the pole. Neither follows a published outline yet.
- Planet: deserts and forests of the past come from a rule (latitude and distance from the sea), not from a climate model.

- City model, building heights: in the 2009 photo of Indaiá, one of the two towers agrees in heading and apparent size (82 pixels against 89 computed); the other has no clear match. Readings above 60 m are cut, and those on slopes above 40 m are treated as trees.
- City model, 66 Ma: where the shore stood, how high the range was, and how open the vegetation was.
- City model, 66 Ma: the dinosaurs' shape, size and numbers are illustration; long-necked plant-eaters are known from the interior of São Paulo, not from this coast.
- City model: coconut palms are placed by rule along the beach, not mapped.
- City model, forest over the whole plain in 1500, and open vegetation at 21,000 years: assumptions.
- City model, sea 3 m higher: floods today's ground, which has changed since.
- City model: the Paraibuna reservoir is drawn in 1975 and gone in 1500; its filling date and the valley under it are not checked.

- City model, open vegetation at 21,000 years: pollen suggests forest; consider redrawing.
- Sea level 2 to 4 m higher: figures for southern Brazil, not for Caraguatatuba. [Work from 2026](https://eprints.whiterose.ac.uk/id/eprint/237046) asks for the curves based on shells to be revised.
- Lava and ice over Caraguatatuba itself: an inference from layers found inland and further south.
- Most papers were read as abstracts, not in full.
