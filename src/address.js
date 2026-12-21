// The planet and the city hand each other the time, the language and where the visitor comes from in the address.
// English unless the address asks for Portuguese, whatever the browser's language.
export const readAddress = (search) => {
  const query = new URLSearchParams(search);
  return { lang: query.get('lang') === 'pt' ? 'pt' : 'en', time: query.get('time'), from: query.get('from'), place: query.get('place'), continent: query.get('continent'), spot: query.get('spot') };
};

export const writeAddress = (page, values) => `${page}?${new URLSearchParams(Object.entries(values).filter(([, v]) => v))}`;
