import { landmarkShapes } from './landmarks.js';

// The church, its statues and the seafronts take over a second to shape; here they are shaped while the page builds the rest.
// at says where each stands in the page's list, when only a share of it is sent.
onmessage = ({ data: { placed, at } }) => {
  placed.forEach((one, i) => {
    const parts = landmarkShapes(one);
    postMessage({ i: at?.[i] ?? i, parts }, Object.values(parts).flat().flatMap(({ points, order }) => [points.buffer, order.buffer]));
  });
};
