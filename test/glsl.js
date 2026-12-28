// Runs the small subset of GLSL the sand is written in, so tests can read what the shader text computes. Vectors are arrays.
const sized = (args) => {
  const sizes = new Set(args.filter(Array.isArray).map((a) => a.length));
  if (sizes.size > 1) throw new Error(`vectors of ${[...sizes].join(' and ')} components in one operation`);
  return sizes.values().next().value;
};
const each = (f) => (...args) => {
  const size = sized(args);
  return size ? Array.from({ length: size }, (_, i) => f(...args.map((a) => (Array.isArray(a) ? a[i] : a)))) : f(...args);
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dot = (a, b) => { sized([a, b]); return a.reduce((sum, v, i) => sum + v * b[i], 0); };
const scalars = (a, b) => { if (Array.isArray(a) || Array.isArray(b)) throw new Error('vectors are not compared here'); return a === b; };
const length = (a) => Math.sqrt(dot(a, a));
const vec = (size) => (...args) => {
  const flat = args.flat();
  if (flat.length !== 1 && flat.length !== size) throw new Error(`vec${size} made of ${flat.length} values`);
  return flat.length === 1 ? Array(size).fill(flat[0]) : flat;
};
const BUILTINS = {
  add: each((a, b) => a + b), sub: each((a, b) => a - b), mul: each((a, b) => a * b), div: each((a, b) => a / b),
  sin: each(Math.sin), cos: each(Math.cos), exp: each(Math.exp), sqrt: each(Math.sqrt), abs: each(Math.abs), floor: each(Math.floor),
  fract: each((v) => v - Math.floor(v)), min: each(Math.min), max: each(Math.max), clamp: each(clamp),
  mix: each((a, b, t) => a + (b - a) * t), step: each((edge, v) => (v < edge ? 0 : 1)),
  smoothstep: each((a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }),
  float: (v) => Number(v), int: Math.trunc, ivec2: (...args) => vec(2)(...args).map(Math.trunc),
  eq: scalars, ne: (a, b) => !scalars(a, b), dot, length, normalize: (a) => a.map((v) => v / length(a)), vec2: vec(2), vec3: vec(3), vec4: vec(4),
  swizzle: (v, names) => {
    const picked = [...names].map((n) => {
      const at = 'xyzw'.indexOf(n) < 0 ? 'rgba'.indexOf(n) : 'xyzw'.indexOf(n);
      if (at < 0 || !(at < v.length)) throw new Error(`no component ${n} in ${v.length ?? 'a scalar'}`);
      return v[at];
    });
    return picked.length === 1 ? picked[0] : picked;
  },
};
const BINARY = [['||'], ['&&'], ['==', '!='], ['<=', '>=', '<', '>'], ['+', '-'], ['*', '/']];
const NAMED = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div' };
const CALLED = { ...NAMED, '==': 'eq', '!=': 'ne' };
const TYPES = ['float', 'vec2', 'vec3', 'vec4', 'ivec2', 'int', 'bool'];

const tokens = (text) => text.replace(/\/\/.*$/gm, '').match(/\d+\.?\d*(e-?\d+)?|\w+|<=|>=|==|!=|&&|\|\||[-+*/]=|\S/g) ?? [];

// outs maps a function with out parameters to where they sit, so a call hands them back into the caller's variables.
const translate = (source, outs, ints = new Set()) => {
  // Whether what was just read is an int, so that a division GLSL would truncate is refused.
  let whole = false;
  const list = tokens(source);
  let at = 0;
  const peek = () => list[at];
  const next = () => list[at++];
  const expect = (token) => { const got = next(); if (got !== token) throw new Error(`expected ${token}, got ${got} near ${list.slice(at - 6, at + 6).join(' ')}`); };
  const args = () => {
    const found = [];
    while (peek() !== ')') { found.push(expression()); if (peek() === ',') next(); }
    next();
    return found;
  };
  let called = null;
  const primary = () => {
    const token = next();
    if (token === '(') { const inner = expression(); expect(')'); return `(${inner})`; }
    if (/^\d/.test(token)) { whole = /^\d+$/.test(token); return String(Number(token)); }
    if (token === '.') { whole = false; return String(Number(`0.${next()}`)); }
    if (peek() !== '(') { whole = ints.has(token); return token; }
    next();
    const passed = args();
    whole = token === 'int';
    if (outs[token]) called = outs[token].map((i) => passed[i]);
    return `${token}(${passed.join(', ')})`;
  };
  const postfix = () => {
    let value = primary();
    while (peek() === '.' || peek() === '[') {
      if (next() === '.') value = `swizzle(${value}, '${next()}')`;
      else { const at = expression(); expect(']'); value = `${value}[${at}]`; }
      whole = false;
    }
    return value;
  };
  const unary = () => {
    if (peek() === '-') { next(); return `mul(-1, ${unary()})`; }
    if (peek() === '!') { next(); return `!${unary()}`; }
    return postfix();
  };
  const binary = (level) => {
    if (level === BINARY.length) return unary();
    let value = binary(level + 1);
    let left = whole;
    while (BINARY[level].includes(peek())) {
      const op = next();
      const other = binary(level + 1);
      if (op === '/' && left && whole) throw new Error(`int division: ${value} / ${other}`);
      left = whole = Boolean(NAMED[op]) && left && whole;
      value = CALLED[op] ? `${CALLED[op]}(${value}, ${other})` : `(${value} ${op} ${other})`;
    }
    return value;
  };
  const expression = () => {
    const test = binary(0);
    if (peek() !== '?') return test;
    next();
    const then = expression();
    expect(':');
    return `(${test} ? ${then} : ${expression()})`;
  };
  const assigned = (name, value) => {
    const back = called;
    called = null;
    return back ? `[${name}, ${back.join(', ')}] = ${value};` : `${name} = ${value};`;
  };
  const statement = () => {
    if (peek() === '{') { next(); const body = []; while (peek() !== '}') body.push(statement()); next(); return `{\n${body.join('\n')}\n}`; }
    if (peek() === 'if') {
      next(); expect('(');
      const test = expression(); expect(')');
      const then = statement();
      if (peek() !== 'else') return `if (${test}) ${then}`;
      next();
      return `if (${test}) ${then} else ${statement()}`;
    }
    if (peek() === 'for') {
      next(); expect('('); expect('int');
      const name = next();
      ints.add(name);
      expect('=');
      const from = expression(); expect(';');
      const test = expression(); expect(';'); expect(name); expect('+'); expect('+'); expect(')');
      return `for (let ${name} = ${from}; ${test}; ${name}++) ${statement()}`;
    }
    if (peek() === 'return') { next(); const value = expression(); expect(';'); return `return result(${value});`; }
    if (TYPES.includes(peek())) {
      const type = next();
      const made = [];
      do {
        const name = next();
        if (type === 'int') ints.add(name);
        if (peek() === '=') { next(); const value = expression(); made.push(called ? `let ${name}; ${assigned(name, value)}` : `let ${name} = ${value};`); } else made.push(`let ${name};`);
      } while (next() === ',');
      return made.join(' ');
    }
    // A call made for what it does to its arguments, or for nothing but being seen.
    if (list[at + 1] === '(') { const made = expression(); expect(';'); return `${made};`; }
    const made = [];
    do {
      const name = next(), op = next();
      const value = expression();
      if (op === '/=' && ints.has(name) && whole) throw new Error(`int division into ${name}`);
      made.push(assigned(name, op === '=' ? value : `${NAMED[op[0]]}(${name}, ${value})`));
    } while (next() === ',');
    // Braced, since the statements a comma joins have to stay together under an if.
    return made.length > 1 ? `{ ${made.join(' ')} }` : made[0];
  };
  const body = [];
  while (at < list.length) body.push(statement());
  return body.join('\n');
};

// Every function of a shader text whose name is asked for, plus the constants, over the given uniforms and stubs.
export const compile = (shader, names, globals) => {
  const outs = {};
  const found = names.map((name) => {
    const match = shader.match(new RegExp(`\\n(?:float|vec2|vec3|int) ${name}\\(([^)]*)\\) \\{\\n([\\s\\S]*?)\\n\\}`));
    if (!match) throw new Error(`no function ${name} in the shader`);
    const params = match[1].split(',').map((p) => p.trim().split(' '));
    const out = params.flatMap((p, i) => (p[0] === 'out' ? [i] : []));
    if (out.length) outs[name] = out;
    return { name, ints: params.filter((p) => p.at(-2) === 'int').map((p) => p.at(-1)), params: params.map((p) => p.at(-1)), out: out.map((i) => params[i].at(-1)), body: match[2] };
  });
  // One constant may be another, or be worked out from it.
  const constants = [...shader.matchAll(/\nconst (float|vec2|vec3|int) (\w+) = ([^;]+);/g)].map(([, type, name, value]) => ({ name, js: translate(`${type} ${name} = ${value};`, {}).replace('let', 'const') }));
  const functions = found.map(({ name, ints, params, out, body }) => `const ${name} = (${params.join(', ')}) => {
const result = (value) => ${out.length ? `[value, ${out.join(', ')}]` : 'value'};
${translate(body, outs, new Set(ints))}
};`);
  const scope = { ...BUILTINS, ...globals };
  const made = new Function(...Object.keys(scope), `${constants.map((c) => c.js).join('\n')}\n${functions.join('\n')}\nreturn { ${[...names, ...constants.map((c) => c.name)].join(', ')} };`)(...Object.values(scope));
  // A stretch of statements from the middle of a shader, run over the variables it reads; gives back the ones asked for.
  const run = (text, variables, wanted) => {
    const inner = { ...scope, ...made, ...variables };
    return new Function(...Object.keys(inner), `${translate(text, outs)}\nreturn { ${wanted.join(', ')} };`)(...Object.values(inner));
  };
  return { ...made, run };
};

// What the compiler is left with when PLAIN is defined, as scene.js defines it in the light modes, or is not.
export const expand = (source, plain, names = []) => {
  const on = [];
  return source.split('\n').filter((line) => {
    const [, mark, name] = /^#(ifdef|ifndef|else|endif)\b *(\w*)/.exec(line) ?? [];
    // Any other name, as STONE or FLOOR, is defined only for programs of their own, which are read by naming it.
    const defined = (name === 'PLAIN' && plain) || names.includes(name);
    if (mark === 'ifdef') on.push(defined);
    else if (mark === 'ifndef') on.push(!defined);
    else if (mark === 'else') on.push(!on.pop());
    else if (mark === 'endif') on.pop();
    return !mark && on.every(Boolean);
  }).join('\n');
};
