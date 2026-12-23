import { landmarkShapes } from './landmarks.js';

// The church, its statues and the seafronts take over a second to shape; here they are shaped while the page builds the rest.
onmessage = ({ data: { placed } }) => {
  placed.forEach((one, i) => {
    const parts = landmarkShapes(one);
    postMessage({ i, parts }, Object.values(parts).flat().flatMap(({ points, order }) => [points.buffer, order.buffer]));
  });
};
