// Slow devices get fewer pixels rather than fewer frames while the camera moves. ratio() is how many pixels to draw per CSS
// pixel, given what watch() was told: how long each frame took and whether the camera moved. Once at the fewest pixels and
// still well slower than late, past bare, moving frames give up detail instead, a step at a time, up to steps: a frame near
// the ground is bound by its triangles, which fewer pixels do not help. bare is set apart so that a large screen merely short
// of 60 frames a second keeps its detail.
// With rise, a camera at rest is drawn with all the pixels and detail while a frame takes under REST_LATE, about 8 a second,
// since a soft or shadowless picture is what one looks at longest; past that it gives up pixels first, then detail. What
// moving frames lost comes back after they have been comfortably fast for a while, and a rise that does not hold doubles the
// next wait. Detail is lost only past bare, so it comes back at three quarters of it; pixels, lost past late, wait for EARLY.
const SETTLE = 400;
const PAUSE = 200;
const REST_PAUSE = 1000;
const EARLY = 22;
const REST_LATE = 120;
// Past this a frame at rest is not queued behind another: a movement would wait for them all.
const QUEUE_LATE = 50;
// A step more pixels is about half as much drawing again, which still fits under REST_LATE from here.
const REST_EARLY = 70;
const PATIENCE = 4000;
const LONGEST = 240000;
const PROBATION = 15000;
// The frames around a change of what is drawn carry the queued ones of before, and say nothing of the drawing.
const CHANGED = 3;

// Sizes the canvas for full pixels per CSS pixel and returns the part of it to draw for ratio, from its bottom left corner,
// stretched over the whole by the compositor. The buffer is only made again when the window changes, since that stalls.
export const fit = (canvas, ratio, full) => {
  const [width, height] = [canvas.clientWidth, canvas.clientHeight].map((side) => Math.round(side * full));
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  const part = [canvas.clientWidth, canvas.clientHeight].map((side) => Math.round(side * ratio));
  // One pixel less than drawn, so that the stretch never samples past the edge of the part.
  const whole = part[0] === width && part[1] === height;
  canvas.style.transform = whole ? '' : `scale(${width / (part[0] - 1)}, ${height / (part[1] - 1)})`;
  return part;
};

export const createPace = ({ most = 1.5, least = 0.5, late = 30, bare = 45, start = Infinity, steps = 0, rise = true } = {}) => {
  const top = Math.max(least, Math.min(globalThis.devicePixelRatio || 1, most));
  let ratio = Math.max(least, Math.min(top, start));
  let still = top;
  let given = 0;
  let stillGiven = 0;
  let quiet = 0;
  let calm = 0;
  let rested = 0;
  let skip = 0;
  let restMs = 0;
  let patience = PATIENCE;
  const usual = { moving: 16, resting: 16 };
  // Time watched in each state since something it draws with was last raised.
  const since = { moving: Infinity, resting: Infinity };
  const resting = () => rise && quiet >= SETTLE;

  const lowered = (state) => {
    if (since[state] < PROBATION) patience = Math.min(LONGEST, patience * 2);
    since[state] = Infinity;
    usual[state] = 16;
    calm = rested = 0;
  };
  const raise = () => {
    if (given > 0) given -= 1;
    else if (ratio < top) ratio = Math.min(top, ratio / 0.8);
    else return;
    since.moving = 0;
    usual.moving = 16;
  };
  const measure = (state, ms) => {
    since[state] += ms;
    usual[state] += (ms - usual[state]) * 0.03;
    calm = usual[state] < (given > 0 ? bare * 0.75 : EARLY) ? calm + ms : 0;
    if (state === 'resting') {
      if (usual.resting > REST_LATE && (still > least || stillGiven < steps)) {
        if (still > least) still = Math.max(least, still * 0.8);
        else stillGiven += 1;
        lowered(state);
      }
    } else if (usual.moving > late && ratio > least) {
      ratio = Math.max(least, ratio * 0.8);
      lowered(state);
    } else if (usual.moving > bare && given < steps) {
      given += 1;
      lowered(state);
    }
    if (rise && calm >= patience) {
      calm = 0;
      raise();
    }
    if (state === 'resting' && (still < top || stillGiven > 0)) {
      rested = usual.resting < REST_EARLY ? rested + ms : 0;
      if (rested < patience) return;
      if (stillGiven > 0) stillGiven -= 1;
      else still = Math.min(top, still / 0.8);
      since.resting = rested = 0;
      usual.resting = 16;
    }
  };

  const pixels = () => (resting() ? still : ratio);
  const detail = () => (resting() ? stillGiven : given);

  return {
    ratio: pixels,
    detail,
    // The pixels the canvas needs room for.
    full: () => (rise ? top : ratio),
    slow: () => resting() && restMs > QUEUE_LATE,
    // A long pause is a hidden tab or a page still loading, not a slow drawing.
    watch: (ms, moving = true) => {
      const before = `${pixels()} ${detail()}`;
      const rest = resting();
      // A slow picture at rest is still a picture being drawn; only a far longer gap is a hidden tab.
      const counts = ms < (rest ? REST_PAUSE : PAUSE);
      if (skip > 0) skip -= 1;
      else if (counts) {
        if (rest) restMs = ms;
        measure(rest ? 'resting' : 'moving', Math.min(ms, PAUSE));
      }
      quiet = moving ? 0 : quiet + (counts ? ms : 0);
      if (`${pixels()} ${detail()}` !== before) skip = CHANGED;
    },
    // Frames timed on purpose, before anything moves: the resolution drops at once only if none of three fits. Says whether
    // it did.
    judge: (time) => {
      if (ratio <= least) return false;
      for (let k = 0; k < 3; k++) if (time() <= late) return false;
      ratio = Math.max(least, ratio * 0.8);
      return true;
    },
  };
};
