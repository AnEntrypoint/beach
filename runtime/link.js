const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, '');

function split(source) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '{' || c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === '}') {
      if (--depth === 0 && /(^|\s|\))(fn|struct)\s/.test(source.slice(start, i))) {
        out.push(source.slice(start, i + 1));
        start = i + 1;
      }
    } else if (c === ';' && depth === 0) {
      out.push(source.slice(start, i + 1));
      start = i + 1;
    }
  }
  return out.map(s => s.trim()).filter(s => s && s !== ';');
}

const identifiers = text => new Set(text.match(/(?<![.\w])[A-Za-z_]\w*/g));

export function library(sources) {
  const decls = new Map();
  for (const source of sources) {
    for (const text of split(strip(source).replace(/\b(\w+)_previous\b/g, '$1'))) {
      const head = text.match(/^(?:@\w+(?:\([^)]*\))?\s*)*(fn|struct|const|override|var)(?:\s*<([^>]*)>)?\s+(\w+)/);
      if (!head) throw new Error('unreadable WGSL declaration: ' + text.slice(0, 80));
      const [, kind, space, name] = head;
      const known = decls.get(name);
      if (known && known.text !== text) throw new Error('two different declarations of ' + name);
      const storage = kind === 'var' && space?.startsWith('storage');
      decls.set(name, {
        name, kind, text,
        storage: storage ? { access: space.includes('read_write') ? 'read_write' : 'read', type: text.slice(text.indexOf(':') + 1, -1).trim() } : null,
        compute: /@compute/.test(text) ? Number(text.match(/@workgroup_size\((\d+)/)[1]) : 0,
        uses: identifiers(text),
      });
    }
  }
  return decls;
}

export function closure(decls, roots, externals) {
  const body = new Map(), outside = new Set();
  const queue = [...roots];
  while (queue.length) {
    const name = queue.pop();
    if (externals.has(name) && !decls.has(name)) { outside.add(name); continue; }
    const decl = decls.get(name);
    if (!decl || body.has(name)) continue;
    body.set(name, decl);
    for (const used of decl.uses) if (used !== name) queue.push(used);
  }
  return { body: [...body.values()], outside: [...outside] };
}
