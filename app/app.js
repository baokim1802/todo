// The to-do app: the sign-in, the top bar and Settings. The to-dos themselves are in todo-ui.js.
import { kept } from './boxes.js';
import { today } from './dates.js';
import { chooseLook, lookSettings, settingsPart, showScene } from './looks.js';
import { SETTINGS, ask, closeSheet, esc, openSheet, toast } from './parts.js';
import * as scroll from './scroll.js';
import { newKey, removeKey, shortcutSheet } from './shortcut.js';
import { chooseConnection, readHash, setupLink, signIn } from './sign-in.js';
import { HTTP, createClient } from './supa.js';
import { TEXT_FILE, downloadText, importText, loadFile, textSheet } from './text-sheet.js';
import * as timer from './timer.js';
import * as todayScreen from './today.js';
import { VIEW } from './todo-rules.js';
import * as todos from './todo-ui.js';
import * as yearScreen from './year.js';

const TITLE = 'To-do';
const NAME = 'todo'; // what the copies on this device are called
/** The screens and buttons that only this app has. */
const more = { ...todayScreen.more, views: { ...todayScreen.more.views, ...yearScreen.more.views }, actions: { ...todayScreen.more.actions, ...yearScreen.more.actions } };
const connection = kept('todo:connection');
const NAV = [['', 'Today', VIEW.TODAY], ['week', 'Week', VIEW.WEEK], ['month', 'Month', VIEW.MONTH], ['year', 'Year', VIEW.YEAR], ['inbox', 'Inbox', VIEW.INBOX], ['challenges', 'Challenges', VIEW.CHALLENGES], ['stats', 'Stats', VIEW.STATS]];

const $ = (selector) => document.querySelector(selector);
let db;

function show() {
  const path = location.hash.replace(/^#\/?/, '');
  const [current, , view] = NAV.find(([place]) => place === path) ?? NAV[0];
  $('#nav').innerHTML = NAV.map(([place, name]) => `<a href="#/${place}" ${place === current ? 'aria-current="page"' : ''}>${name}</a>`).join('');
  $('#main').innerHTML = `<div data-todo="${view}"></div>`;
  $('#main').scrollTop = 0;
  showScene();
  if (view === VIEW.TODAY) todos.look({ day: today() }); // not the day that was chosen on another screen
  todos.draw();
  scroll.scrollToNow();
}

const textButtons = (kind) => `<button class="btn" data-do="text" data-kind="${kind}">Import</button><button class="btn" data-do="download-text" data-kind="${kind}">Export</button>`;
const settingsSheet = () => openSheet('Settings', `<div class="settings">
  ${lookSettings()}
  ${settingsPart('Categories', `<button class="btn" data-todo-do="categories" data-back="${SETTINGS}">Edit</button>`)}
  ${settingsPart('Weekly schedule', textButtons('weekly'))}
  ${settingsPart('Events', textButtons('events'))}
  ${settingsPart('iPhone shortcut', '<button class="btn" data-do="shortcut">Set it up</button>')}
  ${settingsPart('Devices', '<button class="btn" data-do="copy-link">Add a device</button>')}
  ${settingsPart('This device', `<span class="whole">${esc(db.user.email)}</span><button class="btn" data-do="sign-out">Sign out</button>`)}</div>`);

const actions = {
  close: closeSheet,
  [SETTINGS]: settingsSheet,
  text: textSheet,
  'download-text': downloadText,
  'import-text': importText,
  shortcut: () => shortcutSheet(db, connection.load()),
  'new-key': () => newKey(db, connection.load()),
  'remove-key': () => removeKey(db, connection.load()),
  async copy({ dataset }) {
    await navigator.clipboard.writeText(dataset.copy);
    toast('Copied.');
  },
  async 'copy-link'() {
    await navigator.clipboard.writeText(setupLink(connection));
    toast('The link is copied. Open or paste it on the new device, then sign in.');
  },
  async 'sign-out'() {
    if (!await ask('Sign out and remove the to-dos from this device? They stay in your account.', 'Sign out') || !await todos.leave()) return;
    timer.stop();
    await db.signOut();
    location.assign(location.pathname);
  },
};

function problem(err) {
  console.error(err);
  if (err.status === HTTP.UNAUTHORIZED && !db.user) return location.reload(); // back to the sign-in page. What is not sent yet stays on this device
  toast(err.message, true);
}

async function start() {
  const link = readHash();
  await chooseConnection(connection, link, TITLE, 'your to-dos');
  db = createClient({ ...connection.load(), storage: kept('todo:session') });
  await signIn(db, link, TITLE);
  await todos.start({ client: db, name: NAME, hasBlocks: true, more, report: problem });
  todayScreen.start(problem);
  scroll.start();
  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-do]');
    if (button) Promise.resolve(actions[button.dataset.do](button)).catch(problem);
  });
  document.addEventListener('change', (e) => {
    chooseLook(e.target);
    if (e.target.id === TEXT_FILE) loadFile(e.target).catch(problem);
  });
  window.addEventListener('hashchange', show);
  $('#header').hidden = false;
  navigator.storage?.persist?.(); // asks the browser not to clean up changes that are not sent yet
  show();
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((err) => console.error(err));
start().catch((err) => { $('#main').innerHTML = `<p class="empty">Your to-dos could not be opened.<br><small>${esc(err.message)}</small></p>`; console.error(err); });
