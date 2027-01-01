// The weekly schedule and the events as lines of text, in Settings: Export saves them as a file, and Import takes lines that you type or a file.
import { addDays, today } from './dates.js';
import { SETTINGS, ask, closeSheet, esc, openSheet, toast } from './parts.js';
import * as events from './events-text.js';
import * as weekly from './schedule-text.js';
import * as data from './todo-data.js';
import { ownColor } from './todo-icons.js';
import { colorOf } from './todo-rules.js';
import { doing } from './todo-ui.js';

// The colors that new categories get. You can change them in Settings.
const NEW_COLORS = ['#3f7fbf', '#74a856', '#f29a5c', '#8e6bbf', '#ec86a8', '#3fa39a', '#f0c43c', '#9a6a48'];
const TEXT = 'many'; // the id of the field with the lines
export const TEXT_FILE = 'text-file'; // the id of the field that takes a file
const FILE_TYPE = 'text/plain';
const FREE_LATER_MS = 60000; // the browser needs the file for a moment after the download starts
/** What a file does with the events that are there. */
const MODE = { UPDATE: 'update', REPLACE: 'replace' };
const MODE_FIELD = 'mode';
const MODE_WORDS = { [MODE.UPDATE]: 'Update', [MODE.REPLACE]: 'Replace' };

/** The first day from today on that can still change, or null when none is left. What you ticked today stays as it is. */
function nextOf(task) {
  if (!task.repeat) return task.day >= today() ? data.todos().find(task.id, task.day) : null;
  for (let day = today() > task.day ? today() : task.day; !task.until || day <= task.until; day = addDays(day, 1)) {
    const item = data.todos().find(task.id, day);
    if (item && !item.isDone) return item;
  }
  return null;
}

/** Changes one block or event of the week. The same days keep their row. With other days it counts from the next one on. */
function changeWeekly(change) {
  const { before: { task }, entry } = change;
  const item = nextOf(task);
  const first = data.todos().find(task.id, today())?.isDone ? addDays(today(), 1) : today();
  const { is_event, ...values } = weekly.toValues(entry, task.day > first ? task.day : first);
  const { repeat, weekdays, note } = task;
  return weekly.keepsDays(change) ? data.save(item, { ...values, note, day: item.day, repeat, weekdays }) : data.save(item, { ...values, note }, true);
}
/** Changes an event on all of its days, also those before. */
function changeEvent({ before, entry }) {
  const { task } = before;
  const { is_event, ...values } = events.toValues(entry, today(), before);
  return data.save({ task, day: task.day, isDone: false }, { ...values, note: task.note }, true);
}

/** The lines of the single events that are over. A file from before still has them. */
const overLines = () => new Set(events.toText(data.todos().all.filter((task) => events.isHere(task) && !task.repeat && !nextOf(task)), data.todos().categories).split('\n'));

// What has a file. `isHere` says which tasks it has, `modes` are the ways a file can be used, and `newValues` is what a new line becomes.
// `isOver` is true for a line that is not added, because its event is there and over.
const KINDS = {
  weekly: {
    title: 'Weekly schedule', file: 'weekly-schedule', modes: [MODE.REPLACE],
    example: 'mon-fri 9:00am-10:30am Read a book #Study\ntue thu 4:30pm-5:30pm event: Meeting #Work\nevery day 11:00pm Go to bed',
    isHere: weekly.isInSchedule, toText: weekly.toText, compare: weekly.compare, change: changeWeekly,
    newValues: (entry) => weekly.toValues(entry, today()), isOver: () => false,
  },
  events: {
    title: 'Events', file: 'events', modes: [MODE.UPDATE, MODE.REPLACE],
    example: 'Jan 14 2027 3:00pm-4:00pm Dentist #Health\nmonthly Jan 5 2027 Pay the rent #Home\nevery 4 months Feb 1 2027 Change the water filter\nyearly May 12 1990 Anna #Birthday',
    isHere: events.isHere, toText: events.toText, compare: (text, tasks, categories, mode) => events.compare(text, tasks, categories, mode === MODE.REPLACE), change: changeEvent,
    newValues: (entry) => events.toValues(entry, today()), isOver: (entry, over) => over.has(events.showLine(entry)),
  },
};
const current = ({ isHere }) => data.todos().all.filter((task) => isHere(task) && nextOf(task));

/** Opens the sheet that takes lines, typed or from a file. The button that opens it has the name of the kind. */
export function textSheet({ dataset }) {
  const kind = KINDS[dataset.kind];
  const choice = (mode, i) => `<label class="check"><input type="radio" name="${MODE_FIELD}" value="${mode}" ${i ? '' : 'checked'}>${MODE_WORDS[mode]}</label>`;
  openSheet(kind.title, `<textarea id="${TEXT}" class="many" rows="10" aria-label="${kind.title}" placeholder="${esc(kind.example)}" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>
    ${kind.modes.length > 1 ? `<div class="row" role="radiogroup" aria-label="What the lines do">${kind.modes.map(choice).join('')}</div>` : ''}
    <footer><label class="btn">Choose a file<input type="file" id="${TEXT_FILE}" accept=".txt,${FILE_TYPE}" hidden></label><button class="btn primary" data-do="import-text" data-kind="${dataset.kind}">Import</button></footer>`, SETTINGS);
}
/** Puts the text of the file that was chosen in `input` into the field. */
export async function loadFile(input) {
  document.getElementById(TEXT).value = await input.files[0].text();
  input.value = ''; // so that the same file can be chosen once more
}

/** Downloads the blocks or events that are there as a file, with the day in its name. */
export function downloadText({ dataset }) {
  const kind = KINDS[dataset.kind];
  const url = URL.createObjectURL(new Blob([`${kind.toText(current(kind), data.todos().categories)}\n`], { type: FILE_TYPE }));
  Object.assign(document.createElement('a'), { href: url, download: `${kind.file}-${today()}.txt` }).click();
  setTimeout(() => URL.revokeObjectURL(url), FREE_LATER_MS);
}

const quoted = (words) => words.map((word) => `“${word}”`).join(', ');

/** Makes the categories that only the text has. Each gets the icon and color of its name, or a color that no other category has, as long as there is one. */
async function addCategories(categories) {
  for (const category of categories) {
    const used = data.todos().categories.map(colorOf);
    const color = ownColor(category.name) ?? NEW_COLORS.find((one) => !used.includes(one)) ?? NEW_COLORS[used.length % NEW_COLORS.length];
    category.id = await data.addCategory({ name: category.name, color, icon: null }, new Map());
  }
}

/** Says what the lines in the field change, and saves it after a yes. */
export async function importText({ dataset }) {
  const kind = KINDS[dataset.kind];
  const mode = document.querySelector(`[name="${MODE_FIELD}"]:checked`)?.value ?? kind.modes[0];
  const text = document.getElementById(TEXT).value;
  if (!text.trim()) throw new Error('Write the lines or choose a file first.');
  const found = kind.compare(text, current(kind), data.todos().categories, mode);
  const over = overLines();
  const added = found.added.filter((entry) => !kind.isOver(entry, over));
  const { changed } = found;
  const removed = mode === MODE.REPLACE ? found.removed : [];
  const used = [...added, ...changed.map(({ entry }) => entry)].map((entry) => entry.category);
  const newCategories = found.newCategories.filter((one) => used.includes(one));
  if (!added.length && !changed.length && !removed.length) { closeSheet(); return toast('Nothing was changed.'); }
  const counts = [[added, 'new'], [changed, 'changed'], [removed, 'removed']].filter(([some]) => some.length).map(([some, word]) => `${some.length} ${word}`).join(', ');
  if (!await ask(`Save this? ${counts}.${newCategories.length ? ` New categories: ${quoted(newCategories.map((one) => one.name))}.` : ''}${removed.length ? ` Removed from now on: ${quoted(removed.map((one) => one.text))}.` : ''}`, 'Save')) return;
  closeSheet();
  await doing((async () => {
    await addCategories(newCategories);
    for (const { task } of removed) await data.remove(nextOf(task), true);
    for (const one of changed) await kind.change(one);
    for (const entry of added) await data.addTask(kind.newValues(entry));
  })());
  toast(`Saved: ${counts}.`);
}
