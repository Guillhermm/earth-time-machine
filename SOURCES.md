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
| Streets, coastline, beaches, rivers, bridges, wetlands and bare rock | [OpenStreetMap](https://www.openstreetmap.org/copyright) | ODbL |
| Look of the trees (no photo is shipped) | On Wikimedia Commons: [cecropias by the Tamoios road](https://commons.wikimedia.org/wiki/File:Emba%C3%BAbas_da_Serra_do_Mar,_Rodovia_dos_Tamoios.jpg) (CC0), [forested hills in Caraguatatuba](https://commons.wikimedia.org/wiki/File:Montanhas_da_Serra_do_Mar,_Caraguatatuba_1.jpg) (CC0) and [a beach kiosk under a tropical almond](https://commons.wikimedia.org/wiki/File:Quioske_caragu%C3%A1_-_panoramio.jpg) (CC BY 3.0) | See each |
| Look of the Tabatinga headland and of the rocks (no photo is shipped) | Three photos of 30 December 2005 by Silvio Emanuel Ferna… on Wikimedia Commons, titled "Praia de Tabatinga - panoramio", such as [this one](https://commons.wikimedia.org/wiki/File:Praia_de_Tabatinga_-_panoramio.jpg) | CC BY-SA 3.0 |
| Look of the main church, the squares, the pedestrian street and the monuments (no photo is shipped) | Church: front page photo of [Diocese de Caraguatatuba](https://dicaragua.org.br/conhecendo-a-diocese/) and, for the spire, [Rogério Cassimiro, MTur, 2018](https://commons.wikimedia.org/wiki/File:ROGERIO_CASSIMIRO_Igreja_Matriz_Santo_Ant%C3%B4nio_CARAGUATATUBA_SP_(40254337335).jpg). Statue: João Motta in [Portal AquiVale](https://portalaquivale.com.br/nova-estatua-de-20-metros-de-santo-antonio-e-inaugurada-em-caragua/). In Fala Caraguá: [sundial](https://falacaragua.com.br/2020/10/obelisco-relogio-do-sol/), [public tap](https://falacaragua.com.br/2021/09/prefeitura-de-caraguatatuba-inicia-revitalizacao-de-monumentos-historicos/), [fountain](https://falacaragua.com.br/2024/09/prefeitura-de-caraguatatuba-faz-a-limpeza-da-fonte-da-praca-candido-mota/), [pedestrian street](https://falacaragua.com.br/2022/08/calcadao-santa-cruz-recebe-recuperacao-dos-mosaicos-de-pedras-portuguesas-em-caraguatatuba/) | Cassimiro: public domain. The others are all rights reserved, used only to look at |
| City growth, 1975 to 2020 | [GHS-BUILT-S R2023A](https://human-settlement.emergency.copernicus.eu/), European Commission | to check |
| City ground in 1975 | Landsat 2, 16 February 1975, [LM02_L1TP_234076_19750216_02_T2](https://planetarycomputer.microsoft.com/api/stac/v1/collections/landsat-c2-l1/items/LM02_L1TP_234076_19750216_02_T2), U.S. Geological Survey | public domain, credit asked |
| City ground in 2000 | Landsat 7, 26 June 2000, [LE07_L2SP_218076_20000626_02_T1](https://planetarycomputer.microsoft.com/api/stac/v1/collections/landsat-c2-l2/items/LE07_L2SP_218076_20000626_02_T1), U.S. Geological Survey | public domain, credit asked |
| Ice of 21,000 years ago, North America | [NADI-1](https://doi.org/10.5281/zenodo.8161764), Dalton 2023, optimal outline | CC BY 4.0 |
| Ice of 21,000 years ago, Eurasia | [DATED-1](https://doi.org/10.1594/PANGAEA.848117), Hughes 2016, most credible outline | CC BY 3.0 |
| Ice at its furthest, about 26,500 years ago, Greenland and Iceland | [Batchelor 2019](https://doi.org/10.1038/s41467-019-11601-2), best estimate for the Last Glacial Maximum, [shapefiles](https://osf.io/7jen3/) | CC BY 4.0 (article; the file repository states no license of its own) |
| Wind that carries the clouds | [NCEP/NCAR Reanalysis 1](https://psl.noaa.gov/data/gridded/data.ncep.reanalysis.derived.html), monthly means of 1991 to 2020 at 850 hPa, averaged over the year, NOAA PSL | free, credit asked |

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
| Forest in the Serra do Mar, São Paulo, in the ice age | [Pessenda 2009](https://doi.org/10.1016/j.yqres.2009.01.008), abstract: conifer forest from 28,000 to 22,000 radiocarbon years ago, mostly forest-type (C3) plants in the soil from 19,000 on, and perhaps some grasses before that |
| Forest on the dry bay | Hypothesis: [Pinaya 2024](https://doi.org/10.1038/s41598-024-51763-8), from climate models and pollen of sites on today's coast |
| The reservoir still filling in 1975 | [Landsat 2, 16 February 1975](https://planetarycomputer.microsoft.com/api/stac/v1/collections/landsat-c2-l1/items/LM02_L1TP_234076_19750216_02_T2), near infrared. The plant started in 1978, [Oliveira 2021](https://bdta.abcd.usp.br/directbitstream/6d5a4387-a31e-40e9-8e34-ac115e56f4ed/2021_MatheusdeSouzaPintoOliveira_.pdf) |
| Shells above today's waterline | [Angulo 2006](https://doi.org/10.1016/j.quascirev.2005.03.008), known through papers that cite it |
| Radiocarbon reaches 50,000 to 55,000 years | [IntCal20](https://doi.org/10.1017/RDC.2020.41) |
| Name from Tupi | [IBGE](https://biblioteca.ibge.gov.br/visualizacao/dtb/saopaulo/caraguatatuba.pdf) |
| When the new roads opened | New climb of the Tamoios, [March 2022](https://www23.concessionariatamoios.com.br/noticias/show/1283/nova-serra-da-tamoios-e-inaugurada); south bypass, [November 2024](https://www.ilhabela.com.br/noticias/inaugurado-contorno-sul-da-rodovia-dos-tamoios-viagem-para-ilhabela-esta-mais-rapida-com-nova-rodovia/); north bypass, December 2023, from search extracts |

### City model

| Claim | Support |
|---|---|
| The ground is the real one | Skyline computed from the DEM against a [2009 photo of Indaiá beach](https://commons.wikimedia.org/wiki/File%3AIndai%C3%A1_-_panoramio_-_Silvio_Emanuel_Ferna%E2%80%A6.jpg): median error of 2 pixels in 1,000, after fitting heading, tilt and a position 280 m from the geotag. One photo only |
| Where the shore is rock | OpenStreetMap coastline more than 22 m from a beach and 25 m from a wetland, where the ground climbs 3.5 m within 60 m or bare rock is mapped: 35.8 km out of 75.6 km, leaving out river mouths. Compared by eye with Sentinel-2 around Tabatinga only |
| The waterline | OpenStreetMap coastline, plus 21 ha of dry sand that Sentinel-2 shows beyond it, mostly at river mouths. Compared by eye with the same image at Tabatinga and downtown |
| Boats off Tabatinga and in the rest of the bay | Small bright spots on the water in the Sentinel-2 image of 19 July 2026. Within 450 m of the open beaches they are skipped, since surf looks the same from above. Each pixel is 10 m, so a spot tells the place of a boat, not its model; a rock awash may count as one |
| Rio Tabatinga reaches the sea at the east end of the beach | OpenStreetMap up to the beach. Its last 200 m follow Sentinel-2: in the images of 1 March 2025, 17 April, 7 May, 19 July and 18 August 2026 it runs along the woods and then turns west over the wet sand. At high tide, as on 20 May 2025, the sea covers that sand and meets the river 150 m further in |
| Woods on the south bank of the Rio Tabatinga, between the river and the Estrada das Galhetas, over its last 300 m, down to the corner where the river leaves them, and on along the foot of the headland | Sentinel-2 image of 19 July 2026, where the forest reaches the water as far as that corner, and the first of the four photos of the river. Where each tree stands is drawn by lot, 8 m clear of the river's middle, 7 m of the road's and 3 m of the coastline, and off the face of the ledge |
| A granite ledge on the south bank at that corner, sloping into the water under the trees | The second and third of the four photos of the river, taken from the water at the corner, show a bare sheet of granite there, gray with dark streaks and black at the waterline, with loose blocks at its foot. Its length (about 50 m), height (2.6 m), slope and the blocks are read by eye from those photos; where it begins and ends is not known |
| Which sand the tide wets | Sand beyond the OpenStreetMap coastline that is darker in the Sentinel-2 image of 19 July 2026: 77% of the 21 ha. Checked against 16 dates at Tabatinga only, where the sea does cover it |
| The Tabatinga headland was bare around 2000 | No buildings in the Landsat 7 image of June 2000; they stand in the photos of December 2005. The model uses 2003 |
| Three monuments on Morro Santo Antônio | [Notícias das Praias](https://noticiasdaspraias.com/2023/07/07/missa-campal-inaugura-novo-monumento-de-santo-antonio-em-caraguatatuba/): about 4 m in the early 1950s, about 15 m in June 2008, 20 m in July 2023. The height of today's is also in the [city's notice](https://www.caraguatatuba.sp.gov.br/pmc/2023/05/por-medidas-de-seguranca-prefeitura-fecha-acesso-total-ao-morro-santo-antonio-para-instalacao-de-nova-imagem/) |
| Sundial of 1957, 3.5 m; tap working since 1958; fountain of the 1960s | Fala Caraguá, pages above |
| Where the landmarks stand | OpenStreetMap. The tap was moved 4 m, off the street |
| Seafront of the Centro: two one-way roads with a median, walks on both sides and a cycle path | OpenStreetMap ways 482580027, 482580028, 34903274 and 42433659 for the roads, 844771254 for the cycle path. The median is the room left between the two roads, each taken as 10 m wide. Widths of the walks (7 m toward the sea, 4 m toward town), the wave pattern, the lamp posts with red wings and the palms of the median are read from drone videos of 2025 by Fernando Imagens, with cars as the scale |
| Seafront of Martim de Sá: a walk of stones in waves, a square where it widens toward the sand, and a double row of coconut palms on the sand | OpenStreetMap ways 475805050 and 475653958 for the walk, and the swimming pool of way 1290126181, next to which the grove stands in the videos. Drone videos of Martim de Sá, at least one of them signed Fernando Imagens, dates not recorded, used for reference only: the pale and grayish brown stones, the round lawns behind blue curbs, the sail sculpture on one of them, the kiosk with a clay tile roof, the lamp posts with red wings and the palms in two rows |
| Seafront lighting redone in 2022 | [Prefeitura de Caraguatatuba](https://www.caraguatatuba.sp.gov.br/pmc/2022/09/prefeitura-de-caraguatatuba-conclui-primeira-fase-da-iluminacao-da-orla-da-praia-do-centro/). The year the walks and the median were built was not found: the state's seafront project of 1998 is recorded for Indaiá and Aruan ([monograph, USP, 2017](https://bdta.abcd.usp.br/directbitstream/871a0ed9-f619-46c2-853b-934dfb581ae6/2017_BrunoDaSilvaPereira....)), not for the Centro. The model shows them from 2022 only |
| Roof of the Praça da Cultura, 120 by 30 m | OpenStreetMap way 1211177847. Put back in September 2021 after more than a year without it ([Prefeitura](https://www.caraguatatuba.sp.gov.br/pmc/2021/09/tenda-da-praca-da-cultura-e-recolocada-na-retomada-das-atividades-no-pos-pandemia/)); when it was first built was not found. Brown, with four slopes, in the 2025 videos |
| Gated communities | OpenStreetMap: condominiums mapped as areas, or groups of private streets with two or more gates and 25 or more buildings. 22 of them, with 30 ways in, 24 of these within 45 m of a mapped gate. Compared by eye with Sentinel-2 at Tabatinga and Getuba only |
| Costa Verde and Mar Verde, in Tabatinga, are newer than 1975 | No streets or houses there in the Landsat 2 image of February 1975, both built up in the Landsat 7 image of 2000. The model uses 1980, and the houses inside are drawn by lot from that year on |
| Green wall of Costa Verde | Told by someone who knows the place: painted green, between 2 and 3 m tall, from the highway to the beach but not onto the sand. No photo. Its path is read from the street map: the edge of the public streets on the east side, around the houses that open to them |
| Gatehouses of Costa Verde on the highway | One photo of the "portaria principal", author and date not recorded, used for reference only. Which of the two mapped entrances it shows is not known, so both take its design |
| Swimming pools of Tabatinga | OpenStreetMap, 113 outlines. The years they were dug are not known, so they show only after 2000. Their depth, paving and chairs are invented |
| Houses of Costa Verde | OpenStreetMap outlines for 106 of them, each split into up to four blocks. The other 444 are estimated footprints; 48 that stood on a street, a gate, a pool, the green wall or another house are left out |
| Houses, tiled blocks and headland terrace of Tabatinga | Drone video signed Fernando Imagens, January 2026, used for reference only: two-story houses, most of them white, with lawns open to the beach; three and four-story blocks with clay tiles by the hotel; two round pools on a terrace with a pierced wall at the tip. An aerial photo, author and date not recorded, shows the lawns, the palms and the mix of roofs. The link of the video is not recorded yet |
| Built share in 1975, 1990, 2000 and 2010 | GHS-BUILT-S, 100 m cells. Which building stood in each cell is drawn by lot |
| Built area of 1975 | Checked against Landsat 2 on ground below 60 m: the vegetation index (NDVI) has a median of 0.36 where the model has buildings and 0.47 where it has none yet |
| Mountains over the bay, 66 Ma | Hypothesis: the range rose at the Santos fault, on today's shelf, and wore back. Almeida and Carneiro 1998, Revista Brasileira de Geociências 28(2), known here through search extracts only. Uplift between the Late Cretaceous and the Paleocene: [Siqueira Ribeiro et al. 2011](https://rbgeomorfologia.org.br/rbg/article/download/254/188/1009), abstract |
| Lava, desert and ice at 133, 250 and 300 Ma | See the evidence panel. The relief is invented |
| Wind from the east-northeast | NCEP/NCAR Reanalysis 1, 1991 to 2020, 1000 hPa, at 25° S 42.5° W: 2.5 m/s toward the west and 1.4 toward the south. One average for the whole city, with no daily sea breeze and no cold fronts |
| Waves bend toward the beach | Computed: dispersion relation for a 9 s swell, over the GMRT seabed. The period, the height and the direction offshore are chosen, not measured |
| Closed bays are calmer | Computed: how far one sees over water from each point, in the directions between east and south that the swell comes from. It gives 0.1 of the open sea in Tabatinga and 0.8 in Massaguaçu. Photos of Tabatinga show one thin line of surf at the sand. How much of the height is left for each share is chosen |
| Rock sends the waves back | Computed as a mirror at each stretch of rocky shore: the motion against it turns around, the motion along it stays, at the speed the depth gives. How much comes back, and how fast it fades, are chosen |

### Planet

| Claim | Support |
|---|---|
| Where the continents and Caraguatatuba were | PALEOMAP, through the GPlates Web Service, one point per continent |
| India still crossing the ocean at 50 Ma | Same model: the point in central India is at 4° S. When the collision began is debated |
| 7,200 km from the impact | Great circle between both PALEOMAP positions at 66 Ma: 7,179 km |
| Where each searchable city was | PALEOMAP, one point per city. It gives nothing for Tokyo before 245 Ma |
| The impact's place | Position of Chicxulub at 66 Ma in the same model |
| Clouds carried by the average wind at 850 hPa, one hour per second | NCEP/NCAR Reanalysis 1. The storms in it are invented, and for the past only the average over each latitude is kept |
| Snowball Earth, ice over Gondwana, molten Earth | See the evidence panel |

## To check before publishing

- Planet: the ice over Greenland and Iceland is drawn at its furthest, about 26,500 years ago, while the rest is of 21,000 years ago. The outline is generalized, Iceland's most of all (32 points). Before the site goes public, ask the authors to confirm that CC BY 4.0 covers the shapefiles, which derive mainly from Ehlers and Gibbard.
- Planet: the ice of 300 Ma is a ragged cap around the pole.
- Planet: deserts and forests of the past come from a rule (latitude and distance from the sea), not from a climate model.

- City model, building heights: in the 2009 photo of Indaiá, one of the two towers agrees in heading and apparent size (82 pixels against 89 computed); the other has no clear match. Readings above 60 m are cut, and those on slopes above 40 m are treated as trees.
- City model, 66 Ma: where the shore stood, how high the range was, and how open the vegetation was.
- City model, 66 Ma: the dinosaurs' shape, size and numbers are illustration; long-necked plant-eaters are known from the interior of São Paulo, not from this coast.
- City model: coconut palms are placed by rule along the beach, not mapped, and that the palms there are coconut is an assumption. Their shape follows [Little and Skolmen](https://www.ctahr.hawaii.edu/gsp/doc/Forestry/Little_Skolmen_CFT/CFT_Cocos_nucifera.pdf) (trunk, frond and leaflet sizes) and [NParks](https://nparks.gov.sg/florafaunaweb/flora/5/6/5618) (80 to 100 pairs of leaflets, drawn as half as many).
- City model, trees: they stand where the satellite picture is forest green, never in a river, a street or a house, but each one is invented. Three kinds are drawn after photos of the town: a common rounded tree, the cecropia and, along the beach, the tropical almond. The share of each, and the few crowns in purple or yellow flower, are guesses. The almond comes from Asia and was [planted along the Brazilian coast for shade](https://repositorio.ufsc.br/handle/123456789/215757), so no time before 1975 shows it.
- City model, beaches: umbrellas, tables and people follow a rule, more of them near buildings. Nobody was counted. Colors of the umbrellas follow two photos, red in one and white and yellow in the other. The model of each boat is drawn by lot.
- City model, rivers: widths are estimates by name or by kind, except where the banks are mapped (Juqueriquerê, Santo Antônio and some lagoons). River mouths move with each flood, so the sand bars are those of July 2026, at low tide. How wide each river opens into the sea follows a rule, 1.8 times its width on each side. The same rivers are drawn since 21,000 years ago, without canals and ditches before 1900.
- City model, rocky shore: the place is mapped, but the size, shape and number of rocks are invented, with colors after one photo of Tabatinga. The same shore is drawn at every time with today's relief.
- City model, Tabatinga headland: the 13 m height and the wall colors are read from 2005 photos, the pale roofs from the 2026 satellite image. The elevation model included the roofs, so the ground under the rows is lowered by that height. Division into units and fronts is invented.
- City model, landmarks: sizes are read from photos, so the church may be off by a meter or more. Its nave, sides and back are invented inside the mapped outline. The date it got today's front is not known beyond a renovation in 1948. The bandstand, the flower beds, the benches, the trees and the waves on the floor of the squares are illustration; the stone itself is in the photos.
- City model, seafront of the Centro: heights of the lamp posts (about 10 m) and of the roof of the Praça da Cultura (6.5 m at the eaves, 11.5 m at the ridge), the spacing of lamps (30 m) and palms (15 m), and the slant of the parking spaces are estimated from the videos. The acoustic shell under the roof is left out, since which end it stands at was not checked. Where a side street crosses, the walk stops; the curbs, crossings and kiosks are not drawn yet.
- City model, seafront of Martim de Sá: the width of the walk (7 m) and of the square (up to 20 m beyond it, over 110 m), where each lawn, the kiosk and the sculpture stand on it, the sculpture's size (about 5 m), and where the grove begins and ends (from 205 to 60 m before the square) are estimated from the videos, as is the spacing of its palms (7 m). The year it was built was not found, so it shows only today, as the Centro does. The lawn between the walk and the avenue, the lawns of the semicircular square inland, its basketball court, the volleyball courts and the stepped walls at the edge of the sand are not drawn yet.
- City model, gated communities: the outline of those with no mapped limit, Costa Verde among them, goes around their streets and houses and may be off by tens of meters. Which of them are walled on every side is not known. The model puts a wall toward streets and neighbors, a hedge toward woods and fields, and nothing toward the beach. Wall height (2.6 m), colors, hedges and the shape of every gatehouse are invented, except for the green wall of Costa Verde. Apart from the two in Tabatinga, the year each closed is not known, so they show only after 2000.
- City model, Costa Verde houses: the satellite estimate of their height had a median of 8.4 m, roof included, and the model caps the walls at 6.8 m, two stories. Which house is white, beige or gray, and which has a pitched roof, is drawn by lot. The size of the terrace beyond its two pools, the tents and the openings in its wall are read by eye.
- City model, color of the rivers: brown as tea, after four photos of the Rio Tabatinga, whose author and date are not recorded, and the drone video. The other rivers borrow it. The water runs the way OpenStreetMap draws each river, down to the sea; its speed, the ripples, the glints, the reflections of the bank, the sandy bed seen through it and the dark cut of the banks are invented. The bends are rounded off between the mapped points, which is a guess at the course between them. Where the banks are mapped the direction of the flow is not known, so the ripples there drift slowly in one direction for every river.
- City model, gardens of Tabatinga: where each coconut palm stands is drawn by lot, thicker where the grass meets the sand. The lawn covers everything inside Costa Verde and on the headland that is not street, house, pool or sand.
- City model, boats: the six types, their colors and the share of each follow the drone video of Tabatinga by Fernando Imagens, January 2026. Which boat is of which type is drawn by lot, except that the bright, large spots are yachts and most of those near the two fishing villages are fishing boats. The loose mooring buoys are as many as the video suggests, in invented places. How boats rock is invented. They follow the drawn waves, and a small hull also sways at its own pace.
- City model, pedestrian street: the year it closed to cars is not known; the model uses 1995.
- City model, Morro Santo Antônio: the first two monuments borrow the shape of today's statue. The first fell to vandals in the 1980s or 1990s; the model uses 1985. The pedestal's size, the heading of the statue and the place of the launch ramp are estimates. The hilltop is leveled at the median of the elevation model, 335 m, while the press says about 325 m.
- City model, forest over the whole plain in 1500: an assumption.
- City model, sea 3 m higher: floods today's ground, which has changed since.
- City model: the valley under the Paraibuna reservoir is not known, so before the lake its flat surface is drawn as forest.
- City model, 1975 and 2000: the ground has 60 m and 30 m of detail, with colors fitted to today's. Small streets keep today's layout, and those away from the built area wait until 2010, a rule with no date behind it.
- City model, 21,000 years: the mix of trees is invented. The tall ones imitate araucarias, which Pinaya 2024 infers for this coast; patches of grassland are not drawn.
- Sea level 2 to 4 m higher: figures for southern Brazil, not for Caraguatatuba. [Work from 2026](https://eprints.whiterose.ac.uk/id/eprint/237046) asks for the curves based on shells to be revised.
- Lava and ice over Caraguatatuba itself: an inference from layers found inland and further south.
- Most papers were read as abstracts, not in full.
