// The to-do app and the diary share files, so both look and work the same. Each file has one home:
// the look, the sign-in and the build are at home in the diary, and everything about to-dos is at home here.
//   npm run share             copies the shared files from their home to the other project
//   npm run share -- --check  only says which files are different
// The diary has to be in the folder next to this one.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TODO = fileURLToPath(new URL('..', import.meta.url));
export const DIARY = join(TODO, '../diary');

const LOOK = ['base.css', 'themes.css', 'fonts.css', 'first.js', 'looks.js', 'parts.js', 'dates.js', 'boxes.js', 'supa.js', 'sign-in.js', 'sw.js'];
// The pictures of the themes and the fonts. Only the diary needs the signs, the envelope and the pin.
const isPicture = (name) => /^(bloom|capybara|raccoon|red-panda|rose|font)-.*\.(svg|webp|woff2)$/.test(name);
const same = (path) => [path, path];

/** The shared files: { from, to }, as whole paths. */
export function sharedFiles() {
  const pictures = readdirSync(join(DIARY, 'app')).filter(isPicture);
  const fromDiary = [...[...LOOK, ...pictures].map((name) => same(`app/${name}`)), same('scripts/build.js'), same('scripts/desktop.js'), same('tests/local-supabase.js'), same('.github/workflows/pages.yml')];
  const own = readdirSync(join(TODO, 'app')).filter((name) => name.startsWith('todo'));
  const fromHere = [...own.map((name) => same(`app/${name}`)), ['supabase/schema.sql', 'supabase/todo.sql']];
  return [
    ...fromDiary.map(([from, to]) => ({ from: join(DIARY, from), to: join(TODO, to) })),
    ...fromHere.map(([from, to]) => ({ from: join(TODO, from), to: join(DIARY, to) })),
  ];
}
export const isDifferent = ({ from, to }) => !existsSync(to) || !readFileSync(from).equals(readFileSync(to));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const different = sharedFiles().filter(isDifferent);
  const isCheck = process.argv.includes('--check');
  for (const { from, to } of different) {
    if (!isCheck) { mkdirSync(dirname(to), { recursive: true }); copyFileSync(from, to); }
    console.log(`${isCheck ? 'different' : 'copied'}: ${to}`);
  }
  if (!different.length) console.log('All shared files are the same.');
}
