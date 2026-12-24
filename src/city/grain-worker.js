import { finishTile, materialTiles } from './grain.js';

// Building the tiles takes long enough to stall a frame, so it is done off the main thread. Asked with a size it draws the
// materials at that size, and otherwise the finish of the walls.
onmessage = ({ data }) => {
  const tiles = data ? materialTiles(data) : finishTile();
  postMessage(tiles, [tiles.buffer]);
};
