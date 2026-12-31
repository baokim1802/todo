// Draws the app icon, an apple in a pencil box, into app/icon-*.png. Run it again after you change the drawing.
// It needs Google Chrome, and the diary in the folder next to this one, because the drawings are at home there.
//   node scripts/make-icons.js
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIARY } from './share.js';

const { CREAM, bold, picture, put, shape } = await import(join(DIARY, 'scripts/pencil.js'));
const { apple } = await import(join(DIARY, 'scripts/snacks.js'));

const APP = fileURLToPath(new URL('../app/', import.meta.url));
const SIZES = [180, 192, 512]; // pixels: the iPhone, the browser tab, and large screens
const SIDE = 240; // the size of the drawing
const MILK_TEA = '#f1dcbd'; // the paper of the Capy theme
const BOX = 'M54 58C92 50 146 57 187 52C194 92 186 146 191 189C148 197 98 188 53 193C47 150 56 104 50 62Z';

// The color goes to the edges, because phones cut the corners round by themselves.
const art = `<rect width="${SIDE}" height="${SIDE}" fill="${MILK_TEA}"/>${bold(2, () => shape(BOX, CREAM))}${bold(1.1, () => put(124, 122, apple(), { size: 2.75, turn: 6 }))}`;
const folder = mkdtempSync(join(tmpdir(), 'todo-icon-'));
try {
  for (const size of SIZES) {
    const page = join(folder, `${size}.html`);
    writeFileSync(page, `<!doctype html><style>body { margin: 0; } svg { display: block; width: ${size}px; height: ${size}px; }</style>${picture(SIDE, SIDE, art)}`);
    execFileSync('google-chrome', ['--headless', '--hide-scrollbars', '--force-device-scale-factor=1', `--user-data-dir=${join(folder, 'chrome')}`, `--window-size=${size},${size}`, `--screenshot=${join(APP, `icon-${size}.png`)}`, `file://${page}`], { stdio: 'ignore' });
  }
} finally {
  rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
}
