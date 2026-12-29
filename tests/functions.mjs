// The named functions of a script and the rules of a style sheet, and whose a place in them is: read by tests/touches.mjs and tests/pick.mjs.
import { createRequire } from 'node:module';
import { join } from 'node:path';

const named = (node, key) => {
  if (node.type === 'VariableDeclarator' && key === 'init') return node.id.name;
  if ((node.type === 'Property' || node.type === 'MethodDefinition') && key === 'value' && !node.computed) return node.key.name || String(node.key.value);
  if (node.type === 'AssignmentExpression' && key === 'right') return node.left.type === 'MemberExpression' && !node.left.computed ? node.left.property.name : node.left.name;
  return '';
};

/** [{name, start, end}], outer before inner. A function with no name of its own goes by the name it is given, as the browser names it. */
export function functionsOf(source, kit) {
  const acorn = createRequire(join(kit, 'x.js'))('acorn'), found = [];
  const look = (node, name) => {
    if (Array.isArray(node)) return node.forEach((one) => look(one, ''));
    if (!node || typeof node.type !== 'string') return undefined;
    if (/Function/.test(node.type)) found.push({ name: (node.id && node.id.name) || name || '', start: node.start, end: node.end });
    for (const [key, value] of Object.entries(node)) if (value && typeof value === 'object') look(value, named(node, key));
    return undefined;
  };
  look(acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'script' }), '');
  return found.sort((a, b) => a.start - b.start || b.end - a.end);
}

/** The same for a style sheet: a rule goes by its selector, and @media and the like have no name of their own. */
export function rulesOf(source) {
  const found = [], open = [], plain = source.replace(/\/\*[^]*?\*\/|"[^"\n]*"|'[^'\n]*'/g, (all) => ' '.repeat(all.length));
  let from = 0;
  for (const { 0: mark, index } of plain.matchAll(/[{};]/g)) {
    if (mark === '{') {
      const start = from + plain.slice(from, index).search(/\S|$/), selector = source.slice(start, index).replace(/\/\*[^]*?\*\//g, '').replace(/\s+/g, ' ').trim();
      const rule = { name: selector.startsWith('@') ? '' : selector, start, end: source.length };
      found.push(rule);
      open.push(rule);
    } else if (mark === '}' && open.length) open.pop().end = index + 1;
    from = index + 1;
  }
  return found;
}

/** Either, by the file's name. */
export const partsOfFile = (file, source, kit) => (file.endsWith('.css') ? rulesOf(source) : functionsOf(source, kit));

/** The innermost function or rule with a name that holds a place; '' outside them all. */
export function ownerAt(functions, at) {
  let owner = '';
  for (const f of functions) {
    if (f.start > at) break;
    if (f.name && f.end > at) owner = f.name;
  }
  return owner;
}

// a name as it stands in code: not the end of a longer one, nor a part of something ("bed.name"), but "...name" is the thing itself
const word = (name) => new RegExp(`(?<![\\w$]|(?<!\\.\\.)\\.)${name.replaceAll('$', '\\$')}(?![\\w$])`);

/** The functions that read what a line of a script says outside them all, such as a list or a figure at its head, by the name it is
 *  given there. null when that can't be said, because the file's own ground hands it on or nothing is seen to read it; undefined
 *  when the line gives no such thing a name. */
export function readersOf(source, from, to, kit) {
  const acorn = createRequire(join(kit, 'x.js'))('acorn'), figures = [];
  const ids = (node) => (node.type === 'Identifier' ? [node.name] : (node.properties || node.elements || []).filter(Boolean).flatMap((one) => ids(one.value || one.argument || one)));
  const look = (node, name) => {
    if (Array.isArray(node)) return node.forEach((one) => look(one, ''));
    if (!node || typeof node.type !== 'string' || (/Function/.test(node.type) && ((node.id && node.id.name) || name))) return undefined;
    if (node.type === 'VariableDeclarator' && !(node.init && /Function/.test(node.init.type))) figures.push({ names: ids(node.id), start: node.start, end: node.end });
    else for (const [key, value] of Object.entries(node)) if (value && typeof value === 'object') look(value, named(node, key));
    return undefined;
  };
  look(acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'script', onComment: (block, text, start, end) => { source = source.slice(0, start) + ' '.repeat(end - start) + source.slice(end); } }), '');
  const functions = functionsOf(source, kit).filter((f) => f.name);
  let ground = source;
  for (const { start, end } of [...functions, ...figures]) ground = ground.slice(0, start) + ' '.repeat(end - start) + ground.slice(end);
  const readers = new Set(), seen = new Set(), left = figures.filter((f) => f.start < to && f.end > from);
  if (!left.length) return undefined;
  for (const figure of left) {
    if (seen.has(figure)) continue;
    seen.add(figure);
    for (const name of figure.names) {
      const is = word(name);
      if (is.test(ground)) return null;
      for (const f of functions) if (is.test(source.slice(f.start, f.end))) readers.add(f.name);
      for (const other of figures) if (other !== figure && is.test(source.slice(other.start, other.end))) left.push(other);
    }
  }
  return readers.size ? [...readers] : null;
}
