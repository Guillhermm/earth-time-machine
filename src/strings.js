export const strings = {
  en: {
    title: 'Earth Time Machine',
    today: 'today', billion: 'billion years ago', million: 'million years ago', millionOne: 'million years ago', years: 'years ago',
    billionShort: 'billion', millionShort: 'million', thousandShort: 'thousand',
    speed: '{n} years per second',
    homeTitle: 'You never leave this spot',
    homeText: 'Only time moves. Pull the lever down: the deeper it goes, the older the world.',
    lever: 'Time lever', leverHint: 'Pull', leverLocked: 'From the past, the machine only goes forward.',
    notToScale: 'not to scale', toScale: 'true scale',
    destinations: { chicxulub: 'The last day', pangaea: 'Pangaea', magma: 'Sea of fire' },
    releasing: 'Let go to arrive',
    orbitHere: 'This is where {place} was', orbitUnknown: 'Nobody knows where this spot was',
    orbitTextKnown: 'The map is a model built from ancient rocks.', orbitTextUnknown: 'No map reaches this far back. The globe is an illustration.',
    land: 'Land here', depart: 'Live the way back', next: 'Keep going', hold: 'Wait here', skip: 'Skip to today',
    how: 'How do we know?', close: 'Close',
    evidence: { measured: 'Direct evidence', model: 'Model', hypothesis: 'Hypothesis' },
    witness: 'Live the day', backTitle: 'You are back', again: 'Set off again',
    backText: 'You just crossed {span}. If the trip had taken one day, our species would have shown up {first} before the end.',
    humans: { seconds: '{n} seconds', minutes: '{n} minutes' },
    spanMillion: '{n} million years', spanBillion: '{n} billion years',
    sound: 'Sound', soundOn: 'Sound on', soundOff: 'Sound off', language: 'Language', places: 'Other places', city: 'The city in 3D', globe: 'See from space', ground: 'Back to the ground',
    unsupported: 'This trip needs WebGL 2, which this browser does not offer.',
    failed: 'Part of the trip could not be loaded. Reload the page to try again.',
    credits: 'Maps: PALEOMAP, Scotese and Wright 2018. Temperature: Scotese 2021. Both CC BY 4.0. Positions: GPlates Web Service. Landscapes are illustrations.',
  },
  pt: {
    title: 'Máquina do Tempo da Terra',
    today: 'hoje', billion: 'bilhões de anos atrás', million: 'milhões de anos atrás', millionOne: 'milhão de anos atrás', years: 'anos atrás',
    billionShort: 'bilhões de', millionShort: 'milhões de', thousandShort: 'mil',
    speed: '{n} anos por segundo',
    homeTitle: 'Você não sai deste lugar',
    homeText: 'Só o tempo anda. Puxe a alavanca para baixo: quanto mais fundo, mais antigo o mundo.',
    lever: 'Alavanca do tempo', leverHint: 'Puxe', leverLocked: 'Do passado, a máquina só anda para a frente.',
    notToScale: 'fora de escala', toScale: 'escala real',
    destinations: { chicxulub: 'O último dia', pangaea: 'Pangeia', magma: 'Mar de fogo' },
    releasing: 'Solte para chegar',
    orbitHere: '{place} estava aqui', orbitUnknown: 'Ninguém sabe onde este ponto estava',
    orbitTextKnown: 'O mapa é um modelo, montado a partir de rochas antigas.', orbitTextUnknown: 'Nenhum mapa chega tão longe. O globo é uma ilustração.',
    land: 'Pousar aqui', depart: 'Viver a volta', next: 'Seguir', hold: 'Esperar aqui', skip: 'Ir direto para hoje',
    how: 'Como se sabe?', close: 'Fechar',
    evidence: { measured: 'Evidência direta', model: 'Modelo', hypothesis: 'Hipótese' },
    witness: 'Viver o dia', backTitle: 'Você voltou', again: 'Partir de novo',
    backText: 'Você acaba de atravessar {span}. Se a viagem tivesse levado um dia, a nossa espécie teria aparecido {first} antes do fim.',
    humans: { seconds: '{n} segundos', minutes: '{n} minutos' },
    spanMillion: '{n} milhões de anos', spanBillion: '{n} bilhões de anos',
    sound: 'Som', soundOn: 'Som ligado', soundOff: 'Som desligado', language: 'Idioma', places: 'Outros lugares', city: 'A cidade em 3D', globe: 'Ver do espaço', ground: 'Voltar ao chão',
    unsupported: 'Esta viagem precisa de WebGL 2, que este navegador não oferece.',
    failed: 'Parte da viagem não carregou. Recarregue a página para tentar de novo.',
    credits: 'Mapas: PALEOMAP, Scotese e Wright 2018. Temperatura: Scotese 2021. Ambos CC BY 4.0. Posições: GPlates Web Service. As paisagens são ilustrações.',
  },
};

const KEY = 'earth-time-machine.language';

export const initialLanguage = (stored, preferred) => {
  if (stored in strings) return stored;
  const match = preferred.map((tag) => tag.slice(0, 2).toLowerCase()).find((tag) => tag in strings);
  return match ?? 'en';
};

export const loadLanguage = () => initialLanguage(localStorage.getItem(KEY), navigator.languages ?? []);
export const saveLanguage = (lang) => localStorage.setItem(KEY, lang);
