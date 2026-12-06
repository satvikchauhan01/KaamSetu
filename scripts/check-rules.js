// Automated checks for the rules marked [auto] in RULEBOOK.md.
// Run with `npm run check:rules`. Exits with code 1 if any rule is broken.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IGNORED_DIRS = new Set(['node_modules', '.mongo-data', 'dist', 'coverage', 'uploads', 'uploads-test', '.git']);
const results = [];

const abs = (p) => path.join(root, p);
const rel = (p) => path.relative(root, p).split(path.sep).join('/');
const exists = (p) => fs.existsSync(abs(p));
const read = (p) => fs.readFileSync(abs(p), 'utf8');
const readJson = (p) => JSON.parse(read(p));

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function check(id, description, fn) {
  let problems;
  try {
    problems = fn() || [];
  } catch (err) {
    problems = [`checker crashed: ${err.message}`];
  }
  results.push({ id, description, problems });
}

const codeFiles = (dir) => walk(abs(dir)).filter((f) => /\.(js|jsx|mjs)$/.test(f));
const workspaces = ['server', 'client'].filter((w) => exists(`${w}/package.json`));

function allowedDeps() {
  const md = read('RULEBOOK.md');
  const block = md.match(/```allowed-deps\r?\n([\s\S]*?)```/);
  if (!block) throw new Error('allowed-deps block missing from RULEBOOK.md');
  const lists = {};
  let current = null;
  for (const raw of block[1].split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    const header = line.match(/^\[(.+)\]$/);
    if (header) lists[(current = header[1])] = new Set();
    else if (current) lists[current].add(line);
  }
  return lists;
}

check('R1.1', 'JavaScript only, no TypeScript files', () =>
  ['server', 'client', 'scripts'].flatMap((d) => walk(abs(d)))
    .filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => `TypeScript file: ${rel(f)}`));

check('R1.3', 'every package.json uses "type": "module"', () =>
  ['.', ...workspaces].filter((w) => readJson(`${w}/package.json`).type !== 'module')
    .map((w) => `${w}/package.json is not an ES module package`));

check('R1.4', 'only dependencies from the rule book allow-list', () => {
  const allowed = allowedDeps();
  const problems = [];
  const rootPkg = readJson('package.json');
  for (const name of Object.keys({ ...rootPkg.dependencies, ...rootPkg.devDependencies })) {
    problems.push(`root package.json must have no dependencies, found ${name}`);
  }
  for (const w of workspaces) {
    const pkg = readJson(`${w}/package.json`);
    for (const [field, list] of [['dependencies', w], ['devDependencies', `${w}-dev`]]) {
      for (const name of Object.keys(pkg[field] || {})) {
        if (!allowed[list]?.has(name)) problems.push(`${w} ${field}: "${name}" is not in [${list}]`);
      }
    }
  }
  return problems;
});

check('R3.2', 'routes files only wire middleware and controllers', () =>
  codeFiles('server/src/modules').filter((f) => f.endsWith('.routes.js')).flatMap((f) => {
    const src = read(rel(f));
    const hits = [];
    if (/\(\s*req\s*,\s*res\s*\)\s*=>/.test(src)) hits.push(`inline (req, res) handler in ${rel(f)}; move it to a controller`);
    if (/\bz\.object\(/.test(src)) hits.push(`zod schema in ${rel(f)}; move it to a .validation.js file`);
    return hits;
  }));

check('R3.3', 'no source file over 300 lines', () =>
  [...codeFiles('server/src'), ...codeFiles('client/src')]
    .map((f) => [f, read(rel(f)).split(/\r?\n/).length])
    .filter(([, n]) => n > 300).map(([f, n]) => `${rel(f)} has ${n} lines`));

check('R3.4', 'no console.log in server/src', () =>
  codeFiles('server/src').filter((f) => /console\.log\s*\(/.test(read(rel(f))))
    .map((f) => `console.log in ${rel(f)}`));

check('R3.5', 'process.env read only in server/src/config/env.js', () =>
  codeFiles('server/src').filter((f) => rel(f) !== 'server/src/config/env.js')
    .filter((f) => /process\.env/.test(read(rel(f)))).map((f) => `process.env used in ${rel(f)}`));

check('R3.6', 'every env variable is listed in server/.env.example', () => {
  if (!exists('server/src/config/env.js')) return [];
  const src = read('server/src/config/env.js');
  const names = new Set([...src.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g), ...src.matchAll(/secret\('([A-Z][A-Z0-9_]*)'\)/g)]
    .map((m) => m[1]));
  const example = exists('server/.env.example') ? read('server/.env.example') : '';
  return [...names].filter((n) => !new RegExp(`^${n}=`, 'm').test(example))
    .map((n) => `${n} is read in env.js but missing from server/.env.example`);
});

// Scoped to modules/: domain records (bookings, payments...) live there, while
// utils/errors.js legitimately sets an HTTP status on AppError.
check('R4.3', 'status fields are assigned only in *.state.js files', () =>
  codeFiles('server/src/modules').filter((f) => !f.endsWith('.state.js')).flatMap((f) => {
    const src = read(rel(f));
    const hits = [];
    if (/\.status\s*=(?!=)/.test(src)) hits.push(`direct ".status =" assignment in ${rel(f)}`);
    if (/\$set\s*:\s*\{[^}]*\bstatus\s*:/.test(src)) hits.push(`$set of status in ${rel(f)}`);
    return hits;
  }));

check('R5.6', 'every route is documented in docs/API.md', () => {
  if (!exists('server/src/app.js')) return [];
  const app = read('server/src/app.js');
  const api = exists('docs/API.md') ? read('docs/API.md') : '';
  const imports = Object.fromEntries([...app.matchAll(/import\s+(\w+)\s+from\s+'\.\/(modules\/[^']+)'/g)]
    .map((m) => [m[1], m[2]]));
  const problems = [];
  const documented = (method, full) => api.includes(`${method} ${full}`);
  for (const m of app.matchAll(/app\.(get|post|put|patch|delete)\(\s*'([^']+)'/g)) {
    if (!documented(m[1].toUpperCase(), m[2])) problems.push(`${m[1].toUpperCase()} ${m[2]} (app.js) not in docs/API.md`);
  }
  for (const m of app.matchAll(/app\.use\(\s*'([^']+)'\s*,\s*(\w+)\s*\)/g)) {
    const file = imports[m[2]];
    if (!file) continue;
    const routes = read(`server/src/${file}`);
    for (const r of routes.matchAll(/router\.(get|post|put|patch|delete)\(\s*'([^']*)'/g)) {
      const full = m[1] + (r[2] === '/' ? '' : r[2]);
      if (!documented(r[1].toUpperCase(), full)) problems.push(`${r[1].toUpperCase()} ${full} not in docs/API.md`);
    }
  }
  return problems;
});

check('R6.2', 'client never keeps tokens in localStorage', () =>
  codeFiles('client/src').filter((f) => /localStorage\.(setItem|getItem)\([^)]*token/i.test(read(rel(f))))
    .map((f) => `token stored in localStorage in ${rel(f)}`));

check('R6.3', '.gitignore protects secrets and local data', () => {
  const gi = exists('.gitignore') ? read('.gitignore') : '';
  return ['.env', 'node_modules/', '.mongo-data/', 'server/uploads/'].filter((p) => !gi.split(/\r?\n/).includes(p))
    .map((p) => `.gitignore is missing "${p}"`);
});

check('R7.2', 'every server module has a test file', () => {
  const modulesDir = abs('server/src/modules');
  if (!fs.existsSync(modulesDir)) return [];
  const tests = fs.existsSync(abs('server/tests')) ? fs.readdirSync(abs('server/tests')) : [];
  return fs.readdirSync(modulesDir, { withFileTypes: true }).filter((d) => d.isDirectory())
    .filter((d) => !tests.some((t) => t.startsWith(d.name) && t.endsWith('.test.js')))
    .map((d) => `no tests/${d.name}*.test.js for module "${d.name}"`);
});

let failed = 0;
for (const r of results) {
  const ok = r.problems.length === 0;
  if (!ok) failed++;
  console.info(`${ok ? 'PASS' : 'FAIL'}  ${r.id.padEnd(5)} ${r.description}`);
  for (const p of r.problems) console.info(`        - ${p}`);
}
console.info(`\n${results.length - failed}/${results.length} rule checks passed.`);
process.exit(failed ? 1 : 0);
