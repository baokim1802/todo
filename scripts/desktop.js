// The app as a window of its own on a Linux computer, with an icon in the app menu. It needs Google Chrome.
//   npm run app   builds the app and puts it in the app menu. Run it again to get a new version
// The icon starts this file with OPEN. The files of the app come from this computer while its window is open.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_PORT, NAME, build, readConfig, serve } from './build.js';

const OPEN = 'open';
const PORT_IN_USE = 'EADDRINUSE';
const CHROME = 'google-chrome';
const SHARE = join(homedir(), '.local/share');
const HOME = join(SHARE, NAME);
const SITE = join(HOME, 'site'); // not dist/, because "npm run dev" builds that one for its test database
const PROFILE = join(HOME, 'profile'); // the sign-in and what the app keeps on this device. Without it the app starts empty
const HOST = `${NAME}.localhost`; // Chrome opens every name that ends with .localhost on this computer

function install() {
  const config = readConfig();
  mkdirSync(HOME, { recursive: true });
  build(config, SITE);
  const { name } = JSON.parse(readFileSync(join(SITE, 'manifest.webmanifest'), 'utf8'));
  const menu = join(SHARE, 'applications');
  mkdirSync(menu, { recursive: true });
  // StartupWMClass is the name Chrome gives the window, so the window gets this icon and not the one of Chrome.
  writeFileSync(join(menu, `${NAME}.desktop`), `[Desktop Entry]
Type=Application
Name=${name}
Exec="${process.execPath}" "${fileURLToPath(import.meta.url)}" ${OPEN}
Icon=${join(SITE, 'icon-512.png')}
Terminal=false
Categories=Office;
StartupWMClass=chrome-${HOST}__-Default
`);
  console.log(`${name} is in the app menu ${config ? `(saves to ${config.url})` : '(it asks for the address of the database once)'}. If it is open, close it and open it again.`);
}

async function open() {
  try { await serve(APP_PORT, SITE); } catch (err) {
    if (err.code !== PORT_IN_USE) throw err; // in use: the app is open already, and Chrome adds a window to it
  }
  const chrome = spawn(CHROME, [`--user-data-dir=${PROFILE}`, '--no-first-run', '--no-default-browser-check', `--app=http://${HOST}:${APP_PORT}/`], { stdio: 'inherit' });
  chrome.on('exit', (code) => process.exit(code ?? 0)); // after the last window is closed
}

if (process.argv[2] === OPEN) await open();
else install();
