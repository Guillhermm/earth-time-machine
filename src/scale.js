// Ages are in millions of years before present (Ma).
export const EARTH_AGE = 4567;

export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);

// The lever's slot is not to scale: each destination gets an equal share of it.
// `notches` runs from the present to the oldest destination.
export const leverToAge = (position, notches) => {
  const p = clamp(position) * notches.length;
  const i = Math.min(Math.floor(p), notches.length - 1);
  const t = p - i;
  if (i === 0) return notches[0] * t * t * t;
  return Math.exp(mix(Math.log(notches[i - 1]), Math.log(notches[i]), t));
};

export const nearestNotch = (position, notches) => {
  const i = Math.round(clamp(position) * notches.length);
  return i === 0 ? null : notches[i - 1];
};

export const notchPosition = (age, notches) => (notches.indexOf(age) + 1) / notches.length;

export const trueScale = (age) => clamp(age / EARTH_AGE);

// Travel is even on a logarithmic clock, so the last thousand years get their share of the trip.
const FLOOR = 0.0002;
export const ageBetween = (from, to, t) =>
  t >= 1 ? to : Math.exp(mix(Math.log(from + FLOOR), Math.log(to + FLOOR), smooth(clamp(t)))) - FLOOR;

// How long ago something happened if the whole trip home lasted one day.
export const secondsInOneDay = (age, start) => (age / start) * 86400;

export const ageToLever = (age, notches) => {
  if (age >= notches[notches.length - 1]) return 1;
  let [low, high] = [0, 1];
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (leverToAge(middle, notches) < age) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
};
