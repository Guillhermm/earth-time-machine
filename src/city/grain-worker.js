import { finishTile } from './grain.js';

// Building the tile takes long enough to stall a frame, so it is done off the main thread.
onmessage = () => {
  const tile = finishTile();
  postMessage(tile, [tile.buffer]);
};
