// The machine's one rule: from the present it only goes back, and from the past it only goes forward.
export const HOME = Object.freeze({ phase: 'home', age: 0, start: 0 });

export const canPull = (state) => state.phase === 'home' || state.phase === 'pulling';

export const pull = (state, age) =>
  canPull(state) ? { ...state, phase: 'pulling', age: Math.max(0, age) } : state;

export const release = (state, destination) => {
  if (state.phase !== 'pulling') return state;
  return destination ? { phase: 'orbit', age: destination, start: destination } : HOME;
};

export const land = (state) => (state.phase === 'orbit' ? { ...state, phase: 'landed' } : state);

export const depart = (state) =>
  state.phase === 'landed' || state.phase === 'paused' ? { ...state, phase: 'returning' } : state;

export const advance = (state, age) => {
  if (state.phase !== 'returning' || age >= state.age) return state;
  return { ...state, age: Math.max(0, age) };
};

export const pause = (state) => (state.phase === 'returning' ? { ...state, phase: 'paused' } : state);

export const arriveHome = (state) =>
  state.phase === 'returning' && state.age === 0 ? { ...state, phase: 'back' } : state;

export const reset = (state) => (state.phase === 'back' ? HOME : state);

export const nextStop = (age, stops) =>
  stops.filter((stop) => stop.age < age).reduce((best, stop) => (!best || stop.age > best.age ? stop : best), null);
