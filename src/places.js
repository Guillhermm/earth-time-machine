// Every folder in data/places, with the default place first.
export const PLACES = [
  { id: 'caraguatatuba', name: 'Caraguatatuba' },
  { id: 'campinas', name: 'Campinas' },
];

export const choosePlace = (search) => {
  const wanted = new URLSearchParams(search).get('place');
  return (PLACES.find(({ id }) => id === wanted) ?? PLACES[0]).id;
};
