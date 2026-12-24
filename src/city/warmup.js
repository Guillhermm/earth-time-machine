// When the driver may be given one more program to set up. Each takes it a tenth of a second or more, so it is done only while
// nothing is going on: the camera and the hands still for a while, and normal frames since the last one.
export const createQueue = ({ quiet = 400, rest = 200, slow = 50 } = {}) => {
  const held = new Set();
  let stirred = -Infinity, calm = 0;
  const stir = (now) => { stirred = now; };
  // An input event of the window: a key or a pointer stays down until its own release.
  const input = (event, now) => {
    const key = event.pointerId ?? event.code;
    if (event.type === 'pointerdown' || event.type === 'keydown') held.add(key);
    else if (event.type === 'pointerup' || event.type === 'pointercancel' || event.type === 'keyup') held.delete(key);
    else if (event.type === 'blur') held.clear();
    stir(now);
  };
  // frame: how long the last one took.
  const ready = (now, frame) => {
    calm = frame > slow ? 0 : calm + frame;
    return !held.size && now - stirred >= quiet && calm >= rest;
  };
  const ran = () => { calm = 0; };
  return { stir, input, ready, ran };
};
