import { shapeGround } from './relief.js';

// Shaping one invented ground takes a few hundred milliseconds, long enough to stall the arrival flight on the main thread.
onmessage = ({ data: { ids, size } }) => {
  ids.forEach((id) => {
    const ground = shapeGround(id, size);
    postMessage({ id, ground }, [ground.buffer]);
  });
};
