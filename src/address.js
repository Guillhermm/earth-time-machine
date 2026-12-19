// The planet and the city hand each other the time, the language and where the visitor comes from in the address.
export const readAddress = (search, spoken = 'en') => {
  const query = new URLSearchParams(search);
  const lang = query.get('lang');
  return { lang: ['pt', 'en'].includes(lang) ? lang : spoken.startsWith('pt') ? 'pt' : 'en', time: query.get('time'), from: query.get('from'), place: query.get('place'), continent: query.get('continent'), spot: query.get('spot') };
};

export const writeAddress = (page, values) => `${page}?${new URLSearchParams(Object.entries(values).filter(([, v]) => v))}`;
