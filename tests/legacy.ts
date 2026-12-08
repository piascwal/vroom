// Charge des déclarations du mono-fichier d'origine (public/legacy/moteur-sim.html) pour
// comparer les modules découpés à leur version de référence. On lit le script, on retrouve
// les déclarations de premier niveau par leur nom, et on les rejoue dans une fonction isolée.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as acorn from 'acorn';

const html = readFileSync(resolve(import.meta.dirname, '../public/legacy/moteur-sim.html'), 'utf8');
const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
const ast = acorn.parse(script, { ecmaVersion: 'latest' }) as any;
const body: any[] = ast.body[0].expression.callee.body.body;

function declaredNames(st: any): string[] {
  if (st.type === 'FunctionDeclaration') return [st.id.name];
  if (st.type === 'VariableDeclaration') return st.declarations.map((d: any) => d.id.name);
  return [];
}

/**
 * Rejoue les déclarations nommées (dans l'ordre du fichier) et, si `statements` contient un
 * extrait de code, les instructions de premier niveau qui commencent par cet extrait.
 * `vars` déclare des variables d'appoint que le test peut lire et modifier.
 */
export function loadLegacy(names: string[], vars: Record<string, unknown> = {}, statements: string[] = []) {
  const parts: string[] = [];
  const found = new Set<string>();
  for (const st of body) {
    const text = script.slice(st.start, st.end);
    const decl = declaredNames(st);
    if (decl.some((n) => names.includes(n)) || statements.some((s) => text.startsWith(s))) {
      parts.push(text);
      decl.forEach((n) => found.add(n));
    }
  }
  const missing = names.filter((n) => !found.has(n));
  if (missing.length) throw new Error('absent du mono-fichier : ' + missing.join(', '));
  const all = [...found, ...Object.keys(vars)];
  const src = `
    ${Object.keys(vars).map((k) => `let ${k} = __vars[${JSON.stringify(k)}];`).join('\n')}
    ${parts.join('\n')}
    return {
      get: (n) => { switch (n) { ${all.map((n) => `case ${JSON.stringify(n)}: return ${n};`).join(' ')} } },
      set: (n, v) => { switch (n) { ${Object.keys(vars).map((n) => `case ${JSON.stringify(n)}: ${n} = v; break;`).join(' ')} } },
    };`;
  return new Function('__vars', src)(vars) as { get: (n: string) => any; set: (n: string, v: unknown) => void };
}
