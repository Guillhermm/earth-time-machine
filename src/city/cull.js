// Keeps the graphics card from working on what is not seen or was already done.

// Tells whether a ball touches what a camera matrix shows. The far side is left open.
export const lens = (m) => {
  const row = (r) => [m[r], m[4 + r], m[8 + r], m[12 + r]];
  const w = row(3);
  const planes = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1]].map(([r, sign]) => {
    const side = row(r);
    const plane = w.map((v, i) => v + sign * side[i]);
    const size = Math.hypot(plane[0], plane[1], plane[2]);
    return plane.map((v) => v / size);
  });
  return (x, y, z, radius) => planes.every(([a, b, c, d]) => a * x + b * y + c * z + d > -radius);
};

// The squares of ground to draw, as [column, row, size in cells]: finer near the eye, none outside the view. Cells are cellX by
// cellZ meters, which differ; peak is the highest ground, so a square is kept while any of its height may be seen.
export const groundTiles = ({ cols, rows, cellX, cellZ, least, eye, clearance, peak, sees }) => {
  const out = [];
  const paint = (x, y, size) => {
    const [wide, deep] = [size * cellX, size * cellZ];
    const dx = Math.max(x * cellX - eye[0], 0, eye[0] - x * cellX - wide);
    const dz = Math.max(y * cellZ - eye[2], 0, eye[2] - y * cellZ - deep);
    if (!sees(x * cellX + wide / 2, peak / 2, y * cellZ + deep / 2, Math.hypot(wide / 2, deep / 2, peak / 2 + 150))) return;
    const near = Math.hypot(dx, dz, clearance * 0.6);
    if (size > least && near < wide * 1.5) [0, size / 2].forEach((b) => [0, size / 2].forEach((a) => paint(x + a, y + b, size / 2)));
    else if (x < cols && y < rows) out.push([x, y, size]);
  };
  for (let y = 0; y < rows; y += 512) for (let x = 0; x < cols; x += 512) paint(x, y, 512);
  return out;
};

// Sorts instances of 8 numbers, whose first two are the place, into square blocks that can be drawn one by one.
export const blocksOf = (table, { width, depth }, size = 800) => {
  const count = table.length / 8;
  const wide = Math.ceil(width / size);
  const at = (i) => Math.floor((table[i * 8 + 1] / 65535) * depth / size) * wide + Math.floor((table[i * 8] / 65535) * width / size);
  const order = Uint32Array.from({ length: count }, (_, i) => i);
  const block = Uint32Array.from(order, at);
  order.sort((a, b) => block[a] - block[b]);
  const sorted = new Uint16Array(table.length);
  const blocks = [];
  order.forEach((from, to) => {
    sorted.set(table.subarray(from * 8, from * 8 + 8), to * 8);
    const id = block[from];
    if (blocks.at(-1)?.id !== id) blocks.push({ id, first: to, count: 0, x: (id % wide + 0.5) * size, z: (Math.floor(id / wide) + 0.5) * size });
    blocks.at(-1).count++;
  });
  return { sorted, blocks, radius: size * 0.75 };
};

// The distinct corners from one corner on, up to as many as 16 bits can tell apart, and the order that draws them again.
// Corners are the same when they agree to a ten-thousandth. It stops after a whole triangle, and end says where. The table
// of numbers, and not of texts, is what keeps a city of millions of corners from taking seconds.
const LIMIT = 65536;
const gather = (points, each, from) => {
  const total = points.length / each;
  const slots = new Int32Array(2 * LIMIT);
  const keys = new Int32Array(Math.min(total - from, LIMIT) * each);
  const kept = new Float32Array(keys.length);
  const order = new Uint16Array(total - from);
  const key = new Int32Array(each);
  let [known, end, fit] = [0, from, 0];
  for (let i = from; i < total; i++) {
    let hash = -2128831035;
    for (let k = 0; k < each; k++) {
      key[k] = Math.round(points[i * each + k] * 1e4);
      hash = Math.imul(hash ^ key[k], 16777619);
    }
    let slot = (hash ^ (hash >>> 15)) & (2 * LIMIT - 1);
    let found = -1;
    while (slots[slot] && found < 0) {
      const at = slots[slot] - 1;
      let k = 0;
      while (k < each && keys[at * each + k] === key[k]) k++;
      if (k === each) found = at;
      else slot = (slot + 1) & (2 * LIMIT - 1);
    }
    if (found < 0) {
      if (known === LIMIT) break;
      found = known++;
      slots[slot] = found + 1;
      for (let k = 0; k < each; k++) {
        keys[found * each + k] = key[k];
        kept[found * each + k] = points[i * each + k];
      }
    }
    order[i - from] = found;
    if ((i - from) % 3 === 2 || i === total - 1) [end, fit] = [i + 1, known];
  }
  return { points: kept.slice(0, fit * each), order: order.slice(0, end - from), end };
};

// Corners that repeat are kept once, so each is placed a single time per tree or building.
export const shareCorners = (points, each) => {
  const { end, ...mesh } = gather(points, each, 0);
  // The corners are told apart by 16 bits, which would wrap around in silence.
  if (end < points.length / each) throw new Error('A mesh of more than 65536 distinct corners: split it');
  return mesh;
};

// The same mesh with the triangles that have a corner isCard picks after all the others, and before those the ones with a
// corner isRare picks, which need the larger program. cards and rare are how many indices each lot is.
export const cardsLast = ({ points, order }, each, isCard, isRare = () => false) => {
  const sorted = new Uint16Array(order.length);
  const any = (test, t) => test(points, order[t] * each) || test(points, order[t + 1] * each) || test(points, order[t + 2] * each);
  // 0 for the plain, 1 for the rare that are not cards, 2 for cards.
  const kind = Uint8Array.from({ length: order.length / 3 }, (_, i) => (any(isCard, i * 3) ? 2 : any(isRare, i * 3) ? 1 : 0));
  const count = [0, 0, 0];
  kind.forEach((k) => { count[k] += 3; });
  const next = [0, count[0], count[0] + count[1]];
  kind.forEach((k, i) => {
    sorted.set(order.subarray(i * 3, i * 3 + 3), next[k]);
    next[k] += 3;
  });
  return { points, order: sorted, cards: count[2], rare: count[1] };
};

// Puts meshes on the card, their corners shared: parts are the sizes of the attributes of a corner.
export const weaver = (gl) => {
  const buffered = ({ points: corners, order }) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
    return order.length;
  };
  // The mesh is either loose corners or already shared by the worker.
  const woven = (points, parts) => wovenFrom(points.order ? points : shareCorners(points, parts.reduce((a, b) => a + b)), parts);
  const wovenFrom = (shared, parts) => {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    const each = parts.reduce((a, b) => a + b);
    const count = buffered(shared);
    parts.forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, each * 4, parts.slice(0, i).reduce((a, b) => a + b, 0) * 4);
    });
    return { array, count };
  };
  return { buffered, wovenFrom, woven };
};

// Meshes of no more corners than one can tell apart, cut between triangles, so that no builder has to count them.
export const shareChunks = (points, each) => {
  const chunks = [];
  let from = 0;
  do {
    const { end, ...mesh } = gather(points, each, from);
    chunks.push(mesh);
    from = end;
  } while (from < points.length / each);
  return chunks;
};
