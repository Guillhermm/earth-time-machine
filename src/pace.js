// Slow devices get fewer pixels rather than fewer frames. Returns how many pixels to draw per CSS pixel, given how long each frame took.
// Once at the fewest pixels and still well slower than late, past bare, it gives up detail instead, a step at a time, up to
// steps: a frame near the ground is bound by its triangles, which fewer pixels do not help. bare is set apart so that a large
// screen merely short of 60 frames a second keeps its detail.
export const createPace = ({ most = 1.5, least = 0.5, late = 30, bare = 45, start = Infinity, steps = 0 } = {}) => {
  let ratio = Math.max(least, Math.min(globalThis.devicePixelRatio || 1, most, start));
  let usual = 16;
  let given = 0;
  return {
    ratio: () => ratio,
    detail: () => given,
    // A long pause is a hidden tab or a page still loading, not a slow drawing.
    watch: (ms) => {
      if (ms < 200) usual += (ms - usual) * 0.03;
      if (usual <= late) return;
      if (ratio > least) ratio = Math.max(least, ratio * 0.8);
      else if (given < steps && usual > bare) given += 1;
      else return;
      usual = 16;
    },
    // One frame timed on purpose, before anything moves: too slow, and the resolution drops at once. Says whether it did.
    judge: (ms) => {
      if (ms <= late || ratio <= least) return false;
      ratio = Math.max(least, ratio * 0.8);
      return true;
    },
  };
};
