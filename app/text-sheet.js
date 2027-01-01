// Many blocks or events at once as text, in Settings: the weekly schedule, and the birthdays and anniversaries.
import { addDays, today } from './dates.js';
import { ask, closeSheet, esc, openSheet, toast } from './parts.js';
import * as weekly from './schedule-text.js';
import * as data from './todo-data.js';
import { colorOf } from './todo-rules.js';
import { doing } from './todo-ui.js';
import * as yearly from './yearly-text.js';

// The colors that new categories get. You can change them in Settings.
const NEW_COLORS = ['#3f7fbf', '#74a856', '#f29a5c', '#8e6bbf', '#ec86a8', '#3fa39a', '#f0c43c', '#9a6a48'];
const TEXT = 'many'; // the id of the text field

/** The first day from today on that can still change, or null when none is left. What you ticked today stays as it is. */
function nextOf(task) {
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
/** Changes a birthday in all years. */
function changeYearly({ before: { task, year }, entry }) {
  const { is_event, ...values } = yearly.toValues(entry, year);
  return data.save({ task, day: task.day, isDone: false }, { ...values, note: task.note }, true);
}

// What can be changed as text. `isHere` says which tasks it has, and `newValues` is what a new line becomes.
const KINDS = {
  weekly: {
    title: 'Weekly schedule',
    about: 'One line for each time block: the days, the time and the name. Write <b>event:</b> before the name of a meeting, and the category at the end, like <b>#Work</b>. A new category is made for you.',
    example: 'mon-fri 9:00am-10:30am Read a book #Study\ntue thu 4:30pm-5:30pm event: Meeting #Work\nevery day 11:00pm Go to bed',
    below: 'A line that you remove is gone from today on. The days before stay. To-dos, birthdays and what does not repeat every week are not here.',
    isHere: weekly.isInSchedule, toText: weekly.toText, compare: weekly.compare, change: changeWeekly,
    newValues: (entry) => weekly.toValues(entry, today()),
  },
  yearly: {
    title: 'Birthdays and anniversaries',
    about: 'One line for each: the date and the name, and if you like a category at the end, like <b>#Family</b>. They come every year, for the whole day. A new category is made for you.',
    example: 'May 12 Birthday of Anna #Family\nAug 30 Wedding anniversary #Family\nNov 2 Birthday of Tom #Friends',
    below: 'A line that you remove is gone from today on. Other events, like the dentist, are not here.',
    isHere: yearly.isYearly, toText: yearly.toText, compare: yearly.compare, change: changeYearly,
    newValues: (entry) => yearly.toValues(entry, yearly.nextYear(entry, today())),
  },
};
const current = ({ isHere }) => data.todos().repeating.filter((task) => isHere(task) && nextOf(task));
const currentText = (kind) => kind.toText(current(kind), data.todos().categories);

/** Opens the text. The button has the name of the kind. */
export function textSheet({ dataset }) {
  const kind = KINDS[dataset.kind];
  openSheet(kind.title, `<p>${kind.about}</p>
    <textarea id="${TEXT}" class="many" rows="14" aria-label="${kind.title}" placeholder="${esc(kind.example)}" autocomplete="off" autocapitalize="off" spellcheck="false">${esc(currentText(kind))}</textarea>
    <p><small>${kind.below}</small></p>
    <footer><button class="btn primary" data-do="save-text" data-kind="${dataset.kind}">Save</button></footer>`);
}

const quoted = (words) => words.map((word) => `“${word}”`).join(', ');

/** Makes the categories that only the text has. Each gets a color that no other category has, as long as there is one. */
async function addCategories(categories) {
  for (const category of categories) {
    const used = data.todos().categories.map(colorOf);
    const color = NEW_COLORS.find((one) => !used.includes(one)) ?? NEW_COLORS[used.length % NEW_COLORS.length];
    category.id = await data.addCategory(category.name, color, new Map());
  }
}

export async function saveText({ dataset }) {
  const kind = KINDS[dataset.kind];
  const box = document.getElementById(TEXT);
  if (currentText(kind) !== box.defaultValue) throw new Error('This was changed somewhere else in the meantime. Copy your text, then open this again.');
  const { added, changed, removed, newCategories } = kind.compare(box.value, current(kind), data.todos().categories);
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
