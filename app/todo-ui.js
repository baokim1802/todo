// Shows the to-dos and does what their buttons say. The to-do app and the diary both use it.
// An element with data-todo="week" shows the week, and draw() fills it. todo-rules.js has the names of the screens.
import { kept } from './boxes.js';
import { addDays, addMonths, isDay, monthKey, showDay, today, weekOf, weekdayOf, yearOf } from './dates.js';
import { ask, closeSheet, esc, field, openSheet, plural, toast } from './parts.js';
import { views as challengeViews } from './todo-challenges.js';
import * as data from './todo-data.js';
import { linkOn, playlistOf, readLink } from './todo-links.js';
import { readPlaylist } from './todo-playlist.js';
import { MIDNIGHT, dateOf, datesOf, everyOf, firstDayOf, goalStart, isAllDay, isChallenge, isSameRepeat, lastDayOf, lengthOf, toMinutes, toTime, weekdaysOf, yearlyFrom } from './todo-list.js';
import { stepPeriod } from './todo-stats.js';
import { ICON, iconOf, ownColor } from './todo-icons.js';
import { CHALLENGE, CHALLENGE_REPEATS, FILTER, GOAL, MAX_DATE, MAX_EVERY, MAX_LETTERS, NO_GOAL, PERIOD, REPEAT, REPEAT_LABEL, UNITS, VIEW, YEARS, colorOf, isFixed } from './todo-rules.js';
import * as ownViews from './todo-views.js';

const SYNC_MS = 60_000; // looks for changes of other devices while the app is on the screen
const POP_MS = 700; // as long as the animation in todo.css
const PHONE = matchMedia('(max-width: 800px)');

const keptHidden = kept('todo:hide-blocks');

const views = { ...ownViews, ...challengeViews };

const at = {
  chosen: null, // the day you chose, or null for today, so the app goes on to the next day by itself
  get day() { return this.chosen ?? today(); },
  month: monthKey(today()),
  filter: FILTER.ALL, // the id of a category, or one of FILTER
  period: PERIOD.WEEK,
  anchor: today(), // a day in the period of the statistics
  get isPhone() { return PHONE.matches; },
  popped: new Map(), // what was ticked just now: its key -> when its box began to jump
  settled: () => {}, // runs when a box has jumped
  links: [], // buttons to other screens beside the title of the week: [address, name]
  switcher: () => '', // more buttons beside the title of the month, as HTML
  areBlocksHidden: keptHidden.load() ?? false, // hides the time blocks in the week and the month. Each device keeps its own choice
  hasBlocks: false, // the week and the month show the time blocks too. Only for an app that can open them
};

// ---------- showing ----------

const colors = new CSSStyleSheet(); // a rule for the color of each category
document.adoptedStyleSheets.push(colors);

const drawn = new WeakMap(); // element -> the HTML it has now, so an element that stays the same is left alone

/** Fills all to-do parts of the page. What you are typing and how far you scrolled stay as they are. */
export function draw() {
  if (drag?.isMoving) return; // the end of the drag draws again
  if (at.filter !== FILTER.ALL && at.filter !== FILTER.NONE && !data.todos().categories.some((one) => one.id === at.filter)) at.filter = FILTER.ALL;
  colors.replaceSync(data.todos().categories.map((one) => `.${ownViews.tint(one)} { --tint: ${colorOf(one)}; }`).join('\n'));
  for (const host of document.querySelectorAll('[data-todo]')) {
    const html = `${data.trouble ? `<p class="notice trouble">${data.trouble}</p>` : ''}${views[host.dataset.todo](at, host.dataset)}`;
    if (drawn.get(host) === html && host.firstChild) continue;
    const typed = [...host.querySelectorAll('input[name=text]')].map(({ dataset, value }) => [dataset.key, value]).filter(([, value]) => value);
    const scrolled = [...host.querySelectorAll('[data-keep]')].map((el) => [el.dataset.keep, el.scrollTop]).filter(([, top]) => top);
    const focused = host.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    host.innerHTML = html;
    drawn.set(host, html);
    for (const box of host.querySelectorAll('.tick.pop')) { // a box that is drawn again goes on with its jump
      for (const jump of box.closest('[data-id]').getAnimations({ subtree: true })) jump.startTime = Number(box.dataset.since);
    }
    const byKey = (key) => host.querySelector(`[data-key="${CSS.escape(key)}"]`);
    for (const [key, value] of typed) { const input = byKey(key); if (input) input.value = value; }
    for (const [name, top] of scrolled) { const el = host.querySelector(`[data-keep="${CSS.escape(name)}"]`); if (el) el.scrollTop = top; }
    if (focused) byKey(focused)?.focus({ preventScroll: true });
  }
}

/** Chooses what the screens show, before they are drawn: { day, month }. */
export function look({ day, month }) {
  if (isDay(day)) at.chosen = day === today() ? null : day;
  if (isDay(`${month}-01`)) at.month = month;
}

/** Lets the box of a to-do jump once. */
function pop(key) {
  const since = document.timeline.currentTime;
  at.popped.set(key, since);
  setTimeout(() => {
    if (at.popped.get(key) !== since) return; // the tick was taken away, or it was ticked once more
    at.popped.delete(key);
    at.settled();
  }, POP_MS);
}

/** Shows a change at once, and waits until it is kept on this device. */
export async function doing(change) {
  draw();
  await change;
  draw();
}

/** Ticks a to-do or a block, or takes the tick away. */
function tick(item, isDone) {
  const key = ownViews.keyOf(item);
  if (isDone) pop(key);
  else at.popped.delete(key);
  return doing(data.tick(item, isDone));
}

/** The to-do, block or event that a part of the page is about. */
export const itemOf = (el) => { const { id, day } = el.closest('[data-id]').dataset; return data.todos().find(id, day || null); };
const isShown = ({ category }) => at.filter === FILTER.ALL || (category?.id ?? FILTER.NONE) === at.filter;
const left = (before) => data.todos().leftBefore(before).filter(isShown);
const moveToToday = (items) => Promise.all(items.map((item) => data.moveTo(item, today())));

// ---------- pop-ups ----------

const chips = (name, options, chosen) => `<div class="row">${options.map(([value, label, cls = '']) => `<label class="chip ${cls}"><input type="radio" name="${name}" value="${value}" ${value === chosen ? 'checked' : ''}>${label}</label>`).join('')}</div>`;
const NEW = 'new'; // the choice that makes a category while you edit a to-do

export const categoryField = (category) => `<fieldset><legend>Category</legend>${chips('category', [['', 'None'], ...data.todos().categories.map((one) => [one.id, `${ownViews.badge(one)}${esc(one.name)}`]), [NEW, 'New…']], category?.id ?? '')}
      <div class="new-category"><input name="new-category" maxlength="${MAX_LETTERS.CATEGORY}" placeholder="Name of the new category" aria-label="Name of the new category" autocomplete="off">${colorField(null)}${iconField(null)}</div></fieldset>`;
/** The id of the category that is chosen in a form, or null. A new one is made first. */
export async function chosenCategory(values, form) {
  const chosen = values.get('category') || null;
  if (chosen !== NEW) return chosen;
  const name = clean(values.get('new-category'));
  if (!name) throw new Error('Write the name of the new category first.');
  return data.addCategory({ name, color: chosenColor(values, null, name), icon: values.get('icon') }, editedColors(form));
}
const WEEKDAY = 'weekday';
const MONTH_DATE = 'month-date';
/** What the boxes of repeatField have for a day. */
const BOX_OF = { [WEEKDAY]: weekdayOf, [MONTH_DATE]: dateOf };
const dayBox = (name, value, label, about, chosen) => `<label class="chip"><input type="checkbox" name="${name}" value="${value}" aria-label="${about}" ${chosen.includes(value) ? 'checked' : ''}>${label}</label>`;
/**
 * The choice how often something repeats, like every 2 months, and on which weekdays or dates. `day` is the day in the same form, or null.
 * Until you choose weekdays or dates yourself, they go with that day. So does the date of an event that has only one.
 */
export function repeatField(task, day, choices = [['', 'Never'], ...Object.entries(REPEAT_LABEL)]) {
  const [isWeekly, isMonthly] = [task.repeat === REPEAT.WEEK, task.repeat === REPEAT.MONTH];
  const weekdays = isWeekly ? weekdaysOf(task) : day ? [weekdayOf(day)] : [];
  const dates = isMonthly ? datesOf(task) : day ? [dateOf(day)] : [];
  const hasOwnDates = isMonthly && !(task.is_event && dates.length === 1);
  return `<fieldset><legend>Repeat</legend>${chips('repeat', choices, task.repeat ?? '')}
    <label class="every">Every <input name="every" value="${everyOf(task)}" inputmode="numeric" maxlength="${String(MAX_EVERY).length}" autocomplete="off"> ${Object.entries(UNITS).map(([repeat, word]) => `<span data-unit="${repeat}">${word}</span>`).join('')}</label>
    <div class="weekdays" role="group" aria-label="Days of the week" ${isWeekly ? '' : 'data-follows'}>${weekOf(today()).map((one) => dayBox(WEEKDAY, weekdayOf(one), showDay(one, { weekday: 'short' }), showDay(one, { weekday: 'long' }), weekdays)).join('')}</div>
    <div class="month-dates" role="group" aria-label="Days of the month" ${hasOwnDates ? '' : 'data-follows'}>${Array.from({ length: MAX_DATE }, (_, i) => dayBox(MONTH_DATE, i + 1, i + 1, `Day ${i + 1} of the month`, dates)).join('')}</div></fieldset>`;
}
/** What was chosen in repeatField: { repeat, every, weekdays, dates }. `every` is null when it comes each time. */
export function chosenRepeat(values) {
  const repeat = values.get('repeat') || null;
  const count = UNITS[repeat] ? Number(values.get('every') || 1) : 1;
  if (!Number.isInteger(count) || count < 1) throw new Error(`The number after “Every” has to be between 1 and ${MAX_EVERY}.`);
  const every = count > 1 ? count : null;
  const chosen = (name) => values.getAll(name).map(Number);
  const weekdays = repeat === REPEAT.WEEK ? chosen(WEEKDAY) : null;
  const dates = repeat === REPEAT.MONTH ? chosen(MONTH_DATE) : null;
  if (weekdays?.length === 0) throw new Error('Choose at least one day of the week.');
  if (dates?.length === 0) throw new Error('Choose at least one day of the month.');
  return { repeat, every, weekdays, dates };
}
/** Says when something that repeats comes first, when that is not the day in the form. */
export function sayFirstDay(values) {
  const first = firstDayOf(values);
  if (first !== values.day) toast(`The first one is on ${showDay(first, { weekday: 'long', month: 'long', day: 'numeric' })}.`);
}
export const noteField = (note) => field('Note', 'note', { value: note, attrs: `maxlength="${MAX_LETTERS.NOTE}" autocomplete="off"` });
export const checkbox = (name, label, isOn) => `<label class="check"><input type="checkbox" name="${name}" ${isOn ? 'checked' : ''}>${label}</label>`;
/** The fields for the time of a block or an event: { start, end } in minutes. A new one can have none. */
export function timeFields({ start, end }, hint) {
  const asTime = (minutes) => (Number.isInteger(minutes) ? toTime(minutes % MIDNIGHT) : '');
  return `${field('From', 'from', { type: 'time', value: asTime(start), required: true })}${field('To', 'to', { type: 'time', value: start === end ? '' : asTime(end), hint })}`;
}
/** What was typed in timeFields: { time, minutes }. Without an end it has no length. */
export function chosenTimes(values) {
  const [start, to] = [toMinutes(values.get('from')), values.get('to')];
  const end = to ? toMinutes(to) || MIDNIGHT : start;
  if (to && end <= start) throw new Error('The end has to be after the start. For the time after midnight, add another one on the next day.');
  return { time: toTime(start), minutes: end - start };
}
/** The choice of a time block, when the day has some. */
function blockField({ day, block }) {
  const blocks = day ? data.todos().blocks(day).filter((one) => one.end > one.start) : [];
  if (!blocks.length) return '';
  return `<div class="field"><label for="f-block">Time block</label><select id="f-block" name="block"><option value="">Any time</option>${blocks.map(({ task }) => `<option value="${task.id}" ${task.id === block ? 'selected' : ''}>${esc(task.text)}</option>`).join('')}</select></div>`;
}

/** The first day of the goal that a to-do is, or would become. */
const goalFrom = ({ task, day }, goal) => (task.goal === goal ? task.goal_from : goalStart(goal, day ?? today()));
/** The choice to make a to-do a goal of a week or a month. One that repeats cannot be a goal. */
const goalField = (item) => `<fieldset class="goal-choice"><legend>Goal</legend>${chips('goal', [['', 'No'], ...Object.values(GOAL).map((goal) => [goal, ownViews.goalName(goal, goalFrom(item, goal))])], item.task.goal ?? '')}</fieldset>`;
/** What was chosen in goalField: { goal, goal_from }. */
function chosenGoal(values, item) {
  const goal = values.get('goal');
  return goal && !values.get('repeat') ? { goal, goal_from: goalFrom(item, goal) } : NO_GOAL;
}

function editSheet(item) {
  const { task, day, isDone, category } = item;
  openSheet('Edit', `<form class="edit-todo" data-todo-form="save" data-id="${task.id}" data-day="${day ?? ''}">
    ${field('To-do', 'text', { value: task.text, required: true, attrs: `maxlength="${MAX_LETTERS.TEXT}" autocomplete="off"` })}
    <div class="pair">${field('Day', 'day', { type: 'date', value: day ?? '', hint: task.goal ? 'Empty: it is only in the goals' : 'Empty: it stays in the Inbox' })}${field('Time', 'time', { type: 'time', value: task.time ?? '' })}</div>
    ${blockField(item)}
    ${goalField(item)}
    ${categoryField(category)}
    ${repeatField(task, day)}
    ${noteField(task.note)}
    ${task.repeat ? '<p><small>The words, the time and the category change on all of its days. A new day moves only this one.</small></p>' : ''}
    <footer><button type="button" class="btn" data-todo-do="delete">Delete</button><button type="button" class="btn" data-todo-do="toggle">${isDone ? 'Not done' : 'Done'}</button><button class="btn primary">Save</button></footer></form>`);
}

const YEAR_LETTERS = String(YEARS.LAST).length;
/** The year that a yearly event began in, like the year of birth. Empty when it has none. */
/** The year that a yearly event began in, like the year of birth, and how many years ago that was. Empty when it has none. */
const yearField = ({ repeat, no_year, day }) => `<div class="pair began">${field('Year', 'year', { value: repeat === REPEAT.YEAR && !no_year ? yearOf(day) : '', attrs: `inputmode="numeric" maxlength="${YEAR_LETTERS}" placeholder="1990" autocomplete="off"` })}
  <div class="field years" hidden><label for="f-years"></label><output id="f-years"></output></div></div>`;
/** The year in a text, or null when it is not a year that an event can begin in. */
function readYear(typed) {
  const year = Number(typed);
  return Number.isInteger(year) && year >= YEARS.FIRST && year <= YEARS.LAST ? year : null;
}
/** What was typed in yearField, or null without a year and for what does not come every year. */
function chosenYear(values, repeat) {
  const typed = values.get('year').trim();
  if (repeat !== REPEAT.YEAR || !typed) return null;
  const year = readYear(typed);
  if (!year) throw new Error(`The year has to be between ${YEARS.FIRST} and ${YEARS.LAST}, like 1990.`);
  return year;
}
/** Shows the years from the year in the form to its day: the age for a birthday. Hidden without a year, and in the first year. */
function showYears(form) {
  const { day, year, category } = form.elements;
  const years = isDay(day.value) && readYear(year.value.trim()) ? yearOf(day.value) - Number(year.value) : 0;
  const info = form.querySelector('.years');
  info.hidden = years < 1;
  info.querySelector('label').textContent = ownViews.hasAge(categoryOf(category.value)) ? 'Age' : 'Years';
  info.querySelector('output').textContent = years;
}

/** `event` is null for a new one. */
function eventSheet(event, day) {
  const { text = '', note = '', repeat } = event?.task ?? {};
  const isWhole = !event || isAllDay(event);
  openSheet(event ? 'Edit event' : 'New event', `<form class="edit-todo" data-todo-form="save-event" ${event ? `data-id="${event.task.id}"` : ''} data-day="${day}">
    ${field('Name', 'text', { value: text, required: true, attrs: `maxlength="${MAX_LETTERS.TEXT}" autocomplete="off"` })}
    <div class="pair">${field('Day', 'day', { type: 'date', value: day, required: true })}${checkbox('all-day', 'All day', isWhole)}</div>
    <fieldset class="pair times" ${isWhole ? 'disabled' : ''}>${timeFields(event ?? {}, 'You can leave it empty')}</fieldset>
    ${repeatField(event?.task ?? {}, day)}
    ${yearField(event?.task ?? {})}
    ${categoryField(event ? event.category : categoryOf(at.filter))}
    ${noteField(note)}
    ${repeat ? `<div>${checkbox('only-one', 'Change only this one', false)}<p><small>Without it the name, the time, the category and the note change on all of them. A new day or another repeat counts from this one on. With a year all of them change.</small></p></div>` : ''}
    <footer>${event ? '<button type="button" class="btn" data-todo-do="delete">Delete</button>' : ''}<button class="btn primary">Save</button></footer></form>`);
  showYears(document.querySelector('.edit-todo'));
}

const challengeOf = (id) => data.todos().challenges().find(({ task }) => task.id === id);
/** `challenge` is undefined for a new one. */
function challengeSheet(challenge) {
  const task = challenge?.task ?? { repeat: REPEAT.DAY };
  const { text = '', note = '', time, link = '', first_video = CHALLENGE.USUAL_VIDEO, day = today() } = task;
  const number = (most) => `min="1" max="${most}" inputmode="numeric"`;
  openSheet(challenge ? 'Edit challenge' : 'New challenge', `<form class="edit-todo" data-todo-form="save-challenge" data-challenge="${challenge?.task.id ?? ''}">
    ${field('Name', 'text', { value: text, required: true, attrs: `maxlength="${MAX_LETTERS.TEXT}" placeholder="31 days of yoga" autocomplete="off"` })}
    <div class="pair trio">${field('Start', 'day', { type: 'date', value: day, required: true })}${field('Days', 'days', { type: 'number', value: challenge ? lengthOf(task) : CHALLENGE.USUAL_DAYS, required: true, attrs: number(CHALLENGE.MAX_DAYS) })}${field('Time', 'time', { type: 'time', value: time ?? '' })}</div>
    ${repeatField(task, day, CHALLENGE_REPEATS.map((repeat) => [repeat, REPEAT_LABEL[repeat]]))}
    ${field('Link', 'link', { value: link, attrs: `maxlength="${MAX_LETTERS.LINK}" inputmode="url" placeholder="youtube.com/playlist?list=…" autocomplete="off"` })}
    <fieldset class="pair first-video">${field('Day 1 is video', 'video', { type: 'number', value: first_video, required: true, attrs: number(CHALLENGE.MAX_VIDEO) })}<a class="link" target="_blank" rel="noopener noreferrer">Check day 1</a></fieldset>
    ${categoryField(challenge?.category)}
    ${noteField(note)}
    <footer>${challenge ? '<button type="button" class="btn" data-todo-do="delete-challenge">Delete</button>' : ''}<button class="btn primary">Save</button></footer></form>`);
  showFirstVideo(document.querySelector('[data-todo-form=save-challenge]'));
}
const playlists = new Map(); // the videos of the playlists that were in the form: id -> ids of videos, or an empty list until they are known
/** Shows the number of the first video when the link in the form is a playlist, and lets you look at that video. */
async function showFirstVideo(form) {
  const { link, video } = form.elements;
  const address = readLink(link.value);
  const part = form.querySelector('.first-video');
  const list = address && playlistOf(address);
  part.disabled = !list;
  if (!list) return;
  part.querySelector('a').href = linkOn({ link: address, first_video: Number(video.value) || CHALLENGE.USUAL_VIDEO, videos: playlists.get(list.id) }, 1);
  if (playlists.has(list.id)) return;
  playlists.set(list.id, []);
  const videos = await readPlaylist(list.id);
  if (!videos.length) return playlists.delete(list.id); // maybe there is internet the next time
  playlists.set(list.id, videos);
  if (form.isConnected) showFirstVideo(form);
}
const looked = new Set(); // the playlists that were read, each at most once a day: "id day"
/**
 * Finds the videos for the days of the challenges and saves them, so all devices have them. A playlist that has too few videos is read again
 * on the next day, because some get a new video every day. A row without `videos` is from a database that does not have the column yet.
 */
async function findVideos() {
  for (const { task } of data.todos().challenges()) {
    const list = task.link && playlistOf(task.link);
    const key = `${list?.id} ${today()}`;
    if (!list || !task.videos || task.until < today() || task.videos.length >= task.first_video - 1 + lengthOf(task) || looked.has(key)) continue;
    looked.add(key);
    const videos = await readPlaylist(list.id);
    const now = challengeOf(task.id)?.task; // it can have another link by now
    if (!videos.length) looked.delete(key);
    else if (now?.link === task.link && videos.join() !== now.videos.join()) await doing(data.saveAll(now, { videos }));
  }
}
/** Keeps the to-dos in step, and then finds the videos that are missing. */
const syncAll = () => data.sync().then(findVideos).catch(problem);
/** A link that was copied from a later video of a playlist says which one day 1 is. The first video does not count, because it is often an introduction. */
function takeIndex(form) {
  const address = readLink(form.elements.link.value);
  const index = address && playlistOf(address)?.index;
  if (index > 1) form.elements.video.value = index;
}

const deleteSheet = (item) => openSheet('Delete', `<p>“${esc(item.task.text)}” repeats. What do you want to delete?</p><footer data-id="${item.task.id}" data-day="${item.day}">
  <button class="btn" data-todo-do="delete-one">Only this day</button><button class="btn primary" data-todo-do="delete-later">This day and all later ones</button></footer>`);

let categoriesBack = ''; // the action that goes back from the categories, or empty when they were not opened from another sheet
const categoriesSheet = () => openSheet('Categories', `<ul class="category-list">${data.todos().categories.map((one) => (isFixed(one) ? `<li class="fixed" title="Always there">${ownViews.badge(one)}${esc(one.name)}${ownViews.categoryIcon(ICON.STAR, 'star')}</li>` : `<li><button data-todo-do="edit-category" data-category="${one.id}">${ownViews.badge(one)}${esc(one.name)}</button></li>`)).join('')}</ul>
  ${data.todos().categories.some((one) => !isFixed(one)) ? '<p><small>Press a category to change its name, color or icon, or to delete it.</small></p>' : ''}
  <footer><button class="btn primary" data-todo-do="edit-category">New category</button></footer>`, categoriesBack);

/** One color of the row. When it is chosen, pressing it again opens the color picker to change it. */
const swatch = (color, isChosen) => `<label class="swatch" style="--tint: ${color}"><input type="radio" name="color" value="${color}" ${isChosen ? 'checked' : ''} aria-label="${color}"><input type="color" value="${color}" data-todo-pick="edit" aria-label="Change this color" title="Change this color">${ownViews.icon('pencil')}<button type="button" data-todo-do="remove-color" aria-label="Remove the color ${color}">${ownViews.icon('cross')}</button></label>`;
const REMOVE_COLORS = 'Remove colors';
const FIRST_COLOR = '#7a6fd0'; // where the color picker starts when you have no colors yet
/** Shows a cross on each color, or takes the crosses away again. */
function showCrosses(field, isOn) {
  field.classList.toggle('is-removing', isOn);
  field.querySelector('[data-todo-do=remove-colors]').textContent = isOn ? 'Done' : REMOVE_COLORS;
}
/** Your colors in a row, and a plus that opens the color picker. `chosen` is null for a new category. */
function colorField(chosen) {
  const colors = data.pickedColors();
  return `<fieldset class="colors"><legend>Color <span class="star" aria-hidden="true">*</span></legend><div>${colors.map((color) => swatch(color, color === chosen)).join('')}<label class="plus" title="Another color"><input type="color" value="${chosen ?? colors[0] ?? FIRST_COLOR}" data-todo-pick="add" aria-label="Another color"></label></div><p><small>Press the chosen color again to change it.</small> <button type="button" class="link" data-todo-do="remove-colors">${REMOVE_COLORS}</button></p></fieldset>`;
}
/** Shows the color of the picker in the row. Nothing is kept until the form is saved. */
const showPicked = {
  /** A new color, which is chosen at once. */
  add(picker) {
    const plus = picker.closest('.plus');
    plus.parentElement.querySelector('.is-new')?.remove();
    plus.insertAdjacentHTML('beforebegin', swatch(picker.value, true));
    plus.previousElementSibling.classList.add('is-new');
  },
  /** Another color in the place of the chosen one. */
  edit(picker) {
    const own = picker.closest('.swatch');
    const choice = own.querySelector('[name=color]');
    if (!own.matches('.is-new')) own.dataset.from ??= choice.value;
    choice.value = picker.value;
    choice.setAttribute('aria-label', picker.value);
    own.style.setProperty('--tint', picker.value);
  },
};
/** The colors that were changed in the row of a form: old color -> new color. */
const editedColors = (form) => new Map([...form.querySelectorAll('.swatch[data-from]')].map((own) => [own.dataset.from, own.querySelector('[name=color]').value]));
/** The chosen color. Without a choice a category keeps the one it has, and a new one gets the color of its name. */
function chosenColor(values, category, name) {
  const color = values.get('color') ?? (category ? colorOf(category) : ownColor(name));
  if (!color) throw new Error('Choose a color first. The plus opens all colors.');
  return color;
}
/** The icons for a category in a row. In a new one none is chosen yet. */
const iconField = (chosen) => `<fieldset class="icons"><legend>Icon</legend><div>${Object.values(ICON).map((name) => `<label title="${name}"><input type="radio" name="icon" value="${name}" ${name === chosen ? 'checked' : ''} aria-label="${name}">${ownViews.categoryIcon(name)}</label>`).join('')}</div>${chosen ? '' : '<p><small>Popular names, like Birthday, Health or Work, get an icon and a color when you choose none.</small></p>'}</fieldset>`;
const categoryOf = (id) => data.todos().categories.find((one) => one.id === id);
function categorySheet(category) {
  openSheet(category ? 'Edit category' : 'New category', `<form data-todo-form="save-category" data-category="${category?.id ?? ''}">${field('Name', 'name', { value: category?.name ?? '', required: true, attrs: `maxlength="${MAX_LETTERS.CATEGORY}" autocomplete="off"` })}
    ${colorField(category ? colorOf(category) : null)}
    ${iconField(category ? iconOf(category) : null)}
    <footer>${category ? '<button type="button" class="btn" data-todo-do="delete-category">Delete</button>' : ''}<button class="btn primary">Save</button></footer></form>`);
}

// ---------- what buttons do ----------

const actions = {
  edit(el) {
    const item = itemOf(el);
    if (item) (isChallenge(item.task) ? challengeSheet(challengeOf(item.task.id)) : editSheet(item));
  },
  'edit-challenge': ({ dataset }) => challengeSheet(challengeOf(dataset.challenge)),
  'open-challenge'({ dataset }) { openSheet('Finished', `<div data-todo="${VIEW.CHALLENGE}" data-challenge="${dataset.challenge}"></div>`); draw(); },
  async 'delete-challenge'(el) {
    const challenge = challengeOf(el.closest('form').dataset.challenge);
    if (!challenge) throw new Error('This challenge was deleted on another device.');
    if (!await ask(`Delete the challenge “${challenge.task.text}” with all of its days?`, 'Delete', 'Keep it')) return;
    closeSheet();
    await doing(data.removeChallenge(challenge.task));
  },
  'new-event': ({ dataset }) => eventSheet(null, dataset.day),
  'edit-event': (el) => { const event = itemOf(el); if (event) eventSheet(event, event.day); },
  toggle(el) { const item = itemOf(el); closeSheet(); return tick(item, !item.isDone); },
  async delete(el) {
    const item = itemOf(el);
    if (item.task.repeat) return deleteSheet(item);
    if (!await ask(`Delete “${item.task.text}”?`, 'Delete', 'Keep it')) return;
    closeSheet();
    await doing(data.remove(item, false));
  },
  'delete-one'(el) { const item = itemOf(el); closeSheet(); return doing(data.remove(item, false)); },
  'delete-later'(el) { const item = itemOf(el); closeSheet(); return doing(data.remove(item, true)); },
  pick({ dataset }) { look({ day: dataset.day }); draw(); },
  'to-today'() { at.chosen = null; at.month = monthKey(today()); draw(); },
  'step-day'({ dataset }) { look({ day: addDays(at.day, Number(dataset.step)) }); draw(); },
  'step-week'({ dataset }) { look({ day: addDays(at.day, 7 * dataset.step) }); draw(); },
  'step-month'({ dataset }) { at.month = addMonths(at.month, Number(dataset.step)); draw(); },
  'step-period'({ dataset }) { at.anchor = stepPeriod(at.period, at.anchor, Number(dataset.step)); draw(); },
  period({ dataset }) { at.period = dataset.period; at.anchor = today(); draw(); },
  'move-day': ({ dataset }) => doing(moveToToday(data.todos().on(dataset.day).filter((item) => isShown(item) && !item.isDone && !item.task.repeat))),
  'move-left': ({ dataset }) => doing(moveToToday(left(dataset.before))),
  'move-goals'(el) {
    const { goal, from } = el.closest('[data-goal]').dataset;
    const ids = el.dataset.ids.split(' ');
    return doing(Promise.all(data.todos().goalsBefore(goal, from).filter(({ task }) => ids.includes(task.id)).map((item) => data.moveGoal(item, from))));
  },
  'show-left'({ dataset }) { openSheet('Left from before', `<div data-todo="left" data-before="${dataset.before}"></div>`); draw(); },
  categories({ dataset }) { categoriesBack = dataset.back ?? ''; categoriesSheet(); },
  'edit-category': ({ dataset }) => categorySheet(categoryOf(dataset.category)),
  'remove-colors'(el) { const field = el.closest('.colors'); showCrosses(field, !field.matches('.is-removing')); },
  async 'remove-color'(el) {
    const [field, own] = [el.closest('.colors'), el.closest('.swatch')];
    own.remove();
    if (!field.querySelector('.swatch')) showCrosses(field, false);
    if (!own.matches('.is-new')) await data.removeColor(own.dataset.from ?? own.querySelector('[name=color]').value);
  },
  async 'delete-category'(el) {
    const category = categoryOf(el.closest('form').dataset.category);
    if (!await ask(`Delete the category “${category.name}”? Its to-dos stay.`, 'Delete', 'Keep it')) return;
    await doing(data.removeCategory(category));
    categoriesSheet();
  },
};

export const clean = (text) => text.normalize('NFC').trim();
const forms = {
  async add(values, form) {
    const text = clean(values.get('text'));
    if (!text) return;
    form.reset();
    const { day, block, goal, from } = form.dataset;
    const isFiltered = block === undefined && ![FILTER.ALL, FILTER.NONE].includes(at.filter);
    await doing(data.add(text, day || null, isFiltered ? at.filter : null, block || null, goal ? { goal, goal_from: from } : NO_GOAL));
  },
  async save(values, form) {
    const item = itemOf(form);
    if (!item) throw new Error('This to-do was deleted or moved on another device.');
    const [text, day] = [clean(values.get('text')), values.get('day') || null];
    const repeating = chosenRepeat(values);
    if (!text) throw new Error('Write what there is to do first.');
    if (repeating.repeat && !day) throw new Error('A to-do that repeats needs a day to start on.');
    const category = await chosenCategory(values, form);
    const block = values.has('block') ? { block_id: values.get('block') || null } : {};
    const row = { text, note: clean(values.get('note')), time: values.get('time') || null, category_id: category, ...block, ...chosenGoal(values, item), day, ...repeating };
    closeSheet();
    if (!isSameRepeat(item.task, row)) sayFirstDay(row);
    await doing(data.save(item, row));
  },
  async 'save-event'(values, form) {
    const { id, day: oldDay } = form.dataset;
    const event = id ? data.todos().find(id, oldDay) : null;
    if (id && !event) throw new Error('This event was deleted or moved on another device.');
    const [text, day] = [clean(values.get('text')), values.get('day')];
    if (!text) throw new Error('Write a name first.');
    const times = values.has('all-day') ? { time: null, minutes: null } : chosenTimes(values);
    const isOnlyOne = values.has('only-one');
    const repeating = chosenRepeat(values);
    const year = isOnlyOne ? null : chosenYear(values, repeating.repeat);
    const isEachYear = !isOnlyOne && repeating.repeat === REPEAT.YEAR && !repeating.every;
    const row = { text, note: clean(values.get('note')), day: year ? yearlyFrom(day, year) : day, ...repeating, ...times, is_event: true, no_year: isEachYear && !year, category_id: await chosenCategory(values, form) };
    closeSheet();
    if (!isOnlyOne) sayFirstDay(row);
    if (!event) return doing(data.addTask(row));
    if (year && event.task.repeat) return doing(data.saveAll(event.task, row));
    await doing(isOnlyOne ? data.saveOnly(event, row) : data.save(event, row, true));
  },
  async 'save-challenge'(values, form) {
    const { challenge: id } = form.dataset;
    const challenge = challengeOf(id);
    if (id && !challenge) throw new Error('This challenge was deleted on another device.');
    const [text, day, days, typed] = [clean(values.get('text')), values.get('day'), Number(values.get('days')), values.get('link').trim()];
    if (!text) throw new Error('Write a name first.');
    const link = typed ? readLink(typed) : '';
    if (link === null) throw new Error('The link has to look like youtube.com/playlist?list=…');
    const repeating = chosenRepeat(values);
    const first = firstDayOf({ day, ...repeating });
    const until = lastDayOf({ day: first, ...repeating }, days);
    if (!until) throw new Error('This challenge would take more than 10 years. Choose fewer days.');
    const row = {
      text, note: clean(values.get('note')), time: values.get('time') || null, link, first_video: Number(values.get('video') ?? CHALLENGE.USUAL_VIDEO),
      day: first, until, ...repeating, is_challenge: true, category_id: await chosenCategory(values, form),
    };
    closeSheet();
    sayFirstDay({ day, ...repeating });
    if (challenge?.task.videos && challenge.task.link !== link) row.videos = [];
    await doing(challenge ? data.saveAll(challenge.task, row) : data.addTask(row));
    syncAll();
  },
  async 'save-category'(values, form) {
    const name = clean(values.get('name'));
    if (!name) throw new Error('Write a name first.');
    const category = categoryOf(form.dataset.category);
    const look = { name, color: chosenColor(values, category, name), icon: values.get('icon') };
    await doing(category ? data.saveCategory(category, look, editedColors(form)) : data.addCategory(look, editedColors(form)));
    categoriesSheet();
  },
};

// ---------- dragging ----------

const START_PX = 6; // a mouse that moves less than this is a click
const HOLD_MS = 350; // how long a finger rests on a to-do before it can be dragged
let drag = null; // { row, source, x, y, isTouch, isMoving, timer }. `source` is the list it comes from
let isAfterDrag = false; // the click that follows a drag must not open the to-do

function startDrag(e) {
  const row = e.target.closest('.todos > li[data-id]');
  if (!row || e.button !== 0 || !e.isPrimary || e.target.closest('.box, .day-link') || row.closest('dialog')) return;
  drag = { row, source: row.closest('[data-drop]'), x: e.clientX, y: e.clientY, isTouch: e.pointerType !== 'mouse', isMoving: false };
  if (drag.isTouch) drag.timer = setTimeout(lift, HOLD_MS);
}
function lift() {
  drag.isMoving = true;
  drag.row.classList.add('lifted');
  document.body.classList.add('dragging');
}
function moveDrag(e) {
  if (!drag.isMoving) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < START_PX) return;
    if (drag.isTouch) return endDrag(false); // the finger scrolls
    lift();
  }
  const under = document.elementFromPoint(e.clientX, e.clientY);
  const target = under?.closest('[data-drop]');
  document.querySelector('.drop-here')?.classList.remove('drop-here');
  drag.target = target;
  if (!target) return;
  target.classList.add('drop-here');
  const list = target.querySelector('.todos');
  if (!list) return; // a day of the week strip or of the month
  const other = under.closest('.todos > li');
  if (!other) { if (drag.row.parentElement !== list) list.append(drag.row); return; }
  const { top, height } = other.getBoundingClientRect();
  other[e.clientY < top + height / 2 ? 'before' : 'after'](drag.row);
}
/**
 * Puts a to-do into the goals of a week or month. It keeps its day, so it is on the day and in the goals.
 * A goal that is dragged from its day back to the goals loses the day.
 */
async function dropOnGoals(item, source, { goal, from }, above, below) {
  if (item.task.repeat) { draw(); return toast('A to-do that repeats cannot be a goal.'); }
  const isBack = item.task.goal === goal && item.task.goal_from === from && !source?.dataset.goal;
  const day = isBack ? null : item.day;
  await doing(data.place(item, day, above, below, day ? undefined : null, { goal, goal_from: from }));
}
/** The to-do above or below a row. A goal with a day can be in the list already: its own row does not count. */
function neighbor(row, way) {
  let el = row[way];
  while (el && el.dataset.id === row.dataset.id) el = el[way];
  return el ? itemOf(el) : null;
}
/** Puts the to-do where it was dropped, or back when `isKept` is false. */
async function endDrag(isKept) {
  const { row, source, target, isMoving, timer } = drag;
  clearTimeout(timer);
  drag = null;
  if (!isMoving) return;
  isAfterDrag = true;
  setTimeout(() => { isAfterDrag = false; });
  document.body.classList.remove('dragging');
  document.querySelector('.drop-here')?.classList.remove('drop-here');
  const item = itemOf(row);
  const day = target?.dataset.drop || null;
  const isInList = target?.contains(row);
  const [above, below] = ['previousElementSibling', 'nextElementSibling'].map((way) => (isInList ? neighbor(row, way) : null));
  document.querySelectorAll('[data-todo]').forEach((host) => drawn.delete(host)); // the rows were moved by hand
  if (!isKept || !target || !item) return draw();
  if (target.dataset.goal) return dropOnGoals(item, source, target.dataset, above, below);
  if (!isInList && day === item.day) return draw();
  if (isChallenge(item.task) && day !== item.day) { draw(); return toast('A challenge stays on its days.'); }
  const block = target.dataset.block === undefined ? undefined : target.dataset.block || null;
  await doing(isInList ? data.place(item, day, above, below, block) : data.moveTo(item, day, block));
}

// ---------- starting ----------

let problem = console.error;

function listen() {
  document.addEventListener('click', (e) => {
    if (isAfterDrag) { e.preventDefault(); e.stopPropagation(); return; }
    const button = e.target.closest('[data-todo-do]');
    if (button) Promise.resolve(actions[button.dataset.todoDo](button)).catch(problem);
  }, true);
  document.addEventListener('submit', async (e) => {
    const name = e.target.dataset.todoForm;
    if (!name) return;
    e.preventDefault();
    try { await forms[name](new FormData(e.target), e.target, e.submitter); } catch (err) { problem(err); }
  });
  document.addEventListener('change', (e) => {
    const { target } = e;
    if (target.matches('[data-todo-tick]')) {
      const item = itemOf(target);
      if (!item) return draw();
      tick(item, target.checked).catch(problem);
    }
    if (target.name === 'all-day') target.form.querySelector('.times').disabled = target.checked;
    if (target.name in BOX_OF) target.closest('[data-follows]')?.removeAttribute('data-follows');
    if (target.matches('.edit-todo [name=day]') && isDay(target.value)) {
      for (const box of target.form.querySelectorAll('[data-follows] input')) box.checked = Number(box.value) === BOX_OF[box.name](target.value);
    }
    if (target.dataset.todoChange === 'hide-blocks') {
      at.areBlocksHidden = target.checked;
      keptHidden.save(target.checked);
      draw();
    }
    if (target.dataset.todoChange === 'filter') {
      if (target.value === 'edit') { target.value = at.filter; categoriesBack = ''; return categoriesSheet(); }
      at.filter = target.value;
      draw();
    }
  });
  document.addEventListener('input', ({ target }) => {
    if (target.dataset.todoPick) showPicked[target.dataset.todoPick](target);
    if (target.form?.elements.year) showYears(target.form);
    if (target.name === 'link') takeIndex(target.form);
    if (target.form?.elements.link) showFirstVideo(target.form);
  });
  document.addEventListener('pointerdown', startDrag);
  document.addEventListener('pointermove', (e) => { if (drag) moveDrag(e); });
  document.addEventListener('pointerup', () => { if (drag) endDrag(true).catch(problem); });
  document.addEventListener('pointercancel', () => { if (drag) endDrag(false).catch(problem); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drag) endDrag(false).catch(problem); });
  document.addEventListener('touchmove', (e) => { if (drag?.isMoving) e.preventDefault(); }, { passive: false }); // the page must not scroll under a to-do that you drag
  document.addEventListener('contextmenu', (e) => { if (drag?.isTouch) e.preventDefault(); });
  PHONE.addEventListener('change', draw);
  const refresh = () => { if (!document.hidden) { draw(); syncAll(); } };
  setInterval(refresh, SYNC_MS);
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('online', refresh);
}

/**
 * Opens the to-dos and keeps them in step. `client` is the signed-in database and `name` the name of the copies on this device.
 * `links`, `switcher` and `hasBlocks` are explained at `at`, `more` adds { views, actions, forms, settled } that only one app has, `changed` runs after something new came, and `report` shows a problem.
 */
export async function start({ client, name, links = [], switcher = () => '', hasBlocks = false, more = {}, changed = () => {}, report }) {
  problem = report;
  Object.assign(at, { links, switcher, hasBlocks });
  Object.assign(views, more.views);
  Object.assign(actions, more.actions);
  Object.assign(forms, more.forms);
  if (more.settled) at.settled = more.settled;
  data.reportTo(report);
  await data.open({ client, name, changed() { draw(); changed(); } });
  listen();
  syncAll();
}

/** Asks before this device forgets to-dos that are not sent yet, and removes them. Returns false when you want to keep them. */
export async function leave() {
  await data.sync().catch(() => {});
  const count = data.countWaiting();
  if (count && !await ask(`${plural(count, 'change')} of your to-dos ${count === 1 ? 'is' : 'are'} not in the database yet and will be lost.`, 'Go on')) return false;
  await data.forget();
  return true;
}
