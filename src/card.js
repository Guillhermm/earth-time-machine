const make = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const evidence = (level, t) => {
  const node = make('p', 'evidence');
  node.append(make('span', `dot ${level}`), make('span', '', t.evidence[level]));
  return node;
};

// Builds the card for one state. `live` holds the nodes that change every frame.
export const renderCard = (root, content, t) => {
  // Small screens keep the facts one tap away, so the scene and the buttons stay visible.
  const compact = matchMedia('(max-height: 42rem), (max-width: 45rem)').matches;
  let facts = null;
  const focusWasHere = root.contains(document.activeElement);
  const focusWasNowhere = document.activeElement === document.body;
  const age = make('p', 'age');
  const live = { figure: make('strong'), unit: make('span'), speed: null, title: null, drain: null };
  age.append(live.figure, live.unit);
  const nodes = [age];

  if (content.speed) nodes.push((live.speed = make('p', 'speed')));
  if (content.title !== undefined) {
    live.title = make('h2', '', content.title);
    live.title.tabIndex = -1;
    nodes.push(live.title);
  }
  if (content.text) nodes.push(make('p', 'text', content.text));
  if (content.level) nodes.push(evidence(content.level, t));
  if (content.facts) {
    const list = make('dl');
    content.facts.forEach(([name, value, level]) => {
      const row = make('div');
      const term = make('dt');
      const dot = make('span', `dot ${level}`);
      dot.setAttribute('role', 'img');
      dot.setAttribute('aria-label', t.evidence[level]);
      dot.title = t.evidence[level];
      term.append(dot, make('span', '', name));
      row.append(term, make('dd', '', value));
      list.append(row);
    });
    if (compact && content.how) facts = list;
    else nodes.push(list);
  }
  if (content.survival) nodes.push(make('p', 'survival', content.survival));
  if (content.actions?.length) {
    const actions = make('div', 'actions');
    content.actions.forEach(({ label, run, primary, drains, pressed }) => {
      const button = make('button', primary ? 'primary' : '', label);
      button.type = 'button';
      if (pressed !== undefined) button.setAttribute('aria-pressed', pressed);
      if (drains) button.append((live.drain = make('span', 'drain')));
      button.addEventListener('click', run);
      actions.append(button);
    });
    nodes.push(actions);
  }
  if (content.how) {
    const details = make('details');
    const key = make('p', 'key');
    Object.keys(t.evidence).forEach((level) => key.append(evidence(level, t)));
    details.append(make('summary', '', t.how), ...(facts ? [facts] : []), make('p', '', content.how), key);
    nodes.push(details);
  }
  if (content.credits) nodes.push(make('p', 'credits', content.credits));

  root.replaceChildren(...nodes);
  root.scrollTop = 0;
  age.tabIndex = -1;
  if (content.actions && (focusWasHere || focusWasNowhere)) (live.title ?? age).focus({ preventScroll: true });
  else if (focusWasHere) document.querySelector('#knob').focus({ preventScroll: true });
  return live;
};
