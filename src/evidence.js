// How each time is known, one claim at a time, because a single time mixes solid dates with guesses.
// evidence: something was found or measured. reconstruction: a model fitted to the evidence.
// hypothesis: accepted or debated, without direct proof. illustration: drawn for this app.
export const LEVELS = {
  evidence: { pt: ['Evidência', 'Algo encontrado, medido ou datado.'], en: ['Evidence', 'Something found, measured or dated.'] },
  reconstruction: { pt: ['Reconstrução', 'Um modelo ajustado às evidências.'], en: ['Reconstruction', 'A model fitted to the evidence.'] },
  hypothesis: { pt: ['Hipótese', 'Explicação aceita ou em debate, sem prova direta.'], en: ['Hypothesis', 'An accepted or debated explanation, without direct proof.'] },
  illustration: { pt: ['Ilustração', 'Desenhado para este app.'], en: ['Illustration', 'Drawn for this app.'] },
};

export const METHODS = {
  uranium: {
    pt: ['Urânio-chumbo', 'O urânio preso num cristal de zircão vira chumbo em ritmo conhecido: metade do urânio-238 em 4,47 bilhões de anos. Medir os dois dá a idade do cristal.'],
    en: ['Uranium-lead', 'Uranium locked in a zircon crystal turns into lead at a known pace: half of the uranium-238 in 4.47 billion years. Measuring both gives the age of the crystal.'],
  },
  lead: {
    pt: ['Isótopos de chumbo', 'Dois tipos de urânio viram dois tipos de chumbo em ritmos diferentes. A proporção entre eles em meteoritos dá a idade do Sistema Solar.'],
    en: ['Lead isotopes', 'Two kinds of uranium turn into two kinds of lead at different paces. The ratio between them in meteorites gives the age of the Solar System.'],
  },
  argon: {
    pt: ['Argônio-argônio', 'O potássio-40 vira argônio, metade em 1,25 bilhão de anos. O gás começa a se acumular quando a lava ou o vidro esfria, e isso marca a hora zero.'],
    en: ['Argon-argon', 'Potassium-40 turns into argon, half of it in 1.25 billion years. The gas starts to build up when lava or glass cools, and that marks hour zero.'],
  },
  thorium: {
    pt: ['Urânio-tório', 'O coral guarda urânio da água do mar, que vira tório aos poucos. Serve até uns 500 mil anos.'],
    en: ['Uranium-thorium', 'Coral keeps uranium from seawater, which slowly turns into thorium. It works back to some 500,000 years.'],
  },
  carbon: {
    pt: ['Carbono-14', 'Todo ser vivo tem carbono-14. Depois da morte, metade some a cada 5.700 anos. Passados uns 50 mil anos resta pouco demais para medir, então ele não data dinossauros nem rochas antigas.'],
    en: ['Carbon-14', 'Every living thing holds carbon-14. After death, half is gone every 5,700 years. Beyond some 50,000 years too little is left to measure, so it cannot date dinosaurs or ancient rocks.'],
  },
  magnetism: {
    pt: ['Magnetismo das rochas', 'Minerais de ferro se alinham ao campo da Terra quando a rocha se forma. A inclinação deles diz a que distância do equador ela estava. Não diz a longitude.'],
    en: ['Magnetism in rocks', 'Iron minerals line up with the Earth\'s field when a rock forms. Their tilt tells how far from the equator it was. It does not tell the longitude.'],
  },
  seafloor: {
    pt: ['Faixas do fundo do mar', 'O fundo do oceano nasce em faixas, e cada uma guarda a direção do campo magnético da época. Elas mostram quando dois continentes se afastaram e em que ritmo. As mais antigas têm uns 180 milhões de anos.'],
    en: ['Stripes on the seafloor', 'The ocean floor is born in stripes, each keeping the direction of the magnetic field of its time. They show when two continents parted and how fast. The oldest are some 180 million years old.'],
  },
  rocks: {
    pt: ['Marcas nas rochas', 'Riscos de geleira, dunas viradas em pedra, crateras e camadas mostram como era o lugar. A idade vem de outro método ou das camadas vizinhas.'],
    en: ['Marks in the rocks', 'Glacier scratches, dunes turned to stone, craters and layers show what a place was like. Their age comes from another method or from the layers around them.'],
  },
  fossils: {
    pt: ['Fósseis e pólen', 'Restos de seres vivos dizem quem vivia ali e em que clima. Espécies que duraram pouco ajudam a ordenar as camadas no tempo.'],
    en: ['Fossils and pollen', 'Remains of living things tell who lived there and in what climate. Species that lasted a short time help put the layers in order.'],
  },
  satellite: {
    pt: ['Satélites', 'Medida direta, feita do espaço.'],
    en: ['Satellites', 'Direct measurement, made from space.'],
  },
};

const doi = (label, id) => [label, `https://doi.org/${id}`];
const PALEOMAP = doi('Scotese e Wright 2018, PALEOMAP', '10.5281/zenodo.5460860');
const claim = (level, pt, en, methods = [], source = null) => ({ level, text: { pt, en }, methods, source });

const oldEarth = claim('evidence', 'A Terra e os meteoritos têm a mesma idade: cerca de 4,54 bilhões de anos.', 'The Earth and the meteorites share one age: about 4.54 billion years.', ['lead'], ['USGS, Age of the Earth', 'https://pubs.usgs.gov/gip/geotime/age.html']);
const oldestCrystal = claim('evidence', 'Nenhuma rocha desta época sobreviveu. O cristal mais antigo da Terra, achado na Austrália, tem 4,4 bilhões de anos e já é de uma crosta sólida.', 'No rock of this time survives. The oldest crystal on Earth, found in Australia, is 4.4 billion years old and already belongs to solid crust.', ['uranium'], doi('Valley 2014', '10.1038/ngeo2075'));
const moltenEarth = claim('hypothesis', 'A superfície derretida. É a explicação mais aceita, apoiada em modelos da colisão que formou a Lua, mas não há rocha que a comprove.', 'The molten surface. It is the most accepted explanation, resting on models of the collision that made the Moon, but no rock proves it.', [], doi('Elkins-Tanton 2012', '10.1146/annurev-earth-042711-105503'));
const iceMarks = claim('evidence', 'Geleiras passaram por São Paulo: deixaram rochas riscadas em Salto e camadas de lago gelado em Itu.', 'Glaciers crossed São Paulo: they left scratched rocks in Salto and icy lake layers in Itu.', ['rocks'], ['Terræ Didatica 2016', 'https://periodicos.sbu.unicamp.br/ojs/index.php/td/article/view/8647898']);
const iceDates = claim('evidence', 'Cinzas vulcânicas datam o topo do Grupo Itararé, a última camada de gelo da Bacia do Paraná, em cerca de 301,8 milhões de anos, e as camadas sem gelo da Formação Rio Bonito entre cerca de 298 e 296. Esta época vem logo depois do fim do gelo por aqui.', 'Volcanic ash dates the top of the Itararé Group, the last ice layer of the Paraná Basin, to about 301.8 million years, and the ice-free layers of the Rio Bonito Formation to between about 298 and 296. This time comes just after the end of the ice here.', ['uranium'], doi('Cagliari 2023', '10.1016/j.sedgeo.2023.106397'));
const extinction = claim('evidence', 'A maior extinção conhecida aconteceu há 251,9 milhões de anos, datada em cinzas vulcânicas na China.', 'The largest known extinction happened 251.9 million years ago, dated in volcanic ash in China.', ['uranium', 'fossils'], doi('Burgess 2014', '10.1073/pnas.1317692111'));
const lava = claim('evidence', 'A lava do sul do Brasil saiu há cerca de 133 milhões de anos, pela datação de cristais.', 'The lava of southern Brazil poured out about 133 million years ago, as dated in crystals.', ['uranium'], doi('Rocha 2020', '10.1130/G47766.1'));
const impactDate = claim('evidence', 'O impacto e a extinção caem na mesma data, há 66,04 milhões de anos, com diferença menor que 32 mil anos.', 'The impact and the extinction fall on the same date, 66.04 million years ago, less than 32,000 years apart.', ['argon'], doi('Renne 2013', '10.1126/science.1230492'));
const lowSea = claim('evidence', 'O nível médio global do mar estava uns 134 m mais baixo; outras estimativas começam em 115 m. Em cada costa o nível local difere do global, e o app desenha 120 m. Corais e restos da antiga costa, hoje no fundo do mar, guardam essa marca.', 'The global mean sea level was some 134 m lower; other estimates start at 115 m. On each coast the local level differs from the global one, and the app draws 120 m. Corals and remains of the old shore, now deep under water, keep the mark.', ['carbon', 'thorium'], doi('Lambeck 2014', '10.1073/pnas.1411762111'));
const mapOf = (pt, en) => claim('reconstruction', pt, en, ['magnetism', 'rocks', 'fossils'], PALEOMAP);

const ground1975 = claim('reconstruction', 'Matas, campos e clareiras vêm de uma imagem de fevereiro de 1975. As cores foram ajustadas às de hoje, porque o sensor não via o azul.', 'Woods, fields and clearings come from an image of February 1975. The colors were fitted to today\'s, because the sensor did not see blue.', ['satellite'], ['Landsat 2, USGS', 'https://planetarycomputer.microsoft.com/api/stac/v1/collections/landsat-c2-l1/items/LM02_L1TP_234076_19750216_02_T2']);
const ground2000 = claim('reconstruction', 'Matas, campos e clareiras vêm de uma imagem de junho de 2000, com as cores ajustadas às de hoje.', 'Woods, fields and clearings come from an image of June 2000, with colors fitted to today\'s.', ['satellite'], ['Landsat 7, USGS', 'https://planetarycomputer.microsoft.com/api/stac/v1/collections/landsat-c2-l2/items/LE07_L2SP_218076_20000626_02_T1']);
const paving = claim('hypothesis', 'Hipótese: centro e rodovias pavimentados em 2000, demais ruas de terra; em 1975, só as rodovias. O IBGE (2000) registra 34% dos domicílios em ruas com calçamento total, sem dizer quais.', 'Hypothesis: center and highways paved in 2000, other streets earth; in 1975, only the highways. IBGE (2000) records 34% of homes on fully paved streets, without saying which.', [], ['IBGE, tabela 2409', 'https://sidra.ibge.gov.br/tabela/2409']);

const PSL = ['NCEP/NCAR Reanalysis, NOAA PSL', 'https://psl.noaa.gov/data/gridded/data.ncep.reanalysis.derived.html'];
const windPast = claim('illustration', 'O vento que leva as nuvens. São as faixas de vento de hoje, porque ninguém mediu as de antes.', 'The wind that carries the clouds. These are today\'s wind belts, because nobody measured the older ones.', [], PSL);
const waves = claim('reconstruction', 'As ondas dobram até ficar de frente para a praia. A velocidade de cada uma vem da profundidade medida da baía. Nas pedras elas voltam, como num espelho. Baías fechadas, como a Tabatinga, ficam mais calmas que praias abertas.', 'The waves bend until they face the beach. The speed of each one comes from the measured depth of the bay. Off the rocks they come back, as in a mirror. Closed bays, such as Tabatinga, are calmer than open beaches.', [], ['GMRT', 'https://www.gmrt.org']);
const bayWater = claim('reconstruction', 'A cor e a calma da água nas baías fechadas vêm de fotos e vídeos da Tabatinga, com as cores escolhidas a olho. Nas outras baías é ilustração. As linhas de espuma diante da foz do Rio Tabatinga aparecem em fotos de hoje e foram posicionadas à mão.', 'The color and calm of the water in closed bays come from photos and videos of Tabatinga, with colors set by eye. In other bays it is illustration. The lines of surf off the mouth of the Rio Tabatinga are seen in photos of today and were placed by hand.');
const bayWaterPast = claim('reconstruction', 'A cor e a calma da água nas baías fechadas vêm de fotos e vídeos de hoje da Tabatinga, com as cores escolhidas a olho. Nas outras baías, e nesta época, é ilustração. As linhas de espuma diante da foz do Rio Tabatinga aparecem em fotos de hoje e foram posicionadas à mão; nesta época, são ilustração.', 'The color and calm of the water in closed bays come from present-day photos and videos of Tabatinga, with colors set by eye. In other bays, and at this time, it is illustration. The lines of surf off the mouth of the Rio Tabatinga are seen in photos of today and were placed by hand; at this time they are illustration.');
const monuments = claim('evidence', 'O Morro Santo Antônio já teve três monumentos: um pequeno, do começo dos anos 1950, destruído por vândalos; um de uns 15 m, de 2008; e o de 20 m, inaugurado em 8 de julho de 2023.', 'Santo Antônio hill has had three monuments: a small one from the early 1950s, destroyed by vandals; one of about 15 m, from 2008; and the one of 20 m, opened on 8 July 2023.', [], ['Notícias das Praias', 'https://noticiasdaspraias.com/2023/07/07/missa-campal-inaugura-novo-monumento-de-santo-antonio-em-caraguatatuba/']);
const landmarks = claim('reconstruction', 'A igreja matriz, a fonte, a torneira, o relógio de sol, o calçadão e a estátua foram modelados por fotos, no lugar que o mapa dá. As medidas são estimadas nas fotos, menos a altura da estátua e a do relógio de sol. Fundos e laterais da igreja são inventados.', 'The main church, the fountain, the public tap, the sundial, the pedestrian street and the statue were modeled after photos, at the places the map gives. Sizes are estimated from the photos, except the height of the statue and of the sundial. The back and sides of the church are invented.', [], ['Fala Caraguá', 'https://falacaragua.com.br/2020/10/obelisco-relogio-do-sol/']);
const seafront = claim('reconstruction', 'A orla do Centro: o canteiro, os calçadões e a ciclovia seguem as vias do mapa. A largura, o desenho de ondas, os postes de asas vermelhas e as palmeiras do canteiro foram estimados em vídeos de 2025. O ano em que foram feitos não foi encontrado, por isso só aparecem hoje. A cobertura da Praça da Cultura tem a medida do mapa, 120 por 30 m.', 'The seafront of the Centro: the median, the walks and the cycle path follow the roads of the map. Their width, the wave pattern, the lamp posts with red wings and the palms of the median are estimated from videos of 2025. The year they were built was not found, so they show only today. The roof of the Praça da Cultura has the size the map gives, 120 by 30 m.', [], ['Prefeitura de Caraguatatuba', 'https://www.caraguatatuba.sp.gov.br/pmc/2022/09/prefeitura-de-caraguatatuba-conclui-primeira-fase-da-iluminacao-da-orla-da-praia-do-centro/']);
const barra = claim('reconstruction', 'Os molhes da barra do Juqueriquerê seguem o mapa. A obra passou de 1 km em 2023 e o calçadão foi entregue em dezembro de 2024. O calçadão, a ciclovia, a mureta, o guarda-corpo, o farol e as pedras foram desenhados por um vídeo de drone; as medidas são estimadas.', 'The breakwaters at the mouth of the Juqueriquerê follow the map. The work passed 1 km in 2023 and the walk was handed over in December 2024. The walk, cycle lane, parapet, railing, lighthouse and stones were drawn from a drone video; the measures are estimated.', [], ['OpenStreetMap', 'https://www.openstreetmap.org/copyright']);
const martim = claim('reconstruction', 'A orla de Martim de Sá: o calçadão segue o mapa. A praça onde ele se alarga, os canteiros redondos, a escultura da vela, o quiosque e o coqueiral em duas fileiras foram estimados em vídeos de drone; o lugar e a medida de cada um são aproximados.', 'The seafront of Martim de Sá: the walk follows the map. The square where it widens, the round lawns, the sail sculpture, the kiosk and the grove of coconut palms in two rows are estimated from drone videos; the place and size of each are approximate.', [], ['OpenStreetMap', 'https://www.openstreetmap.org/copyright']);
const squares = claim('illustration', 'O coreto, os canteiros, as árvores, os bancos e o desenho em ondas do piso das praças.', 'The bandstand, flower beds, trees, benches and the wave pattern on the floor of the squares.');
const gatedPlace = claim('reconstruction', 'Onde ficam os condomínios fechados. As ruas particulares e a maioria das portarias vêm do mapa; o contorno do Costa Verde e de outros sem limite mapeado é estimado pelas ruas e casas.', 'Where the gated communities are. The private streets and most gates come from the map; the outline of Costa Verde and of others with no mapped limit is estimated from streets and houses.', [], ['OpenStreetMap', 'https://www.openstreetmap.org/copyright']);
const gatedLook = claim('illustration', 'A altura e a cor dos outros muros, as cercas vivas e o desenho das demais portarias, fora as do Costa Verde na rodovia e na praia. Nenhum desses foi copiado de foto.', 'The height and color of the other walls, the hedges and the design of the remaining gatehouses, apart from those of Costa Verde on the highway and at the beach. None of these was copied from a photo.');
const greenWall = claim('reconstruction', 'O muro verde do Costa Verde vem do relato de quem conhece o lugar. Ao norte da Rua Dezesseis o traçado é deduzido de imagem de satélite, e o trecho junto à rodovia é uma suposição. A altura de 2,5 m é o meio do que foi contado, entre 2 e 3 m. As portarias da rodovia seguem a foto de uma delas.', 'The green wall of Costa Verde comes from the account of someone who knows the place. North of Rua Dezesseis the path is inferred from satellite imagery, and the stretch by the highway is a guess. Its height, 2.5 m, is the middle of what was told, between 2 and 3 m. The gatehouses on the highway follow a photo of one of them.');
const rampStreet = claim('reconstruction', 'A rampa de barcos da Tabatinga e os primeiros 80 m da rua da praia seguem fotos de rua de fevereiro de 2021: os galpões, as cabanas, o piso de blocos hexagonais, os postes e as árvores, sobre os contornos do mapa e de imagem de satélite. Medidas, lugares e cores são a olho; as placas ficam em branco; o lado de dentro, os fundos, o número de árvores e os barcos são ilustração. As construções, o piso e os móveis aparecem a partir de 2021. As amendoeiras e o coqueiro também são desenhados em 1975 e 2000, como ilustração: não se verificou se já estavam ali.', 'The boat ramp of Tabatinga and the first 80 m of the seafront street follow street photos of February 2021: the sheds, the huts, the hexagonal paving, the poles and the trees, on the outlines of the map and of satellite imagery. Sizes, places and colors are by eye; signs are left blank; insides, backs, tree count and boats are illustration. Buildings, paving and furniture show from 2021 on. The sea almonds and the coconut palm are also drawn in 1975 and 2000, as illustration: whether they stood there then was not checked.', [], ['Mapillary, marciosampaio, CC BY-SA 4.0', 'https://www.mapillary.com/app/?pKey=196207178997369']);
const seafrontStreet = claim('reconstruction', 'A rua da praia da Tabatinga, da esquina da Rua Serafim até a última curva, segue fotos de rua de fevereiro de 2021: a cabana turquesa, o ponto de ônibus, os muros, as casas, o piso de blocos, os postes e o lote vazio, na ordem em que aparecem. Posições, medidas, recuos e cores são a olho; os fundos, os telhados e as janelas são inventados, as placas ficam em branco e há menos árvores que nas fotos, postas a olho. Onde as fotos não mostram os prédios estimados de dois ou três andares, eles viram casas baixas. A rua, com as árvores e os coqueiros, só é desenhada no presente.', 'The seafront street of Tabatinga, from the corner of Rua Serafim to the last bend, follows street photos of February 2021: the turquoise hut, the bus shelter, the walls, the houses, the paving blocks, the poles and the open lot, in the order they appear. Positions, sizes, setbacks and colors are by eye; backs, roofs and windows are invented, signs are left blank, and there are fewer trees than in the photos, placed by eye. Where the photos show none of the estimated buildings of two or three floors, they are drawn as low houses. The street, its trees and coconut palms included, is drawn only for today.', [], ['Mapillary, marciosampaio, CC BY-SA 4.0', 'https://www.mapillary.com/app/?pKey=239208857958530']);
const munizStreet = claim('reconstruction', 'A Rua Raimundo Muniz, na Tabatinga, da curva da praia até a esquina da Rua Victor Soares, segue fotos de rua de fevereiro de 2021: o muro cor de tijolo com portõezinhos cobertos de telha, os muros brancos, o trecho fechado pelas copas, o muro bege, o de base de pedras de rio e a fileira de sobrados brancos com sacadas. Posições, medidas e cores são a olho; as casas atrás dos muros, os fundos, os telhados, as janelas e o número e o lugar das árvores são inventados. A rua, com as suas árvores, só é desenhada no presente.', 'Rua Raimundo Muniz, in Tabatinga, from the seafront bend to the corner of Rua Victor Soares, follows street photos of February 2021: the brick red wall with its small tile roofed gates, the white walls, the stretch closed over by the trees, the beige wall, the one with a river stone base and the row of white two story houses with balconies. Positions, sizes and colors are by eye; the houses behind the walls, backs, roofs, windows and the number and place of the trees are invented. The street, its trees included, is drawn only for today.', [], ['Mapillary, marciosampaio, CC BY-SA 4.0', 'https://www.mapillary.com/app/?pKey=611867953106736']);
const soaresStreet = claim('reconstruction', 'A Rua Victor Soares, na Tabatinga, da esquina da Rua Raimundo Muniz até o sobrado bege, segue fotos de rua de fevereiro de 2021: o muro branco alto na curva, os sobrados brancos com sacadas, o muro verde, o sobrado bege e o lugar da mata e da touceira de palmeiras. Posições, medidas e cores são a olho; cada planta, os quintais e o que as fotos não mostram são ilustração. A rua, com as suas árvores, só é desenhada no presente.', 'Rua Victor Soares, in Tabatinga, from the corner of Rua Raimundo Muniz to the beige house, follows street photos of February 2021: the tall white wall on the bend, the white two story houses with balconies, the green wall, the beige house and where the forest and the clump of palms stand. Positions, sizes and colors are by eye; each plant, the yards and what the photos do not show are illustration. The street, its trees included, is drawn only for today.', [], ['Mapillary, marciosampaio, CC BY-SA 4.0', 'https://www.mapillary.com/app/?pKey=200258165121440']);
const serafimStreet = claim('reconstruction', 'A Rua Serafim Marquês, na Tabatinga, segue cinco fotos de rua de fevereiro de 2021: a viela de areia entre dois muros, os blocos vazados no muro branco, o galpão azul claro com chapas listradas no alto, o portão e a cobertura na ponta, o pátio e a parede branca de topo inclinado. Posições, medidas, recuos e cores são a olho; a largura da viela também. Os fundos, os telhados, as manchas, a tinta descascada, as marcas de pneu, o número de árvores e plantas, o que está preso aos muros e o que as fotos não mostram são invenção. Atrás da rua, seis blocos estimados em 23 a 34 m aparecem com 4 a 12 m, a olho, como ilustração: do pátio, em 2021, não se vê nada tão alto; nos outros anos, é suposição. Aparece a partir de 2021.', 'Rua Serafim Marquês, in Tabatinga, follows five street photos of February 2021: the sandy lane between two walls, the openwork blocks in the white wall, the pale blue shed with striped sheets on top, the gate and canopy at its end, the yard and the white wall with a slanted top. Positions, sizes, setbacks and colors are by eye, the width of the lane too. Backs, roofs, stains, peeling paint, tire tracks, the number of trees and plants, what is fixed to the walls and whatever the photos do not show are invented. Behind the street, six blocks estimated at 23 to 34 m are drawn at 4 to 12 m, by eye, as illustration: from the yard, in 2021, nothing that tall shows; other years are assumption. Shown from 2021.', [], ['Mapillary, marciosampaio, CC BY-SA 4.0', 'https://www.mapillary.com/app/?pKey=1714322455622192']);
const apolinarioStreet = claim('reconstruction', 'A Rua Antônio Apolinário Muniz, na Tabatinga, da orla até a escola, segue cinco fotos de rua de fevereiro de 2021: o portão alto de barras com concertina, os muros bege, o muro verde claro com portões de correr, a cerca viva aparada, os postes, o piso de blocos sextavados e o muro ocre da escola ao fundo. Posições, medidas e cores são a olho. As casas atrás dos muros, os fundos, os telhados, as manchas e remendos, o número e o lugar das árvores e plantas e o que as fotos não mostram são invenção. Os jardins, caminhos, pátios e divisas dentro dos muros são ilustração. Aparece a partir de 2021.', 'Rua Antônio Apolinário Muniz, in Tabatinga, from the seafront to the school, follows five street photos of February 2021: the tall barred gate with concertina wire, the beige walls, the pale green wall with sliding gates, the clipped hedge, the poles, the hexagonal paving and the ocher school wall at the end. Positions, sizes and colors are by eye. The houses behind the walls, backs, roofs, stains and repairs, the number and place of trees and plants and whatever the photos do not show are invented. The gardens, paths, paved yards and lot walls inside are illustration. Shown from 2021.', [], ['Mapillary, marciosampaio, CC BY-SA 4.0', 'https://www.mapillary.com/app/?pKey=1186205018467742']);
const tabatingaMouth = claim('reconstruction', 'Na foz do Rio Tabatinga, a mata chega à água até a curva onde o rio se afasta dela, como nas imagens de satélite. Fotos mostram a laje de granito que desce até o rio, a água cor de chá, os bancos de areia e a margem de areia cortada em barranco. O tamanho e a forma da laje são estimados nessas fotos, de autor não registrado. A foz e os bancos foram posicionados à mão; os trechos da margem que aparecem como barranco são definidos por sorteio.', 'At the mouth of the Rio Tabatinga the woods come down to the water as far as the bend where the river leaves them, as in satellite images. Photos show the granite ledge sloping into the river, the tea colored water, the sand bars and the sand bank cut into a low scarp. The ledge\'s size and shape are estimated from these photos, whose authors are not recorded. The mouth and the bars were placed by hand; which stretches of bank stand as a scarp is drawn by lot.', ['satellite'], ['Sentinel-2', 'https://registry.opendata.aws/sentinel-2-l2a-cogs/']);
const tabatinga = claim('reconstruction', 'Na Tabatinga, as piscinas e 106 casas do Costa Verde têm o lugar e o contorno do mapa. O gramado, os coqueiros, as casas claras, os blocos de telha perto do hotel e o terraço na ponta seguem uma foto aérea e um vídeo de drone de Fernando Imagens. Cada fachada e cada coqueiro são inventados.', 'In Tabatinga, the pools and 106 houses of Costa Verde have the place and outline of the map. The lawns, the coconut palms, the pale houses, the tiled blocks near the hotel and the terrace on the headland follow an aerial photo and a drone video by Fernando Imagens. Each front and each palm is invented.', [], ['OpenStreetMap', 'https://www.openstreetmap.org/copyright']);
const crowd = claim('illustration', 'A gente, os guarda-sóis e as mesas na praia. Ninguém foi contado.', 'The people, umbrellas and tables on the beach. Nobody was counted.');
const breeze = claim('illustration', 'O vento nas árvores, as nuvens, o balanço dos barcos, e o tamanho e a direção das ondas em mar aberto. O vento sopra de leste-nordeste, a média atual da região.', 'The wind in the trees, the clouds, the rocking of the boats, and the size and direction of the waves offshore. The wind blows from the east-northeast, the average in the region today.', [], PSL);

export const EVIDENCE = {
  planet: {
    magma: [oldEarth, oldestCrystal, moltenEarth, claim('illustration', 'O desenho da lava e das placas escuras.', 'The pattern of the lava and the dark plates.')],
    snowball: [
      claim('evidence', 'Houve gelo ao nível do mar perto do equador. Uma camada de cinza no meio dos restos de geleira tem 716,5 milhões de anos.', 'There was ice at sea level near the equator. A layer of ash among the glacier remains is 716.5 million years old.', ['uranium', 'magnetism', 'rocks'], doi('Macdonald 2010', '10.1126/science.1183325')),
      claim('hypothesis', 'O planeta inteiro congelado. A ideia é forte, mas ainda se discute se sobrou mar aberto.', 'The whole planet frozen. The idea is strong, but whether some open sea remained is still debated.'),
      claim('illustration', 'Os continentes sob o gelo: os mapas usados aqui não chegam a esta época.', 'The continents under the ice: the maps used here do not reach this time.'),
      windPast,
    ],
    gondwanaIce: [iceMarks, iceDates, mapOf('A posição dos continentes, juntos no sul.', 'The position of the continents, together in the south.'), claim('illustration', 'O contorno do gelo, as florestas e os desertos.', 'The outline of the ice, the forests and the deserts.'), windPast],
    pangaea: [
      extinction,
      claim('evidence', 'Rochas e fósseis iguais aparecem dos dois lados do Atlântico: os continentes estiveram juntos.', 'The same rocks and fossils turn up on both sides of the Atlantic: the continents were once joined.', ['fossils', 'rocks'], ['USGS, This Dynamic Earth', 'https://pubs.usgs.gov/gip/dynamic/continents.html']),
      mapOf('A forma de Pangeia e a altura das montanhas. A longitude é a parte mais incerta.', 'The shape of Pangaea and the height of its mountains. Longitude is the least certain part.'),
      claim('illustration', 'As cores de deserto e floresta seguem uma regra simples, sem modelo de clima.', 'The colors of desert and forest follow a simple rule, with no climate model.'),
      windPast,
    ],
    atlantic: [
      lava,
      claim('evidence', 'As faixas do fundo do Atlântico registram a América do Sul e a África se afastando.', 'The stripes on the Atlantic floor record South America and Africa moving apart.', ['seafloor'], ['USGS, This Dynamic Earth', 'https://pubs.usgs.gov/gip/dynamic/developing.html']),
      mapOf('O contorno das costas nesta data.', 'The outline of the coasts at this date.'),
      claim('illustration', 'As cores da terra e as nuvens.', 'The colors of the land and the clouds.'),
      windPast,
    ],
    chicxulub: [
      impactDate,
      claim('evidence', 'A cratera existe, enterrada sob o México.', 'The crater exists, buried under Mexico.', ['rocks'], doi('Hildebrand 1991', '10.1130/0091-7613(1991)019%3C0867:CCAPCT%3E2.3.CO;2')),
      claim('hypothesis', 'O asteroide como causa principal da extinção. É a explicação mais aceita; o peso dos vulcões da Índia ainda se discute.', 'The asteroid as the main cause of the extinction. It is the most accepted explanation; how much India\'s volcanoes counted is still debated.'),
      mapOf('Onde cada continente estava, e a distância até o impacto.', 'Where each continent was, and the distance to the impact.'),
      claim('illustration', 'O tamanho e a cor do clarão.', 'The size and color of the flash.'),
      windPast,
    ],
    india: [
      claim('evidence', 'A Índia se aproximava da Ásia a uns 15 cm por ano, e entre 50 e 35 milhões de anos atrás caiu para 4.', 'India was closing in on Asia at some 15 cm a year, and between 50 and 35 million years ago it fell to 4.', ['seafloor'], doi('Copley 2010', '10.1029/2009JB006634')),
      claim('hypothesis', 'Quando as duas se tocaram. A maioria das estimativas fica entre cerca de 60 e 50 milhões de anos; o mapa usado aqui ainda mostra mar entre elas aos 50.', 'When the two touched. Most estimates fall between about 60 and 50 million years ago; the map used here still shows sea between them at 50.', ['magnetism'], doi('Hu 2016', '10.1016/j.earscirev.2016.07.014')),
      mapOf('A posição da Índia no meio do oceano.', 'The position of India in the middle of the ocean.'),
      claim('illustration', 'As cores da terra e as nuvens.', 'The colors of the land and the clouds.'),
      windPast,
    ],
    iceAge: [
      lowSea,
      claim('reconstruction', 'A nova linha da costa é o relevo de hoje com o mar 120 m mais baixo.', 'The new coastline is today\'s relief with the sea 120 m lower.', [], PALEOMAP),
      claim('reconstruction', 'O contorno do gelo na América do Norte e na Eurásia, traçado a partir de milhares de datas das marcas que ele deixou.', 'The outline of the ice in North America and Eurasia, drawn from thousands of dates on the marks it left.', ['carbon'], doi('Dalton 2023', '10.1016/j.quascirev.2023.108345')),
      claim('reconstruction', 'A parte da Eurásia vem de outro estudo.', 'The Eurasian part comes from another study.', ['carbon'], ['DATED-1, Hughes 2016', 'https://doi.org/10.1594/PANGAEA.848117']),
      claim('reconstruction', 'O gelo da Groenlândia e da Islândia vem de um terceiro estudo, que modela o gelo do planeta a cada 2.500 anos. Aqui aparece o passo de 20.000 anos atrás, o mais próximo dos 21.000 do resto. Para essa data o estudo reaproveita contornos de reconstruções anteriores; a espessura é cálculo dele. No oeste da Groenlândia, esse contorno é menor que o de Batchelor e colegas (2019) e para antes da borda da plataforma, onde dados do fundo do mar mostram que o gelo chegou (região de Disko e Uummannaq).', 'The ice of Greenland and Iceland comes from a third study, which models the planet\'s ice every 2,500 years. Shown here is the 20,000-years-ago step, the nearest to the 21,000 of the rest. For that date the study reuses outlines from earlier reconstructions; the thickness is its own calculation. In West Greenland this outline is smaller than that of Batchelor and colleagues (2019) and stops short of the shelf edge, which seafloor data show the ice reached (Disko and Uummannaq region).', [], doi('Gowan 2021', '10.1038/s41467-021-21469-w')),
      claim('reconstruction', 'Outra síntese, de Batchelor e colegas (2019), põe o gelo da Groenlândia na borda da plataforma, seguindo levantamentos do fundo do mar. Não é uma checagem independente: as duas partem do mesmo livro de compilações, de Ehlers e colegas (2011).', 'Another synthesis, by Batchelor and colleagues (2019), puts Greenland\'s ice at the shelf edge, following surveys of the seafloor. It is not an independent check: both start from the same book of compilations, by Ehlers et al. (2011).', [], doi('Batchelor 2019', '10.1038/s41467-019-11601-2')),
      claim('evidence', 'Formas do fundo do mar e sedimentos mostram que o gelo do centro-oeste da Groenlândia, nas regiões de Disko e Uummannaq, chegou à borda da plataforma durante a última glaciação. As datações indicam que ele já recuava há cerca de 15 mil anos.', 'Seafloor landforms and sediments show that the ice of central West Greenland, in the Disko and Uummannaq region, reached the edge of the shelf during the last glaciation. Radiocarbon dates show it was already retreating about 15,000 years ago.', ['carbon'], doi('Dowdeswell 2014', '10.1016/j.quascirev.2013.09.007')),
      claim('illustration', 'As manchas de gelo no meio do oceano Ártico e as nuvens.', 'The patches of ice in the middle of the Arctic Ocean, and the clouds.'),
      windPast,
    ],
    today: [
      claim('evidence', 'A cor da terra e do mar, em setembro de 2004.', 'The color of land and sea, in September 2004.', ['satellite'], ['NASA, Blue Marble', 'https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/']),
      claim('reconstruction', 'O vento que leva as nuvens é a média de 1991 a 2020, a uns 1.500 m de altura. Um segundo na tela vale uma hora.', 'The wind that carries the clouds is the average of 1991 to 2020, some 1,500 m up. One second on screen is one hour.', [], PSL),
      claim('illustration', 'As nuvens e as tempestades.', 'The clouds and the storms.'),
    ],
  },
  city: {
    magma: [oldEarth, oldestCrystal, moltenEarth, claim('illustration', 'Todo o relevo e a lava que você vê.', 'All the relief and lava you see.')],
    gondwanaIce: [iceMarks, iceDates, claim('hypothesis', 'Que ainda houvesse gelo neste ponto exato. As marcas conhecidas ficam no interior, e o gelo da Bacia do Paraná já tinha recuado.', 'That ice still lay on this exact spot. The known marks are inland, and the ice of the Paraná Basin had already retreated.'), claim('illustration', 'O relevo e a forma da geleira.', 'The relief and the shape of the glacier.')],
    pangaea: [
      extinction,
      claim('evidence', 'Dunas viradas em pedra existem no interior paulista. A idade delas é debatida, do Permiano ao Jurássico.', 'Dunes turned to stone exist in inland São Paulo. Their age is debated, from the Permian to the Jurassic.', ['rocks', 'fossils'], ['PeerJ 2018', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5961629']),
      claim('hypothesis', 'O deserto neste ponto exato.', 'The desert at this exact spot.'),
      claim('illustration', 'O relevo e o desenho das dunas.', 'The relief and the pattern of the dunes.'),
    ],
    atlantic: [lava, claim('evidence', 'Diques de rocha basáltica do Cretáceo Inferior, de 134 a 130 milhões de anos, cortam a Ilhabela: por ali o magma subiu por fendas. Isso não prova que a lava correu por este ponto.', 'Early Cretaceous basalt dikes, 134 to 130 million years old, cut across Ilhabela: magma rose through cracks there. That does not prove lava ran over this spot.', ['rocks', 'argon'], ['Brazilian Journal of Geology, Ilhabela', 'https://www.scielo.br/j/bjgeo/a/pLBNSCZc9MT48B6g3F5J5pt/?lang=en']), claim('hypothesis', 'Lava cobrindo este ponto exato. As camadas conhecidas ficam no interior e no sul.', 'Lava covering this exact spot. The known layers are inland and in the south.'), claim('illustration', 'O relevo e o caminho dos rios de lava.', 'The relief and the course of the rivers of lava.')],
    chicxulub: [
      impactDate,
      claim('evidence', 'Gigantes de pescoço longo viviam no interior do Brasil. Não há fóssil deles neste litoral.', 'Long-necked giants lived inland in Brazil. No fossil of them comes from this coast.', ['fossils'], ['Salgado e Carvalho 2008', 'https://doi.org/10.1111/j.1475-4983.2008.00781.x']),
      claim('evidence', 'A serra subiu entre o fim do Cretáceo e o Paleoceno, pelas marcas do resfriamento das rochas.', 'The range rose between the end of the Cretaceous and the Paleocene, from the marks rocks keep as they cool.', ['rocks'], ['Siqueira Ribeiro 2011', 'https://rbgeomorfologia.org.br/rbg/article/download/254/188/1009']),
      claim('hypothesis', 'Que ela nasceu onde hoje é mar e recuou até aqui.', 'That it rose where the sea is today and wore back to here.'),
      claim('illustration', 'O relevo, a mata e os animais.', 'The relief, the forest and the animals.'),
      breeze,
    ],
    iceAge: [
      lowSea,
      claim('reconstruction', 'A baía seca é o fundo do mar de hoje, sem a lama que chegou depois.', 'The dry bay is today\'s seabed, without allowing for the mud that came later.'),
      claim('evidence', 'A Serra do Mar paulista tinha mata. O pólen mostra uma mata com coníferas, de clima frio e úmido, alguns milhares de anos antes desta época, e o carbono do solo indica plantas típicas de mata depois.', 'The Serra do Mar in São Paulo was forested. Pollen shows a cool, humid forest with conifers some thousands of years before this time, and carbon in the soil points to plants typical of forest later.', ['fossils', 'carbon'], doi('Pessenda 2009', '10.1016/j.yqres.2009.01.008')),
      claim('hypothesis', 'A mata sobre a baía seca. Modelos de clima e pólen de lugares próximos apontam para isso, mas nenhum resto dela neste fundo de mar foi encontrado nas fontes usadas aqui.', 'The forest on the dry bay. Climate models and pollen from nearby places point to it, but the sources used here report no remains of it from this seabed.', ['fossils'], doi('Pinaya 2024', '10.1038/s41598-024-51763-8')),
      claim('illustration', 'O formato e a mistura das árvores. As mais altas imitam araucárias. Pinaya 2024 as propõe para a plataforma exposta, por modelos de nicho e pólen de sítios da costa; não há pólen da própria plataforma. Também pode ter havido trechos de campo.', 'The shape and the mix of the trees. The tallest ones imitate araucarias. Pinaya 2024 proposes them for the exposed shelf, from niche models and pollen of coastal sites; there is no pollen from the shelf itself. There may also have been patches of grassland.'),
      breeze,
    ],
    highSea: [
      claim('evidence', 'Conchas que viviam na linha da água ficaram acima dela, na costa do Brasil.', 'Shells that lived at the waterline were left above it, along the coast of Brazil.', ['carbon'], doi('Angulo 2006', '10.1016/j.quascirev.2005.03.008')),
      claim('reconstruction', 'O mar 3 m mais alto aqui. A medida vem de outras partes da costa, e a altura exata ainda é revista. O auge pode ter sido mais cedo, de 6 a 7 mil anos atrás, porque as idades de vermetídeos em bloco saem mais jovens que as de conchas isoladas.', 'The sea 3 m higher here. The figure comes from other parts of the coast, and the exact height is still being revised. The peak may have come earlier, 6 to 7 thousand years ago, because ages of bulk vermetid samples come out younger than those of single shells.', [], ['Angulo 2026, Quaternary Science Reviews', 'https://eprints.whiterose.ac.uk/id/eprint/237046']),
      claim('illustration', 'O contorno da água, porque a planície mudou desde então.', 'The outline of the water, because the plain has changed since.'),
      waves,
      breeze,
    ],
    tupi: [
      claim('evidence', 'O nome Caraguatatuba vem do tupi.', 'The name Caraguatatuba comes from Tupi.', [], ['IBGE', 'https://biblioteca.ibge.gov.br/visualizacao/dtb/saopaulo/caraguatatuba.pdf']),
      claim('hypothesis', 'A planície em 1500: plantas rasteiras e jundu atrás da praia, mata de restinga adiante e manguezal nas margens baixas perto da foz dos rios. As faixas estão descritas para Caraguatatuba; onde ficavam em 1500 é inferido do relevo.', 'The plain in 1500: creeping plants and jundu behind the beach, restinga forest beyond, and mangrove on the low banks near the river mouths. The belts are described for Caraguatatuba; where they lay in 1500 is inferred from the relief.', [], ['Mantovani 1992, A vegetação sobre a restinga em Caraguatatuba', 'https://rif.emnuvens.com.br/revista/article/download/249/232/229']),
      claim('hypothesis', 'O Rio Juqueriquerê como limite sul das terras tupinambás, e a enseada como dos gueromimis, que Campos (2000) põe entre os povos de língua jê. Não há fonte que situe aldeias aqui.', 'The Juqueriquerê as the southern edge of Tupinambá land, and the bay as that of the Gueromimis, whom Campos (2000) places among the Jê-speaking peoples. No source locates villages here.', [], ['Grinet 2015, dissertação, citando Campos 2000', 'https://universidadebrasil.edu.br/portal/_biblioteca/uploads/20210519005909.pdf']),
      claim('illustration', 'As cores e as árvores. O relevo é o de hoje. O manguezal fica onde o chão é baixo junto aos rios, o jundu nos 60 m atrás da praia; aldeias e clareiras não estão desenhadas.', 'The colors and the trees. The relief is today\'s. Mangrove is drawn where the ground is low by the rivers, jundu in the 60 m behind the beach; villages and clearings are not drawn.'),
      bayWaterPast,
      waves,
      breeze,
    ],
    y1975: [
      claim('evidence', 'A represa de Paraibuna ainda enchia. Em fevereiro de 1975, só as pontas do lago chegavam aqui.', 'The Paraibuna reservoir was still filling. In February 1975 only the tips of the lake reached here.', ['satellite'], ['Landsat 2, USGS', 'https://planetarycomputer.microsoft.com/api/stac/v1/collections/landsat-c2-l1/items/LM02_L1TP_234076_19750216_02_T2']),
      claim('reconstruction', 'Quanto de cada quadra estava construído, estimado em imagens de satélite.', 'How much of each block was built, estimated from satellite images.', ['satellite'], ['GHSL, Comissão Europeia', 'https://human-settlement.emergency.copernicus.eu/']),
      claim('illustration', 'Quais prédios já existiam: é um sorteio.', 'Which buildings already stood: it is drawn by lot.'),
      ground1975,
      paving,
      claim('evidence', 'Os contornos da Tamoios abriram em 2023 e 2024, e a nova subida da serra em 2022. Nenhum deles aparece aqui.', 'The Tamoios bypasses opened in 2023 and 2024, and the new climb of the range in 2022. None of them is drawn here.', [], ['Concessionária Tamoios', 'https://www23.concessionariatamoios.com.br/noticias/show/1283/nova-serra-da-tamoios-e-inaugurada']),
      claim('illustration', 'O traçado das ruas pequenas é o de hoje. Algumas podem não existir ainda.', 'The layout of small streets is today\'s. Some may not exist yet.'),
      monuments,
      landmarks,
      squares,
      crowd,
      bayWaterPast,
      waves,
      breeze,
    ],
    today: [
      claim('evidence', 'O relevo (ajustado à beira d\'água no morro da Tabatinga), a cor do chão, as ruas e a planta dos prédios.', 'The relief (adjusted at the waterline of the Tabatinga headland), the color of the ground, the streets and the building footprints.', ['satellite'], ['Copernicus DEM', 'https://registry.opendata.aws/copernicus-dem/']),
      claim('reconstruction', 'A altura dos prédios.', 'The height of the buildings.', ['satellite'], ['Open Buildings', 'https://sites.research.google/gr/open-buildings/temporal']),
      claim('evidence', 'O contorno da costa e o caminho dos rios. A areia nas fozes é a de julho de 2026, na maré baixa, e muda a cada cheia.', 'The shoreline and the course of the rivers. The sand at river mouths is that of July 2026, at low tide, and shifts with every flood.', [], ['OpenStreetMap', 'https://www.openstreetmap.org/copyright']),
      claim('evidence', 'Onde a costa é de pedra: pontas e ilhas fora das praias mapeadas.', 'Where the shore is rock: headlands and islands away from the mapped beaches.', [], ['OpenStreetMap', 'https://www.openstreetmap.org/copyright']),
      claim('reconstruction', 'No morro ao sul do Rio Tabatinga, os trechos em que a rocha aparece e aqueles em que a mata chega à água foram lidos a olho numa imagem aérea de data não informada.', 'On the headland south of the Rio Tabatinga, where rock shows and where the forest reaches the water were read by eye from an aerial picture of unstated date.', ['satellite'], ['Esri World Imagery', 'https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9']),
      claim('reconstruction', 'O tom rosado vem de uma foto de 2005 geolocalizada nesse morro.', 'The pinkish tone comes from a 2005 photo geotagged on this headland.', [], ['Silvio Emanuel Ferna…, Wikimedia Commons', 'https://commons.wikimedia.org/wiki/File:Praia_de_Tabatinga_-_panoramio.jpg']),
      claim('illustration', 'A face de rocha nua no pé desse morro, com seus blocos, manchas e plantas, é desenhada; nenhuma foto a mostra.', 'The bare rock face at the foot of this headland, with its blocks, stains and plants, is drawn; no photo shows it.'),
      claim('reconstruction', 'Os prédios sobre a ponta oeste da Tabatinga: o contorno vem de satélite; a altura e as cores, de fotos de 2005.', 'The buildings on the headland at the west end of Tabatinga: the outline comes from satellites, the height and colors from photos of 2005.', ['satellite'], ['Silvio Emanuel Ferna…, Wikimedia Commons', 'https://commons.wikimedia.org/wiki/File:Praia_de_Tabatinga_-_panoramio.jpg']),
      claim('evidence', 'Onde os barcos estão no mar: são os da manhã de 19 de julho de 2026, vistos por satélite. O tipo de cada um é sorteado, entre os que aparecem num vídeo da Tabatinga.', 'Where the boats are at sea: those of the morning of 19 July 2026, seen by satellite. The type of each is drawn by lot, among those in a video of Tabatinga.', ['satellite'], ['Sentinel-2', 'https://registry.opendata.aws/sentinel-2-l2a-cogs/']),
      claim('illustration', 'A largura da maioria dos rios e de suas fozes, o correr da água, a forma de cada pedra, as fachadas, com portas, janelas, sacadas, lojas e cores, os telhados, as calçadas, o lugar e a espécie de cada árvore e palmeira, e o chão visto de perto dentro da mata.', 'The width of most rivers and of their mouths, the run of the water, the shape of each rock, the fronts, with their doors, windows, balconies, shops and colors, the roofs, the sidewalks, the place and kind of each tree and palm, and the forest floor seen up close.'),
      gatedPlace,
      greenWall,
      tabatinga,
      rampStreet,
      seafrontStreet,
      munizStreet,
      soaresStreet,
      serafimStreet,
      apolinarioStreet,
      tabatingaMouth,
      gatedLook,
      monuments,
      landmarks,
      seafront,
      martim,
      barra,
      squares,
      crowd,
      bayWater,
      waves,
      breeze,
    ],
  },
};
EVIDENCE.city.y2000 = [...EVIDENCE.city.y1975.slice(1).map((c) => (c === ground1975 ? ground2000 : c)), gatedPlace, greenWall, gatedLook];
