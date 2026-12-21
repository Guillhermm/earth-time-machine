// The cover shown while a page opens: a line of text and, if opening takes a while, a bar that fills with the bytes received.
// Compressed files come without a length, so the expected sizes come from data/sizes.json; without it the bar counts files.
export const SHOW_AFTER = 400;
export const KEEP_FOR = 600;
export const DOWNLOAD_SHARE = 0.85;

// Resolves once the browser has painted, so a change of text shows before a long stretch of work.
export const painted = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

export const createLoading = ({ node, words, sizes = {}, now = () => performance.now(), later = setTimeout }) => {
  const doc = node.ownerDocument;
  const began = now();
  const files = new Map();
  let expected = sizes;
  let shownAt = null;
  let shown = 0;
  let announced = -1;
  let phase = 'opening';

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
  const fill = doc.createElement('span');
  bar.append(fill);
  text.textContent = words.loading;
  line.append(text);
  node.replaceChildren(line);

  // Each file counts by its expected size; one whose size is not known counts as one file, done or not.
  const fraction = () => {
    let got = 0;
    let all = 0;
    files.forEach(({ read, done }, path) => {
      const size = expected[path];
      if (size) { got += Math.min(read, size); all += size; } else { got += done ? 1 : 0; all += 1; }
    });
    return all ? got / all : 0;
  };

  const show = () => {
    if (shownAt === null) {
      if (now() - began < SHOW_AFTER || phase === 'done') return;
      shownAt = now();
      line.append(percent);
      node.append(bar);
    }
    if (phase === 'building') {
      bar.classList.add('busy');
      bar.removeAttribute('aria-valuenow');
      fill.style.width = '';
      percent.textContent = '';
      return;
    }
    shown = Math.max(shown, fraction() * DOWNLOAD_SHARE);
    fill.style.width = `${shown * 100}%`;
    const tens = Math.floor((shown * 100) / 10) * 10;
    if (tens !== announced) { announced = tens; bar.setAttribute('aria-valuenow', String(tens)); }
    percent.textContent = ` ${Math.round(shown * 100)}%`;
  };
  later(show, SHOW_AFTER);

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
    building: () => {
      phase = 'building';
      text.textContent = words.building;
      show();
    },
    // Clears the cover, but not before the bar has been seen for a moment, so it never blinks.
    done: () => {
      phase = 'done';
      const wait = shownAt === null ? 0 : Math.max(0, KEEP_FOR - (now() - shownAt));
      const clear = () => node.replaceChildren();
      if (wait) later(clear, wait); else clear();
    },
    fail: (message) => {
      phase = 'done';
      const retry = doc.createElement('button');
      retry.type = 'button';
      retry.className = 'retry';
      retry.textContent = words.retry;
      retry.addEventListener('click', () => doc.defaultView.location.reload());
      text.textContent = message;
      line.replaceChildren(text);
      node.replaceChildren(line, retry);
    },
  };
};
