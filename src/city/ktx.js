// Reads a KTX 1 file of a compressed format, as tools/build_etc.py writes them: the format, the size and every mipmap level.
const IDENTIFIER = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x31, 0x31, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a];

export const readKtx = (buffer) => {
  const bytes = new Uint8Array(buffer);
  if (!IDENTIFIER.every((b, i) => bytes[i] === b)) throw new Error('not a KTX 1 file');
  const view = new DataView(buffer);
  const little = view.getUint32(12, true) === 0x04030201;
  const word = (at) => view.getUint32(at, little);
  const [format, width, height, count, extra] = [word(28), word(36), word(40), word(56), word(60)];
  const levels = [];
  let at = 64 + extra;
  for (let i = 0; i < Math.max(1, count); i++) {
    const size = word(at);
    if (at + 4 + size > buffer.byteLength) throw new Error('KTX file cut short');
    levels.push(new Uint8Array(buffer, at + 4, size));
    at += 4 + size + (-size & 3);
  }
  return { format, width, height, levels };
};
