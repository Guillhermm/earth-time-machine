import { landmarkShapes } from './landmarks.js';

// Two workers hold some 800 MB between them at their peak, more than a small device has to spare: one does there, a second later.
export const shapersFor = (memory = 8, handheld = false) => (memory <= 4 || handheld ? 1 : 2);

const start = () => new Worker(new URL('./landmark-worker.js', import.meta.url), { type: 'module' });

// One promise per landmark for its meshes, shaped in workers, each its share; if one cannot start or fails, all are stopped and
// what is left is shaped here. A landmark marked late is shaped after all the others of its worker: the city opens without it,
// and if the workers fail it is left out, as shaping it here would stall a city already open.
export const shapeLandmarks = (placed, { workers = 2, make = start, shape = landmarkShapes } = {}) => {
  const settle = placed.map(() => null);
  const shaped = placed.map((_, i) => new Promise((done) => { settle[i] = done; }));
  const left = new Set(placed.keys());
  const running = [];
  const byHand = (why, error) => {
    console.warn(why, error.message);
    running.forEach((one) => one.terminate());
    left.forEach((i) => {
      settle[i](placed[i].late ? null : shape(placed[i]));
      settle[i] = null;
    });
    left.clear();
  };
  try {
    Array.from({ length: workers }, (_, k) => {
      const at = [...placed.keys()].filter((i) => i % workers === k).sort((a, b) => Boolean(placed[a].late) - Boolean(placed[b].late));
      const shaping = make();
      running.push(shaping);
      let waiting = at.length;
      shaping.onmessage = ({ data: { i, parts } }) => {
        if (left.delete(i)) settle[i](parts);
        // The promise would keep its meshes for as long as this could still settle it.
        settle[i] = null;
        waiting -= 1;
        if (!waiting) shaping.terminate();
      };
      shaping.onerror = (error) => byHand('Landmark worker failed, shaping here:', error);
      shaping.postMessage({ placed: at.map((i) => placed[i]), at });
    });
  } catch (error) {
    byHand('Landmark worker could not start, shaping here:', error);
  }
  return shaped;
};
