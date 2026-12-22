// Runs the small subset of GLSL the sand is written in, so tests can read what the shader text computes. Vectors are arrays.
const each = (f) => (...args) => {
  const size = Math.max(0, ...args.map((a) => (Array.isArray(a) ? a.length : 0)));
  return size ? Array.from({ length: size }, (_, i) => f(...args.map((a) => (Array.isArray(a) ? a[i] : a)))) : f(...args);
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const length = (a) => Math.sqrt(dot(a, a));
const vec = (size) => (...args) => {
  const flat = args.flat();
  return flat.length === 1 ? Array(size).fill(flat[0]) : flat.slice(0, size);
};
const BUILTINS = {
  add: each((a, b) => a + b), sub: each((a, b) => a - b), mul: each((a, b) => a * b), div: each((a, b) => a / b),
  sin: each(Math.sin), cos: each(Math.cos), exp: each(Math.exp), sqrt: each(Math.sqrt), abs: each(Math.abs), floor: each(Math.floor),
  fract: each((v) => v - Math.floor(v)), min: each(Math.min), max: each(Math.max), clamp: each(clamp),
  mix: each((a, b, t) => a + (b - a) * t), step: each((edge, v) => (v < edge ? 0 : 1)),
  smoothstep: each((a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }),
  dot, length, normalize: (a) => a.map((v) => v / length(a)), vec2: vec(2), vec3: vec(3),
  swizzle: (v, names) => { const picked = [...names].map((n) => v['xyzrgb'.indexOf(n) % 3]); return picked.length === 1 ? picked[0] : picked; },
};
const BINARY = [['||'], ['&&'], ['==', '!='], ['<=', '>=', '<', '>'], ['+', '-'], ['*', '/']];
const NAMED = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div' };
const TYPES = ['float', 'vec2', 'vec3', 'int', 'bool'];

const tokens = (text) => text.replace(/\/\/.*$/gm, '').match(/\d+\.?\d*(e-?\d+)?|\w+|<=|>=|==|!=|&&|\|\||[-+*/]=|\S/g) ?? [];

// outs maps a function with out parameters to where they sit, so a call hands them back into the caller's variables.
const translate = (source, outs) => {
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
    if (/^\d/.test(token)) return String(Number(token));
    if (token === '.') return String(Number(`0.${next()}`));
    if (peek() !== '(') return token;
    next();
    const passed = args();
    if (outs[token]) called = outs[token].map((i) => passed[i]);
    return `${token}(${passed.join(', ')})`;
  };
  const postfix = () => {
    let value = primary();
    while (peek() === '.') { next(); value = `swizzle(${value}, '${next()}')`; }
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
    while (BINARY[level].includes(peek())) {
      const op = next();
      const other = binary(level + 1);
      value = NAMED[op] ? `${NAMED[op]}(${value}, ${other})` : `(${value} ${op} ${other})`;
    }
    return value;
  };
  const expression = () => binary(0);
  const assigned = (name, value) => {
    const back = called;
    called = null;
    return back ? `[${name}, ${back.join(', ')}] = ${value};` : `${name} = ${value};`;
  };
  const statement = () => {
    if (peek() === '{') { next(); const body = []; while (peek() !== '}') body.push(statement()); next(); return `{\n${body.join('\n')}\n}`; }
    if (peek() === 'if') { next(); expect('('); const test = expression(); expect(')'); return `if (${test}) ${statement()}`; }
    if (peek() === 'return') { next(); const value = expression(); expect(';'); return `return result(${value});`; }
    if (TYPES.includes(peek())) {
      next();
      const made = [];
      do {
        const name = next();
        if (peek() === '=') { next(); const value = expression(); made.push(called ? `let ${name}; ${assigned(name, value)}` : `let ${name} = ${value};`); } else made.push(`let ${name};`);
      } while (next() === ',');
      return made.join(' ');
    }
    const name = next(), op = next();
    const value = expression();
    expect(';');
    return assigned(name, op === '=' ? value : `${NAMED[op[0]]}(${name}, ${value})`);
  };
  const body = [];
  while (at < list.length) body.push(statement());
  return body.join('\n');
};

// Every function of a shader text whose name is asked for, plus the constants, over the given uniforms and stubs.
export const compile = (shader, names, globals) => {
  const outs = {};
  const found = names.map((name) => {
    const match = shader.match(new RegExp(`\\n(?:float|vec2|vec3) ${name}\\(([^)]*)\\) \\{\\n([\\s\\S]*?)\\n\\}`));
    if (!match) throw new Error(`no function ${name} in the shader`);
    const params = match[1].split(',').map((p) => p.trim().split(' '));
    const out = params.flatMap((p, i) => (p[0] === 'out' ? [i] : []));
    if (out.length) outs[name] = out;
    return { name, params: params.map((p) => p.at(-1)), out: out.map((i) => params[i].at(-1)), body: match[2] };
  });
  const constants = [...shader.matchAll(/\nconst vec3 (\w+) = (vec3\([^)]*\));/g)].map(([, name, value]) => `const ${name} = ${value};`);
  const functions = found.map(({ name, params, out, body }) => `const ${name} = (${params.join(', ')}) => {
const result = (value) => ${out.length ? `[value, ${out.join(', ')}]` : 'value'};
${translate(body, outs)}
};`);
  const scope = { ...BUILTINS, ...globals };
  const made = new Function(...Object.keys(scope), `${constants.join('\n')}\n${functions.join('\n')}\nreturn { ${[...names, ...constants.map((c) => c.split(' ')[1])].join(', ')} };`)(...Object.values(scope));
  // A stretch of statements from the middle of a shader, run over the variables it reads; gives back the ones asked for.
  const run = (text, variables, wanted) => {
    const inner = { ...scope, ...made, ...variables };
    return new Function(...Object.keys(inner), `${translate(text, outs)}\nreturn { ${wanted.join(', ')} };`)(...Object.values(inner));
  };
  return { ...made, run };
};
