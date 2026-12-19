const pt = {
  title: 'Caraguatatuba',
  brand: 'Máquina do Tempo da Terra',
  loading: 'Montando a cidade…',
  failed: 'Não deu para abrir a maquete. Ela precisa de um navegador com WebGL 2.',
  above: 'Ver do alto',
  below: 'Ver do chão',
  help: 'Arraste para andar. Botão direito ou dois dedos para girar. Role para aproximar. Dois cliques levam até o ponto.',
  credits: 'Contém dados Copernicus modificados (2026) e Copernicus DEM. Prédios: Microsoft, ODbL. Ruas: © colaboradores do OpenStreetMap, ODbL. Alturas: Google Open Buildings, CC BY 4.0. Crescimento: GHSL, Comissão Europeia. Fundo do mar: GMRT.',
  tags: { magma: 'Oceano de magma', gondwanaIce: 'Gelo em Gondwana', pangaea: 'Pangeia', atlantic: 'Nasce o Atlântico', chicxulub: 'Asteroide', iceAge: 'Era do gelo', highSea: 'Mar alto', tupi: 'Antes da cidade', y1975: '1975', y2000: '2000', today: 'Hoje' },
  names: {
    all: 'A cidade inteira', centro: 'Centro', indaia: 'Praia do Indaiá', santoAntonio: 'Morro Santo Antônio', martim: 'Martim de Sá', brava: 'Praia Brava',
    massaguacu: 'Massaguaçu', cocanha: 'Cocanha', tabatinga: 'Tabatinga', portoNovo: 'Porto Novo', serra: 'Serra do Mar',
  },
  stops: {
    magma: ['4,5 bilhões de anos', 'Não há chão', 'A superfície é rocha derretida. Nada deste lugar existe ainda, e o desenho é imaginação guiada pela ciência.'],
    gondwanaIce: ['300 milhões de anos', 'São Paulo debaixo de geleiras', 'Esta terra está perto do Polo Sul. O gelo deixou marcas em Salto e Itu; aqui, a forma dele é inventada.'],
    pangaea: ['250 milhões de anos', 'Nenhuma praia por perto', 'A África está logo ao lado e o Atlântico não existe. O deserto tem base nas dunas do interior paulista; este relevo é inventado.'],
    atlantic: ['133 milhões de anos', 'O continente se rasga', 'A lava cobre o sul do Brasil enquanto a África começa a se afastar. Onde corria cada rio de lava, ninguém sabe.'],
    chicxulub: ['66 milhões de anos', 'Montanhas no lugar da baía', 'Uma hipótese diz que a serra nasceu mais para dentro do mar de hoje e recuou até aqui. Os gigantes de pescoço longo são conhecidos no interior, não neste litoral.'],
    iceAge: ['21 mil anos', 'A baía é terra firme', 'O mar está uns 120 m mais baixo e a praia ficou muito longe daqui. O fundo da baía é o de hoje, e a vegetação aberta é uma estimativa.'],
    highSea: ['5.500 anos', 'O mar invade a planície', 'O mar chega a ficar de 2 a 4 m acima do atual; aqui ele sobe 3 m. O relevo é o de hoje, então o contorno da água é aproximado.'],
    tupi: ['1500', 'Antes da cidade', 'Sem prédios nem ruas, com mata da serra até a areia. A mata cobrindo a planície é uma hipótese.'],
    y1975: ['1975', 'A cidade é pequena', 'A área construída vem de uma estimativa por satélite. Quais prédios já existiam é sorteio dentro de cada quadra.'],
    y2000: ['2000', 'A orla se fecha', 'A área construída vem de uma estimativa por satélite. Quais prédios já existiam é sorteio dentro de cada quadra.'],
    today: ['Hoje', 'A cidade como ela é', 'Relevo, ruas, plantas dos prédios e cor do chão são dados reais. A altura dos prédios é estimada por satélite. Fachadas e árvores são ilustração.'],
  },
};

const en = {
  title: 'Caraguatatuba',
  brand: 'Earth Time Machine',
  loading: 'Building the city…',
  failed: 'The model could not open. It needs a browser with WebGL 2.',
  above: 'See from above',
  below: 'See from the ground',
  help: 'Drag to move. Right button or two fingers to turn. Scroll to zoom. Double click to go to a point.',
  credits: 'Contains modified Copernicus Sentinel data (2026) and Copernicus DEM. Buildings: Microsoft, ODbL. Streets: © OpenStreetMap contributors, ODbL. Heights: Google Open Buildings, CC BY 4.0. Growth: GHSL, European Commission. Seabed: GMRT.',
  tags: { magma: 'Magma ocean', gondwanaIce: 'Gondwana ice', pangaea: 'Pangaea', atlantic: 'Atlantic opens', chicxulub: 'Asteroid', iceAge: 'Ice age', highSea: 'High sea', tupi: 'Before the city', y1975: '1975', y2000: '2000', today: 'Today' },
  names: {
    all: 'The whole city', centro: 'Downtown', indaia: 'Indaiá beach', santoAntonio: 'Santo Antônio hill', martim: 'Martim de Sá', brava: 'Brava beach',
    massaguacu: 'Massaguaçu', cocanha: 'Cocanha', tabatinga: 'Tabatinga', portoNovo: 'Porto Novo', serra: 'Serra do Mar',
  },
  stops: {
    magma: ['4.5 billion years ago', 'There is no ground', 'The surface is molten rock. Nothing of this place exists yet, and the drawing is imagination guided by science.'],
    gondwanaIce: ['300 million years ago', 'São Paulo under glaciers', 'This land sits close to the South Pole. The ice left marks in Salto and Itu; its shape here is invented.'],
    pangaea: ['250 million years ago', 'No beach for a very long way', 'Africa is right next door and the Atlantic does not exist. The desert rests on dunes found inland; this relief is invented.'],
    atlantic: ['133 million years ago', 'The continent tears open', 'Lava covers southern Brazil while Africa starts to pull away. Nobody knows where each river of lava ran.'],
    chicxulub: ['66 million years ago', 'Mountains in place of the bay', 'One hypothesis says the range rose further out, under today\'s sea, and wore back to here. Long-necked giants are known inland, not from this coast.'],
    iceAge: ['21,000 years ago', 'The bay is dry land', 'The sea is some 120 m lower and the beach is far from here. The floor of the bay is today\'s, and the open vegetation is an estimate.'],
    highSea: ['5,500 years ago', 'The sea takes the plain', 'The sea reached 2 to 4 m above today; here it rises 3 m. The ground is today\'s, so the waterline is approximate.'],
    tupi: ['1500', 'Before the city', 'No buildings or streets, and forest from the mountains to the sand. Forest over the whole plain is a hypothesis.'],
    y1975: ['1975', 'The city is small', 'The built area comes from a satellite estimate. Which buildings already stood is drawn by lot inside each block.'],
    y2000: ['2000', 'The shore fills up', 'The built area comes from a satellite estimate. Which buildings already stood is drawn by lot inside each block.'],
    today: ['Today', 'The city as it is', 'Relief, streets, building footprints and ground color are real data. Building heights are a satellite estimate. Walls and trees are illustration.'],
  },
};

export const strings = { pt, en };
