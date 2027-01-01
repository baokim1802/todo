// The screens of the to-dos as HTML. todo-ui.js puts them on the page and does what their buttons say.
import { SHORT_DAY, addDays, daysInMonth, monthKey, monthName, showDay, sinceMonday, today, weekOf, yearOf } from './dates.js';
import { empty, esc, plural } from './parts.js';
import * as data from './todo-data.js';
import { toMinutes } from './todo-list.js';
import { FILTER, MAX_LETTERS, PERIOD } from './todo-rules.js';
import { daysInARow, statsOf } from './todo-stats.js';

const MAX_SNACKS = 8; // more would not fit beside a title
const FEW_SNACKS = 3; // on a day of the month or the week on a phone
const WEEK_SNACKS = 5;
const MAX_LINES = 6; // to-dos and time blocks in one day of the month, more than fit. The last one fades out
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_AND_MONTH = { month: 'short', day: 'numeric' };

const ICON = {
  back: 'M10 2 4 8l6 6', next: 'm6 2 6 6-6 6',
  again: 'M3 7a5 5 0 0 1 9-2.500M13 9a5 5 0 0 1-9 2.500M12.500 1.500v3h-3M3.500 14.500v-3h3',
  pencil: 'M3 13l.8-3.200L10.500 3l2.500 2.500-6.800 6.700z',
  cross: 'M4 4l8 8M12 4l-8 8',
  note: 'M3 2.500h10v11h-10zM5.500 6h5M5.500 9h3.500',
};
export const icon = (name, cls = '') => `<svg class="${cls}" viewBox="0 0 16 16" aria-hidden="true"><path d="${ICON[name]}"/></svg>`;
export const step = (way, action, label) => `<button class="arrow" data-todo-do="${action}" data-step="${way === 'back' ? -1 : 1}" aria-label="${label}" title="${label}">${icon(way)}</button>`;

// Each screen gets `at`: { day, month, filter, period, anchor, isPhone, popped, links, switcher, hasBlocks, isTodosOnly }. todo-ui.js explains them.

// ---------- small parts ----------

/** Keeps the to-dos that the filter shows. */
const shown = (items, { filter }) => (filter === FILTER.ALL ? items : items.filter((item) => (item.category?.id ?? FILTER.NONE) === filter));

/** The time blocks of a day that the filters show. */
const blocksOn = (day, at) => (at.hasBlocks && !at.isTodosOnly ? shown(data.todos().blocks(day), at) : []);
/** A small bar for each time block, where there is no room for more. */
const blockMarks = (blocks) => (blocks.length ? `<span class="block-marks">${blocks.slice(0, FEW_SNACKS).map((block) => `<i class="${tint(block.category)}"></i>`).join('')}</span>` : '');

/** One small snack for each to-do. It gets its color when the to-do is done. */
const snacks = (items, max) => `<span class="snacks" role="img" aria-label="${items.filter((item) => item.isDone).length} of ${items.length} done">${items.slice(0, max).map((item) => `<i class="${item.isDone ? 'got' : ''}"></i>`).join('')}</span>`;

/** The class for the color of a category, like "tint-3f7fbf". todo-ui.js makes the rule for it. */
export const tint = (category) => (category ? `tint-${category.color.replace('#', '')}` : '');
export const keyOf = ({ task, day }) => `${task.id}:${day ?? ''}`;

const CLOCK = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
/** Minutes since midnight as text: 930 -> "3:30 PM" */
export const showTime = (minutes) => CLOCK.format(Date.UTC(2000, 0, 1, 0, minutes));
/** The time of a block: "3:30 – 5:00 PM" */
export function hours({ start, end }) {
  if (start === end) return showTime(start);
  const [from, to] = [showTime(start), showTime(end)];
  return `${from.slice(-2) === to.slice(-2) ? from.slice(0, -3) : from} – ${to}`;
}

/** The box that ticks a to-do or a block. */
export const tickBox = (item, at) => `<label class="box ${tint(item.category)}" title="${item.category ? esc(item.category.name) : ''}"><input type="checkbox" data-todo-tick data-key="tick:${keyOf(item)}" aria-label="${esc(item.task.text)}" ${item.isDone ? 'checked' : ''}><span class="tick ${at.popped === keyOf(item) ? 'pop' : ''}"></span></label>`;

/** The small signs of something that repeats or has a note. */
const marksOf = (task) => `${task.repeat ? icon('again', 'mark') : ''}${task.note ? icon('note', 'mark') : ''}`;

/** One to-do: the box to tick, and its words, which open it. `at.popped` is the one that was ticked just now. `after` is HTML for the end of the line. */
export function row(item, at, { withDay = false, withCategory = false, after = '', cls = '' } = {}) {
  const { task, day, isDone, category } = item;
  const about = [withDay ? showDay(day, yearOf(day) === yearOf(today()) ? { weekday: 'short', ...DAY_AND_MONTH } : SHORT_DAY) : '', task.time ? showTime(toMinutes(task.time)) : ''].filter(Boolean).join(', ');
  const marks = marksOf(task);
  return `<li class="${isDone ? 'done' : ''} ${about ? 'timed' : ''} ${cls}" data-id="${task.id}" data-day="${day ?? ''}">
    ${tickBox(item, at)}
    <button class="what" data-todo-do="edit" data-key="edit:${keyOf(item)}">${esc(task.text)}${withCategory && category ? `<small class="tag ${tint(category)}">${esc(category.name)}</small>` : ''}</button>
    ${about || marks ? `<small class="when">${about}${marks}</small>` : ''}${after}</li>`;
}
const rows = (items, at, options) => `<ul class="todos">${items.map((item) => row(item, at, options)).join('')}</ul>`;

/** With a `block`, which can be empty, the to-do goes into this block or into none, and the filter does not count. */
const place = (day, block) => `data-day="${day ?? ''}" ${block === undefined ? '' : `data-block="${block}"`}`;
export const addForm = (day, label = 'Add a to-do', block = undefined) => `<form class="add" data-todo-form="add" ${place(day, block)}><input name="text" data-key="add:${day ?? ''}:${block ?? ''}" placeholder="${label}" aria-label="${label}" maxlength="${MAX_LETTERS.TEXT}" autocomplete="off" enterkeyhint="done"></form>`;
const isAllDone = (items) => items.length > 0 && items.every((item) => item.isDone);
const CHEER = '<p class="cheer">All done. Time for a snack!</p>';

/** "Today", "Yesterday" or "Tomorrow", or `other` for another day. */
function nameOf(day, other) {
  const now = today();
  return { [now]: 'Today', [addDays(now, -1)]: 'Yesterday', [addDays(now, 1)]: 'Tomorrow' }[day] ?? other;
}

/** The choice of a category, or a button to make the first one. */
function filterField(at) {
  const { categories } = data.todos();
  if (!categories.length) return '<button class="btn" data-todo-do="categories">Categories</button>';
  const option = (value, name) => `<option value="${value}" ${value === at.filter ? 'selected' : ''}>${name}</option>`;
  return `<select data-todo-change="filter" aria-label="Category">${option(FILTER.ALL, 'All categories')}${categories.map((one) => option(one.id, esc(one.name))).join('')}${option(FILTER.NONE, 'No category')}<option value="edit">Edit categories…</option></select>`;
}
/** The button that hides the time blocks. */
const todosOnly = (at) => (at.hasBlocks ? `<label class="chip"><input type="checkbox" data-todo-change="todos-only" data-key="todos-only" ${at.isTodosOnly ? 'checked' : ''}>To-dos only</label>` : '');
const links = (at) => at.links.map(([href, name]) => `<a class="btn" href="${href}">${name}</a>`).join('');

/** Says how many to-dos are left from before a day. */
export function leftNotice(items, before) {
  if (!items.length) return '';
  return `<p class="notice left"><span>${plural(items.length, 'to-do')} from before ${items.length === 1 ? 'is' : 'are'} not done yet.</span><button class="link" data-todo-do="move-left" data-before="${before}">Move ${items.length === 1 ? 'it' : 'them'} to today</button><button class="link" data-todo-do="show-left" data-before="${before}">Look at ${items.length === 1 ? 'it' : 'them'}</button></p>`;
}

/** The seven days of a week as buttons. */
const strip = (day, chosen, at, max) => `<nav class="strip" aria-label="Days">${weekOf(day).map((one) => `<button data-todo-do="pick" data-day="${one}" data-drop="${one}" class="${one === today() ? 'today' : ''}" ${one === chosen ? 'aria-current="date"' : ''} aria-label="${showDay(one)}"><small>${showDay(one, { weekday: 'short' })}</small><b>${Number(one.slice(8))}</b>${snacks(shown(data.todos().on(one), at), max)}${at.isPhone ? blockMarks(blocksOn(one, at)) : ''}</button>`).join('')}</nav>`;

// ---------- the day before, the day, and the day after ----------

/** The three notes beside a page of the diary. The filter does not count here, because it cannot be seen. */
export function three(at, { day }) {
  const now = today();
  const note = (one) => {
    const items = data.todos().on(one);
    const hasLeft = one < now && items.some((item) => !item.isDone && !item.task.repeat);
    return `<section class="note ${one === day ? 'now' : ''} ${isAllDone(items) ? 'all-done' : ''}" data-drop="${one}"><header><h3>${nameOf(one, showDay(one, { weekday: 'long' }))}</h3><small>${showDay(one, { weekday: 'short', ...DAY_AND_MONTH })}</small>${one === day ? '' : snacks(items, MAX_SNACKS)}</header>
      ${rows(items, at)}${hasLeft ? `<button class="link" data-todo-do="move-day" data-day="${one}">Move what is left to today</button>` : ''}${one < now ? '' : addForm(one)}${one === day && isAllDone(items) ? CHEER : ''}</section>`;
  };
  return `<aside class="three" aria-label="To-dos" data-keep="three">${[-1, 0, 1].map((step) => note(addDays(day, step))).join('')}</aside>`;
}

// ---------- the week ----------

function weekTitle(days) {
  const [from, to] = [days[0], days.at(-1)];
  const isSameMonth = monthKey(from) === monthKey(to);
  return `${showDay(from, { month: 'long', day: 'numeric' })} – ${showDay(to, isSameMonth ? { day: 'numeric' } : { month: 'long', day: 'numeric' })}`;
}

/** A computer shows the seven days on top and the note of each day below it. */
function wideWeek(at) {
  const now = today();
  const days = weekOf(at.day);
  const isThisWeek = days.includes(now);
  const note = (day) => {
    const items = shown(data.todos().on(day), at);
    const hasLeft = day < now && items.some((item) => !item.isDone && !item.task.repeat);
    return `<section class="note ${day === now ? 'now' : ''} ${isAllDone(items) ? 'all-done' : ''}" data-drop="${day}" aria-label="${showDay(day)}"><div class="lists" data-keep="${day}">${blockLines(blocksOn(day, at), at)}${rows(items, at)}</div>${hasLeft ? `<button class="link" data-todo-do="move-day" data-day="${day}">Move to today</button>` : ''}${day < now ? '' : addForm(day)}</section>`;
  };
  return `<div class="page seven"><div class="top"><h1>${weekTitle(days)}</h1>${filterField(at)}${todosOnly(at)}${links(at)}${isThisWeek ? '' : '<button class="btn" data-todo-do="to-today">This week</button>'}${step('back', 'step-week', 'The week before')}${step('next', 'step-week', 'The week after')}</div>
    ${isThisWeek ? leftNotice(shown(data.todos().leftBefore(days[0]), at), days[0]) : ''}${strip(at.day, now, at, WEEK_SNACKS)}<div class="days">${days.map(note).join('')}</div></div>`;
}

/** A phone shows one day, with the week on top. */
function oneDay(at) {
  const now = today();
  const { day } = at;
  const items = shown(data.todos().on(day), at);
  const left = day === now ? shown(data.todos().leftBefore(now), at) : [];
  const next = addDays(day, 1);
  return `<div class="page one-day"><div class="top"><h1>${showDay(day, { weekday: 'short', month: 'long', day: 'numeric' })}</h1>${day === now ? '' : '<button class="link" data-todo-do="to-today">Today</button>'}${step('back', 'step-week', 'The week before')}${step('next', 'step-week', 'The week after')}</div>
    <div class="tools-row">${filterField(at)}${todosOnly(at)}${links(at)}</div>${strip(day, day, at, FEW_SNACKS)}
    ${daySheet(day, items, at, blocksOn(day, at))}
    ${left.length ? `<section class="note"><header><h3>Left from before</h3></header>${rows(left, at, { withDay: true })}<button class="link" data-todo-do="move-left" data-before="${now}">Move all to today</button></section>` : ''}
    <section class="note" data-drop="${next}"><header><h3>${nameOf(next, showDay(next, { weekday: 'long' }))}</h3><small>${showDay(next, { weekday: 'short', ...DAY_AND_MONTH })}</small></header>${blockLines(blocksOn(next, at), at)}${rows(shown(data.todos().on(next), at), at)}${addForm(next)}</section>
    ${quick(day, 'Add a to-do')}</div>`;
}
/** The field at the bottom of a phone, always in reach. */
export const quick = (day, label, block = undefined) => `<form class="quick" data-todo-form="add" ${place(day, block)}><input name="text" data-key="quick" placeholder="${label}" aria-label="${label}" maxlength="${MAX_LETTERS.TEXT}" autocomplete="off" enterkeyhint="done"><button class="btn primary">Add</button></form>`;

/** The time blocks of a day as lines: the box to tick, the name, which opens the block, and the time. */
const blockLines = (blocks, at) => (blocks.length ? `<ul class="day-blocks">${blocks.map((block) => `<li class="${block.isDone ? 'done' : ''} ${tint(block.category)}" data-id="${block.task.id}" data-day="${block.day}">${tickBox(block, at)}<button class="what" data-todo-do="edit-block" data-key="edit:${keyOf(block)}">${esc(block.task.text)}<small>${hours(block)}${marksOf(block.task)}</small></button></li>`).join('')}</ul>` : '');

/** The large sheet with the to-dos of one day, and its time blocks above them. */
const daySheet = (day, items, at, blocks = []) => `<section class="day-sheet ${isAllDone(items) ? 'all-done' : ''}" data-drop="${day}"><header><h2>${nameOf(day, showDay(day, { weekday: 'long' }))}</h2>${snacks(items, MAX_SNACKS)}</header>${blockLines(blocks, at)}${rows(items, at, { withCategory: true })}${addForm(day)}${isAllDone(items) ? CHEER : ''}</section>`;

export const week = (at) => (at.isPhone ? oneDay(at) : wideWeek(at));

// ---------- the month ----------

export function month(at) {
  const key = at.month;
  const [year, number] = key.split('-').map(Number);
  const entry = (item, words, cls = '') => `<span class="entry ${cls} ${item.isDone ? 'done' : ''} ${tint(item.category)}"><i></i><span>${words}</span></span>`;
  const cell = (day) => {
    const items = shown(data.todos().on(day), at);
    const blocks = blocksOn(day, at);
    const isDone = items.filter((item) => item.isDone).length;
    const lines = at.isPhone ? `${snacks(items, FEW_SNACKS)}${blockMarks(blocks)}` : `${items.length ? `<small>${isDone}/${items.length}</small>` : ''}<span class="entries">${[...items.map((item) => entry(item, esc(item.task.text))), ...blocks.map((block) => entry(block, `${showTime(block.start).replace(':00', '')} ${esc(block.task.text)}`, 'block'))].slice(0, MAX_LINES).join('')}</span>`;
    return `<button class="cell ${day === today() ? 'today' : ''}" data-todo-do="pick" data-day="${day}" data-drop="${day}" ${day === at.day ? 'aria-current="date"' : ''} aria-label="${showDay(day)}, ${plural(items.length, 'to-do')}${blocks.length ? `, ${plural(blocks.length, 'time block')}` : ''}"><b>${Number(day.slice(8))}</b>${lines}</button>`;
  };
  const days = Array.from({ length: daysInMonth(year, number) }, (_, i) => `${key}-${String(i + 1).padStart(2, '0')}`);
  return `<div class="page month-page"><div class="month-side"><div class="top"><h1>${monthName(number)} ${year}</h1>${at.switcher(key)}${filterField(at)}${todosOnly(at)}${key === monthKey(today()) ? '' : '<button class="btn" data-todo-do="to-today">Today</button>'}${step('back', 'step-month', 'The month before')}${step('next', 'step-month', 'The month after')}</div>
    <div class="week-names">${weekOf(today()).map((day) => `<small>${showDay(day, { weekday: 'short' })}</small>`).join('')}</div><div class="cells">${'<i></i>'.repeat(sinceMonday(days[0]))}${days.map(cell).join('')}</div></div>
    <div class="day-side"><p class="day-name">${showDay(at.day)}</p>${daySheet(at.day, shown(data.todos().on(at.day), at), at, blocksOn(at.day, at))}</div></div>`;
}

// ---------- someday ----------

export function someday(at) {
  const all = shown(data.todos().someday(), at);
  const isOld = (item) => item.isDone && item.task.done_on < today();
  const old = all.filter(isOld).sort((a, b) => b.task.done_on.localeCompare(a.task.done_on));
  const now = all.filter((item) => !isOld(item));
  return `<div class="page someday-page"><div class="top"><h1>Someday</h1>${filterField(at)}</div><p>For things without a day. Open one to give it a day.</p>
    <section class="day-sheet" data-drop="">${rows(now, at, { withCategory: true })}${addForm(null)}</section>
    ${old.length ? `<details><summary>Done before <small>${old.length}</small></summary><section class="note">${rows(old, at)}</section></details>` : ''}
    ${at.isPhone ? quick(null, 'Add something for someday') : ''}</div>`;
}

/** The to-dos that are left from before a day, in a pop-up. */
export const left = (at, { before }) => rows(shown(data.todos().leftBefore(before), at), at, { withDay: true, withCategory: true });

// ---------- statistics ----------

const PERIOD_NAME = { [PERIOD.WEEK]: 'Week', [PERIOD.MONTH]: 'Month', [PERIOD.YEAR]: 'Year', [PERIOD.ALL]: 'All' };
const periodTitle = (period, day) => ({ [PERIOD.WEEK]: () => weekTitle(weekOf(day)), [PERIOD.MONTH]: () => showDay(day, { month: 'long', year: 'numeric' }), [PERIOD.YEAR]: () => String(yearOf(day)), [PERIOD.ALL]: () => 'All years' })[period]();
/** What stands under a bar, and its full name. */
const barNames = {
  [PERIOD.WEEK]: (key) => [showDay(key, { weekday: 'short' }), showDay(key, SHORT_DAY)],
  [PERIOD.MONTH]: (key) => [Number(key.slice(8)) % 5 === 1 && key.slice(8) !== '31' ? String(Number(key.slice(8))) : '', showDay(key, SHORT_DAY)],
  [PERIOD.YEAR]: (key) => [monthName(Number(key.slice(5)), 'short'), `${monthName(Number(key.slice(5)))} ${key.slice(0, 4)}`],
  [PERIOD.ALL]: (key) => [key, key],
};
const FEW_BARS = 7; // up to this many bars have their numbers on top
const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

function barChart(bars, period) {
  const most = Math.max(1, ...bars.map((bar) => bar.planned));
  return `<ol class="bars ${bars.length > FEW_BARS ? 'many' : ''}">${bars.map(({ key, planned, done }) => {
    const [short, full] = barNames[period](key);
    return `<li tabindex="0"><span class="column" style="--planned: ${percent(planned, most)}%; --done: ${percent(done, planned)}%">${bars.length <= FEW_BARS && planned ? `<b>${done}/${planned}</b>` : ''}<i class="${planned && done === planned ? 'full' : ''}"></i></span><small aria-hidden="true">${short}</small><span class="tip"><strong>${full}</strong>${planned ? `${done} of ${planned} done` : 'Nothing planned'}</span></li>`;
  }).join('')}</ol>`;
}
const line = (name, { planned, done }) => `<li><span class="name">${name}</span><span class="track" aria-hidden="true"><i style="width: ${percent(done, planned)}%"></i></span><small>${done} of ${planned}</small></li>`;
/** Minutes as text: 80 -> "1 h 20 min" */
export function showLength(minutes) {
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  return [hours ? `${hours} h` : '', rest || !hours ? `${rest} min` : ''].filter(Boolean).join(' ');
}
const tile = (number, name, about = '') => `<div class="tile"><b>${number}</b><span>${name}</span>${about ? `<small>${about}</small>` : ''}</div>`;

export function stats(at) {
  const list = data.todos();
  const now = today();
  const { period } = at;
  const numbers = statsOf(list, period, at.period === PERIOD.ALL ? now : at.anchor, now, (item) => shown([item], at).length > 0);
  const inARow = daysInARow(list, now);
  const card = (title, inner) => `<section class="card"><h2>${title}</h2>${inner}</section>`;
  const names = Map.groupBy(numbers.pomodoros, ({ key }) => list.nameOf(key) || 'Something else');
  const longest = Math.max(...numbers.pomodoros.map((one) => one.minutes));
  const focus = [...names].map(([name, own]) => { const [count, minutes] = ['count', 'minutes'].map((what) => own.reduce((sum, one) => sum + one[what], 0)); return `<li><span class="name">${esc(name)}</span><span class="track" aria-hidden="true"><i style="width: ${percent(minutes, longest)}%"></i></span><small title="${plural(count, 'Pomodoro')}">${showLength(minutes)}</small></li>`; });
  const blocks = `${numbers.blocks.length ? card('Time blocks', `<ul class="lines">${numbers.blocks.map(({ key, ...count }) => line(esc(key.text), count)).join('')}</ul>`) : ''}${focus.length ? card('Pomodoros', `<ul class="lines">${focus.join('')}</ul>`) : ''}`;
  return `<div class="page stats-page"><div class="top"><h1>${periodTitle(period, at.anchor)}</h1>${filterField(at)}
      <div class="periods" role="group" aria-label="How long">${Object.values(PERIOD).map((one) => `<button data-todo-do="period" data-period="${one}" aria-pressed="${one === period}">${PERIOD_NAME[one]}</button>`).join('')}</div>
      ${period === PERIOD.ALL ? '' : `${step('back', 'step-period', 'Before')}${step('next', 'step-period', 'After')}`}</div>
    ${numbers.planned ? `<div class="tiles">${tile(numbers.done, 'done', `of ${numbers.planned} planned, ${percent(numbers.done, numbers.planned)}%`)}${tile(inARow, inARow === 1 ? 'day in a row' : 'days in a row', 'with something done, up to now')}${tile(numbers.fullDays, numbers.fullDays === 1 ? 'full day' : 'full days', 'with everything done')}${tile(numbers.bestWeekday === null ? '–' : WEEKDAYS[numbers.bestWeekday], numbers.bestWeekday === null ? 'no best day yet' : 'is your best day', 'the day with the most done')}</div>
    ${card('Done', `${barChart(numbers.bars, period)}<p class="key"><span class="k-done">done</span><span class="k-planned">planned</span></p>`)}
    <div class="cards">${card('Categories', `<ul class="lines">${numbers.categories.map(({ key, ...count }) => line(`<i class="dot ${tint(key)}"></i>${key ? esc(key.name) : 'No category'}`, count)).join('')}</ul>${list.categories.length ? '' : '<button class="link" data-todo-do="categories">Make categories</button>'}`)}
      ${numbers.repeating.length ? card('What repeats', `<ul class="lines">${numbers.repeating.map(({ key, ...count }) => line(esc(key.text), count)).join('')}</ul>`) : ''}</div>` : blocks ? '' : empty('Nothing here yet. Tick off a to-do, and it is counted.')}${blocks ? `<div class="cards">${blocks}</div>` : ''}</div>`;
}
