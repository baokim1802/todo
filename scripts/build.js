// Builds the website into dist/.
//   npm run build   builds it
//   npm start       builds it and serves it on this computer
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'dist');
const CONFIG = join(ROOT, 'supabase.config.json'); // not in git: without it, each device asks for the address once
export const { name: NAME, config: { port: PORT, appPort: APP_PORT } } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const CONFIG_FILE = 'config.js';
const ALLOWED = 'https://*.supabase.co'; // the database address that index.html lets the page talk to

export function readConfig() {
  if (!existsSync(CONFIG)) return null;
  const { url, publishableKey } = JSON.parse(readFileSync(CONFIG, 'utf8'));
  return url && publishableKey ? { url, publishableKey } : null;
}

export function build(config, out = OUT) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out);
  const files = readdirSync(join(ROOT, 'app')).sort();
  const code = files.filter((f) => /\.(js|css)$/.test(f) && f !== 'sw.js');
  // Browsers may keep old files for a while. Every file name gets ?v=<hash of all files>,
  // so a new version always loads as one matching set.
  const version = createHash('sha256').update(code.map((f) => readFileSync(join(ROOT, 'app', f))).join('')).digest('hex').slice(0, 10);
  const stamp = (text) => text.replace(/(['"])(\.\/)?([\w-]+\.(?:js|css))\1/g, (all, q, dot = '', name) => (code.includes(name) ? `${q}${dot}${name}?v=${version}${q}` : all));
  for (const f of files) {
    if (code.includes(f)) writeFileSync(join(out, f), stamp(readFileSync(join(ROOT, 'app', f), 'utf8')));
    else cpSync(join(ROOT, 'app', f), join(out, f));
  }
  let html = stamp(readFileSync(join(ROOT, 'app/index.html'), 'utf8'));
  const saved = files.filter((f) => f !== 'sw.js' && f !== 'index.html').map((f) => (code.includes(f) ? `${f}?v=${version}` : f));
  if (config) {
    writeFileSync(join(out, CONFIG_FILE), `window.SUPABASE_CONNECTION = ${JSON.stringify(config)};\n`);
    html = html.replace('<script type="module"', `<script src="${CONFIG_FILE}"></script>\n  <script type="module"`).replace(ALLOWED, new URL(config.url).origin);
    saved.push(CONFIG_FILE);
  }
  writeFileSync(join(out, 'index.html'), html);
  // Saved on the phone at the first visit, so the app opens offline from then on.
  writeFileSync(join(out, 'sw.js'), readFileSync(join(ROOT, 'app/sw.js'), 'utf8').replace('const FILES = [];', () => `const FILES = ${JSON.stringify(['./', ...saved])};`));
  writeFileSync(join(out, '.nojekyll'), ''); // GitHub Pages serves the files as they are
}

export function serve(port = PORT, out = OUT) {
  const server = http.createServer((req, res) => {
    const file = join(out, decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/\/$/, '/index.html'));
    if (!file.startsWith(out) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(readFileSync(file));
  });
  return new Promise((resolve, reject) => server.on('error', reject).listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const config = readConfig();
  build(config);
  console.log(`Built dist/ ${config ? `(saves to ${config.url})` : '(each device asks for the address of the database once)'}`);
  if (process.argv.includes('--serve')) {
    await serve();
    console.log(`   Open http://localhost:${PORT}`);
  }
}
