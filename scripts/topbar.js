// Puts the birthdays and anniversaries of today, the current time block and the Pomodoro timer into the top bar of GNOME on a Linux computer.
//   npm run topbar   installs the extension in gnome/ and turns it on. GNOME finds a new version at the next login
import { execFileSync } from 'node:child_process';
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ICON_PATH, iconOf, ownColor } from '../app/todo-icons.js';

const FROM = fileURLToPath(new URL('../gnome', import.meta.url));
const CAPYBARA = fileURLToPath(new URL('../app/capybara-asleep.svg', import.meta.url));
const DAYS = ['birthday', 'anniversary']; // the categories that everybody has
const LIST = ['org.gnome.shell', 'enabled-extensions'];
const EMPTY = '@as []'; // how gsettings writes a list with nothing in it

const { uuid } = JSON.parse(readFileSync(join(FROM, 'metadata.json'), 'utf8'));
const to = join(homedir(), '.local/share/gnome-shell/extensions', uuid);
rmSync(to, { recursive: true, force: true });
cpSync(FROM, to, { recursive: true });
cpSync(CAPYBARA, join(to, basename(CAPYBARA)));
for (const name of DAYS) {
  const color = ownColor(name);
  writeFileSync(join(to, `${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16"><path d="${ICON_PATH[iconOf({ name })]}" fill="${color}" fill-opacity=".35" stroke="${color}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>\n`);
}

const enabled = execFileSync('gsettings', ['get', ...LIST], { encoding: 'utf8' }).trim();
if (!enabled.includes(`'${uuid}'`)) {
  const list = enabled === EMPTY ? `['${uuid}']` : enabled.replace(/\]$/, `, '${uuid}']`);
  execFileSync('gsettings', ['set', ...LIST, list]);
}
console.log('The to-do app is in the top bar after you log out and in again.');
