// The cover shown while a page opens: a line of text and one bar, both there from the start so nothing moves, that fills first
// with the bytes received and then with the steps of building the scene. Compressed files come without a length, so the expected sizes come from
// data/sizes.json; without it the download counts files.
export const createLoading = ({ node, words, sizes = {}, share = 0.5 }) => {
  const doc = node.ownerDocument;
  const files = new Map();
  let expected = sizes;
  let built = 0;
  let shown = 0;
  let announced = -1;

  const line = doc.createElement('span');
  const text = doc.createElement('span');
  const percent = doc.createElement('span');
  percent.className = 'percent';
  percent.setAttribute('aria-hidden', 'true');
  const bar = doc.createElement('span');
  bar.className = 'progress';
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '100');
  bar.setAttribute('aria-label', words.loading);
  const fill = doc.createElement('span');
  bar.append(fill);
  text.textContent = words.loading;
  line.append(text, percent);
  node.replaceChildren(line, bar);

  // Each file counts by its expected size; one whose size is not known counts as one file, done or not.
  const downloaded = () => {
    let got = 0;
    let all = 0;
    files.forEach(({ read, done }, path) => {
      const size = expected[path];
      if (size) { got += Math.min(read, size); all += size; } else { got += done ? 1 : 0; all += 1; }
    });
    return all ? got / all : 0;
  };

  const show = () => {
    shown = Math.max(shown, built > 0 ? share + (1 - share) * built : share * downloaded());
    fill.style.width = `${shown * 100}%`;
    const tens = Math.floor(shown * 10) * 10;
    if (tens !== announced) { announced = tens; bar.setAttribute('aria-valuenow', String(tens)); }
    percent.textContent = ` ${Math.round(shown * 100)}%`;
  };
  show();

  return {
    // The bytes of one file, counted as they arrive.
    read: async (path, url = path) => {
      const entry = { read: 0, done: false };
      files.set(path, entry);
      const reply = await fetch(url);
      if (!reply.ok) throw new Error(`${path}: ${reply.status}`);
      const parts = [];
      const reader = reply.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        entry.read += value.byteLength;
        show();
      }
      entry.done = true;
      show();
      const out = new Uint8Array(entry.read);
      let at = 0;
      parts.forEach((p) => { out.set(p, at); at += p.byteLength; });
      return out;
    },
    expect: (more) => { expected = { ...expected, ...more }; show(); },
    // How much of the scene is built, from 0 to 1.
    building: (part) => { built = Math.max(built, part); show(); },
    done: () => {
      built = 1;
      show();
      node.replaceChildren();
    },
    // The cause goes under the message in small print, so a failure on a device we cannot reach can be reported as it is.
    fail: (message, cause = '') => {
      const retry = doc.createElement('button');
      retry.type = 'button';
      retry.className = 'retry';
      retry.textContent = words.retry;
      retry.addEventListener('click', () => doc.defaultView.location.reload());
      text.textContent = message;
      line.replaceChildren(text);
      const why = doc.createElement('small');
      why.className = 'cause';
      why.textContent = cause.replace(/\s+/g, ' ').trim().slice(0, 240);
      node.replaceChildren(line, ...(why.textContent ? [why] : []), retry);
    },
  };
};
