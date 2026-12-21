// Slow devices get fewer pixels rather than fewer frames. Returns how many pixels to draw per CSS pixel, given how long each frame took.
export const createPace = ({ most = 1.5, least = 0.5, late = 30, start = Infinity } = {}) => {
  let ratio = Math.max(least, Math.min(globalThis.devicePixelRatio || 1, most, start));
  let usual = 16;
  return {
    ratio: () => ratio,
    // A long pause is a hidden tab or a page still loading, not a slow drawing.
    watch: (ms) => {
      if (ms < 200) usual += (ms - usual) * 0.03;
      if (usual > late && ratio > least) { ratio = Math.max(least, ratio * 0.8); usual = 16; }
    },
    // One frame timed on purpose, before anything moves: too slow, and the resolution drops at once. Says whether it did.
    judge: (ms) => {
      if (ms <= late || ratio <= least) return false;
      ratio = Math.max(least, ratio * 0.8);
      return true;
    },
  };
};
