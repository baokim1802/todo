// The screens of the to-dos as HTML. todo-ui.js puts them on the page and does what their buttons say.
import { SHORT_DAY, addDays, daysInMonth, monthKey, monthName, monthOf, showDay, sinceMonday, today, weekOf, yearOf } from './dates.js';
import { empty, esc, plural } from './parts.js';
import * as data from './todo-data.js';
import { ICON, ICON_PATH, iconOf } from './todo-icons.js';
import { isYoutube, linkOn } from './todo-links.js';
import { everyOf, goalStart, isAllDay, isBlock, isChallenge, isEvent, toMinutes } from './todo-list.js';
import { FILTER, GOAL, MAX_LETTERS, PERIOD, REPEAT, isFixed } from './todo-rules.js';
import { daysInARow, periodBefore, statsOf } from './todo-stats.js';

const MAX_SNACKS = 8; // more would not fit beside a title
const FEW_SNACKS = 3; // on a day of the month or the week on a phone
const WEEK_SNACKS = 5;
const LINE_SNACKS = 10; // in a line of the statistics. Lines with more have a bar
const MAX_LINES = 6; // events, to-dos and time blocks in one day of the month, more than fit. The last one fades out
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_AND_MONTH = { month: 'short', day: 'numeric' };
const WEEK_DAYS = 7;

const SIGN = {
  back: 'M10 2 4 8l6 6', next: 'm6 2 6 6-6 6',
  again: 'M3 7a5 5 0 0 1 9-2.500M13 9a5 5 0 0 1-9 2.500M12.500 1.500v3h-3M3.500 14.500v-3h3',
  pencil: 'M3 13l.8-3.200L10.500 3l2.500 2.500-6.800 6.700z',
  cross: 'M4 4l8 8M12 4l-8 8',
  note: 'M3 2.500h10v11h-10zM5.500 6h5M5.500 9h3.500',
  play: 'M5 3.500v9l7.500-4.500z',
  open: 'M9 2.500h4.500V7M13.500 2.500 7.500 8.500M11.500 9.500v4h-9v-9h4',
};
const picture = (path, cls) => `<svg class="${cls}" viewBox="0 0 16 16" aria-hidden="true"><path d="${path}"/></svg>`;
export const icon = (name, cls = '') => picture(SIGN[name], cls);
/** One of the icons for categories. */
export const categoryIcon = (name, cls = '') => picture(ICON_PATH[name], cls);
export const step = (way, action, label) => `<button class="arrow" data-todo-do="${action}" data-step="${way === 'back' ? -1 : 1}" aria-label="${label}" title="${label}">${icon(way)}</button>`;

// Each screen gets `at`: { day, month, filter, period, anchor, isPhone, popped, links, switcher, hasBlocks, areBlocksHidden }. todo-ui.js explains them.

// ---------- small parts ----------

/** Keeps the to-dos that the filter shows. */
const shown = (items, { filter }) => (filter === FILTER.ALL ? items : items.filter((item) => (item.category?.id ?? FILTER.NONE) === filter));

/** The color and the icon of a category in a small square. */
export const badge = (category) => `<i class="badge ${tint(category)}">${category ? categoryIcon(iconOf(category)) : ''}</i>`;
/** A round dot in the color of a category, like the one of an event in the year. */
export const roundDot = (category) => `<i class="round-dot ${tint(category)}"></i>`;
/** The sign of an event: the icon of its category. */
export const eventSign = ({ category }) => categoryIcon(iconOf(category), `event-sign ${category ? '' : 'plain'}`);
/** The same icon, small, before the name of an event. One with only the calendar sheet has none there. */
const smallSign = ({ category }) => (iconOf(category) === ICON.CALENDAR ? '' : categoryIcon(iconOf(category), 'small-sign'));
/** The name of an event with its category, where the icon cannot be seen: "Anna (Birthday)" */
export const fullName = ({ task, category }) => esc(`${task.text}${category ? ` (${category.name})` : ''}`);

/** The time blocks of a day that the filters show. */
const blocksOn = (day, at) => (at.hasBlocks && !at.areBlocksHidden ? shown(data.todos().blocks(day), at) : []);
/** The events of a day that the filter shows. */
export const eventsOn = (day, at) => shown(data.todos().events(day), at);
/** What is planned on a day: the events for the whole day, then the other events and the time blocks in the order of their time. */
const plannedOn = (day, at) => [...eventsOn(day, at), ...blocksOn(day, at)].sort((a, b) => isAllDay(b) - isAllDay(a) || a.start - b.start);
/** A dot for each event and a small bar for each time block, where there is no room for more. */
export const planMarks = (planned) => (planned.length ? `<span class="plan-marks">${planned.slice(0, FEW_SNACKS).map((item) => `<i class="${isEvent(item.task) ? 'event' : ''} ${tint(item.category)}"></i>`).join('')}</span>` : '');

/** One small snack for each to-do. It gets its color when the to-do is done. */
export const snacks = (items, max) => `<span class="snacks" role="img" aria-label="${items.filter((item) => item.isDone).length} of ${items.length} done">${items.slice(0, max).map((item) => `<i class="${item.isDone ? 'got' : ''}"></i>`).join('')}</span>`;

/** The class for the color of a category, like "tint-3f7fbf". todo-ui.js makes the rule for it. */
export const tint = (category) => (category ? `tint-${category.color.replace('#', '')}` : '');
export const keyOf = ({ task, day }) => `${task.id}:${day ?? ''}`;

const CLOCK = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
/** Minutes since midnight as text: 930 -> "3:30 PM" */
export const showTime = (minutes) => CLOCK.format(Date.UTC(2000, 0, 1, 0, minutes));
/** The time of an event or a block: "3:30 – 5:00 PM" */
export function hours({ start, end }) {
  if (start === null) return 'All day';
  if (start === end) return showTime(start);
  const [from, to] = [showTime(start), showTime(end)];
  return `${from.slice(-2) === to.slice(-2) ? from.slice(0, -3) : from} – ${to}`;
}
/** The paper tape in the top right corner of a block that says how long it is: "1h 30m". A block without an end has none. */
export function lengthTape({ start, end }) {
  if (start === end) return '';
  return `<span class="length" role="img" aria-label="${showLength(end - start)}">${shortLength(end - start)}</span>`;
}

/** The box that ticks a to-do or a block. `at.popped` has those that were ticked just now, and `label` is what a screen reader says. */
export const tickBox = (item, at, label = item.task.text) => `<label class="box ${tint(item.category)}" title="${label === item.task.text ? esc(item.category?.name) : ''}"><input type="checkbox" data-todo-tick data-key="tick:${keyOf(item)}" aria-label="${esc(label)}" ${item.isDone ? 'checked' : ''}><span class="tick ${at.popped.has(keyOf(item)) ? `pop" data-since="${at.popped.get(keyOf(item))}` : ''}"></span></label>`;

/** The number of a day of a challenge, like "Day 5". Empty for all other to-dos. */
export const dayTag = ({ task, number, category }) => (isChallenge(task) ? ` <small class="tag day-tag ${tint(category)}">Day ${number}</small>` : '');
/** The button that opens the video or the page for a day of a challenge. */
export const dayLink = ({ task, number }) => (isChallenge(task) && task.link ? `<a class="day-link" href="${esc(linkOn(task, number))}" target="_blank" rel="noopener noreferrer" draggable="false" aria-label="Open day ${number}" title="Open day ${number}">${icon(isYoutube(task.link) ? 'play' : 'open')}</a>` : '');

/** The small signs of something that repeats or has a note. A challenge has the number of its day instead. */
const marksOf = (task) => `${task.repeat && !isChallenge(task) ? icon('again', 'mark') : ''}${task.note ? icon('note', 'mark') : ''}`;

/** One to-do: the box to tick, and its words, which open it. `after` is HTML for the end of the line. */
export function row(item, at, { withDay = false, withCategory = false, after = '', cls = '' } = {}) {
  const { task, day, isDone, category } = item;
  const about = [withDay && day ? showDay(day, yearOf(day) === yearOf(today()) ? { weekday: 'short', ...DAY_AND_MONTH } : SHORT_DAY) : '', task.time ? showTime(toMinutes(task.time)) : ''].filter(Boolean).join(', ');
  const marks = marksOf(task);
  return `<li class="${isDone ? 'done' : ''} ${about ? 'timed' : ''} ${cls}" data-id="${task.id}" data-day="${day ?? ''}">
    ${tickBox(item, at)}
    <button class="what" data-todo-do="edit" data-key="edit:${keyOf(item)}">${esc(task.text)}${dayTag(item)}${withCategory && category ? `<small class="tag ${tint(category)}">${esc(category.name)}</small>` : ''}</button>
    ${about || marks ? `<small class="when">${about}${marks}</small>` : ''}${dayLink(item)}${after}</li>`;
}
const rows = (items, at, options) => `<ul class="todos">${items.map((item) => row(item, at, options)).join('')}</ul>`;

/** With a `block`, which can be empty, the to-do goes into this block or into none, and the filter does not count. */
const place = (day, block) => `data-day="${day ?? ''}" ${block === undefined ? '' : `data-block="${block}"`}`;
const addField = (where, key, label) => `<form class="add" data-todo-form="add" ${where}><input name="text" data-key="add:${key}" placeholder="${label}" aria-label="${label}" maxlength="${MAX_LETTERS.TEXT}" autocomplete="off" enterkeyhint="done"></form>`;
export const addForm = (day, label = 'Add a to-do', block = undefined) => addField(place(day, block), `${day ?? ''}:${block ?? ''}`, label);
const isAllDone = (items) => items.length > 0 && items.every((item) => item.isDone);
const CHEER = '<p class="cheer">All done. Time for a snack!</p>';

/** "Today", "Yesterday" or "Tomorrow", or `other` for another day. */
function nameOf(day, other) {
  const now = today();
  return { [now]: 'Today', [addDays(now, -1)]: 'Yesterday', [addDays(now, 1)]: 'Tomorrow' }[day] ?? other;
}

/** The name of the week or month of a goal, like "This week", "Week of January 4" or "January 2027". `from` is its first day. */
export function goalName(goal, from) {
  const now = goalStart(goal, today());
  if (goal === GOAL.WEEK) return { [now]: 'This week', [addDays(now, -WEEK_DAYS)]: 'Last week', [addDays(now, WEEK_DAYS)]: 'Next week' }[from] ?? `Week of ${showDay(from, { month: 'long', day: 'numeric' })}`;
  if (from === now) return 'This month';
  return `${monthName(monthOf(from))}${yearOf(from) === yearOf(now) ? '' : ` ${yearOf(from)}`}`;
}
/** The goals of the week or month that a day is in. Without the filter all of them are there, for a screen where the filter cannot be seen. */
export function goalsNote(goal, day, at, isFiltered = true) {
  const from = goalStart(goal, day);
  const pick = (items) => (isFiltered ? shown(items, at) : items);
  const items = pick(data.todos().goals(goal, from));
  const before = from === goalStart(goal, today()) ? pick(data.todos().goalsBefore(goal, from)) : [];
  const where = `data-goal="${goal}" data-from="${from}"`;
  return `<section class="note goals" data-drop="" ${where}><header><h3>${goalName(goal, from)}</h3><small>Goals</small>${snacks(items, MAX_SNACKS)}</header>${rows(items, at, { withDay: true })}
    ${before.length ? `<p class="goals-before">Not done before: ${before.map(({ task }) => esc(task.text)).join(', ')} <button class="link" data-todo-do="move-goals" data-ids="${before.map(({ task }) => task.id).join(' ')}">Move ${before.length === 1 ? 'it' : 'them'} here</button></p>` : ''}${addField(`${place(null, isFiltered ? undefined : '')} ${where}`, `goal:${goal}`, 'Add a goal')}</section>`;
}

/** The choice of a category, or a button to make the first one. */
export function filterField(at) {
  const { categories } = data.todos();
  if (!categories.length) return '<button class="btn" data-todo-do="categories">Categories</button>';
  const option = (value, name) => `<option value="${value}" ${value === at.filter ? 'selected' : ''}>${name}</option>`;
  return `<select data-todo-change="filter" aria-label="Category">${option(FILTER.ALL, 'All categories')}${categories.map((one) => option(one.id, esc(one.name))).join('')}${option(FILTER.NONE, 'No category')}<option value="edit">Edit categories…</option></select>`;
}
/** The button that hides the time blocks. */
const hideBlocks = (at) => (at.hasBlocks ? `<label class="chip"><input type="checkbox" data-todo-change="hide-blocks" data-key="hide-blocks" ${at.areBlocksHidden ? 'checked' : ''}>Hide time blocks</label>` : '');
const newEvent = (day, cls = 'link') => `<button class="${cls}" data-todo-do="new-event" data-day="${day}">New event</button>`;
const links = (at) => at.links.map(([href, name]) => `<a class="btn" href="${href}">${name}</a>`).join('');

/** Says how many to-dos are left from before a day. */
export function leftNotice(items, before) {
  if (!items.length) return '';
  return `<p class="notice left"><span>${plural(items.length, 'to-do')} from before ${items.length === 1 ? 'is' : 'are'} not done yet.</span><button class="link" data-todo-do="move-left" data-before="${before}">Move ${items.length === 1 ? 'it' : 'them'} to today</button><button class="link" data-todo-do="show-left" data-before="${before}">Look at ${items.length === 1 ? 'it' : 'them'}</button></p>`;
}

/** The seven days of a week as buttons, on a phone. */
const strip = (day, at) => `<nav class="strip" aria-label="Days">${weekOf(day).map((one) => `<button data-todo-do="pick" data-day="${one}" data-drop="${one}" class="${one === today() ? 'today' : ''}" ${one === day ? 'aria-current="date"' : ''} aria-label="${showDay(one)}"><small>${showDay(one, { weekday: 'short' })}</small><b>${Number(one.slice(8))}</b>${snacks(shown(data.todos().on(one), at), FEW_SNACKS)}${planMarks(plannedOn(one, at))}</button>`).join('')}</nav>`;

// ---------- the day before, the day, and the day after ----------

/** The three notes beside a page of the diary. The filter does not count here, because it cannot be seen. */
export function three(at, { day }) {
  const now = today();
  const note = (one) => {
    const items = data.todos().on(one);
    const hasLeft = one < now && items.some((item) => !item.isDone && !item.task.repeat);
    return `<section class="note ${one === day ? 'now' : ''} ${isAllDone(items) ? 'all-done' : ''}" data-drop="${one}"><header><h3>${nameOf(one, showDay(one, { weekday: 'long' }))}</h3><small>${showDay(one, { weekday: 'short', ...DAY_AND_MONTH })}</small>${one === day ? '' : snacks(items, MAX_SNACKS)}</header>
      ${planLines(data.todos().events(one), at)}${rows(items, at)}${hasLeft ? `<button class="link" data-todo-do="move-day" data-day="${one}">Move what is left to today</button>` : ''}${one < now ? '' : addForm(one)}${one === day ? newEvent(one) : ''}${one === day && isAllDone(items) ? CHEER : ''}</section>`;
  };
  return `<aside class="three" aria-label="To-dos" data-keep="three">${[-1, 0, 1].map((step) => note(addDays(day, step))).join('')}</aside>`;
}

// ---------- the week ----------

function weekTitle(days) {
  const [from, to] = [days[0], days.at(-1)];
  const isSameMonth = monthKey(from) === monthKey(to);
  return `${showDay(from, { month: 'long', day: 'numeric' })} – ${showDay(to, isSameMonth ? { day: 'numeric' } : { month: 'long', day: 'numeric' })}`;
}

/** A computer shows the goals on top and a note for each of the seven days below them. */
function wideWeek(at) {
  const now = today();
  const days = weekOf(at.day);
  const isThisWeek = days.includes(now);
  const note = (day) => {
    const items = shown(data.todos().on(day), at);
    const hasLeft = day < now && items.some((item) => !item.isDone && !item.task.repeat);
    return `<section class="note ${day === now ? 'now' : ''} ${isAllDone(items) ? 'all-done' : ''}" data-drop="${day}" aria-label="${showDay(day)}"><header><h3>${showDay(day, { weekday: 'short' })} ${Number(day.slice(8))}</h3>${snacks(items, WEEK_SNACKS)}</header><div class="lists" data-keep="${day}">${planLines(plannedOn(day, at), at)}${rows(items, at)}</div>${hasLeft ? `<button class="link" data-todo-do="move-day" data-day="${day}">Move to today</button>` : ''}${day < now ? '' : addForm(day)}</section>`;
  };
  return `<div class="page seven"><div class="top"><h1>${weekTitle(days)}</h1>${filterField(at)}${hideBlocks(at)}${newEvent(at.day, 'btn')}${links(at)}${isThisWeek ? '' : '<button class="btn" data-todo-do="to-today">This week</button>'}${step('back', 'step-week', 'The week before')}${step('next', 'step-week', 'The week after')}</div>
    ${isThisWeek ? leftNotice(shown(data.todos().leftBefore(days[0]), at), days[0]) : ''}${goalsNote(GOAL.WEEK, at.day, at)}<div class="days">${days.map(note).join('')}</div></div>`;
}

/** A phone shows one day, with the week on top. */
function oneDay(at) {
  const now = today();
  const { day } = at;
  const items = shown(data.todos().on(day), at);
  const left = day === now ? shown(data.todos().leftBefore(now), at) : [];
  const next = addDays(day, 1);
  return `<div class="page one-day"><div class="top"><h1>${showDay(day, { weekday: 'short', month: 'long', day: 'numeric' })}</h1>${day === now ? '' : '<button class="link" data-todo-do="to-today">Today</button>'}${step('back', 'step-week', 'The week before')}${step('next', 'step-week', 'The week after')}</div>
    <div class="tools-row">${filterField(at)}${hideBlocks(at)}${links(at)}</div>${strip(day, at)}
    ${daySheet(day, items, at)}${goalsNote(GOAL.WEEK, day, at)}
    ${left.length ? `<section class="note"><header><h3>Left from before</h3></header>${rows(left, at, { withDay: true })}<button class="link" data-todo-do="move-left" data-before="${now}">Move all to today</button></section>` : ''}
    <section class="note" data-drop="${next}"><header><h3>${nameOf(next, showDay(next, { weekday: 'long' }))}</h3><small>${showDay(next, { weekday: 'short', ...DAY_AND_MONTH })}</small></header>${planLines(plannedOn(next, at), at)}${rows(shown(data.todos().on(next), at), at)}${addForm(next)}</section>
    ${quick(day, 'Add a to-do')}</div>`;
}
/** The field at the bottom of a phone, always in reach. */
export const quick = (day, label, block = undefined) => `<form class="quick" data-todo-form="add" ${place(day, block)}><input name="text" data-key="quick" placeholder="${label}" aria-label="${label}" maxlength="${MAX_LETTERS.TEXT}" autocomplete="off" enterkeyhint="done"><button class="btn primary">Add</button></form>`;

/** The year a yearly event began in and the years since then, like "1993 · 34 years old" for a birthday. Empty in its first year, and when it has no such year. */
/** True for a category with the cake icon. Its yearly events count an age. */
export const hasAge = (category) => iconOf(category) === ICON.CAKE;
function sinceOf({ task, day, category }) {
  const years = yearOf(day) - yearOf(task.day);
  if (!isEvent(task) || task.repeat !== REPEAT.YEAR || everyOf(task) > 1 || task.no_year || years < 1) return '';
  return hasAge(category) ? `${yearOf(task.day)} · ${plural(years, 'year')} old` : `since ${yearOf(task.day)} · ${plural(years, 'year')}`;
}
/** The time of an event or a block. Empty for a birthday or an anniversary without a time: everybody knows that it is the whole day. */
const timeOf = (item) => (isAllDay(item) && item.category && isFixed(item.category) ? '' : hours(item));
/** One time block or event: its name, which opens it, and the time. A block also has a box to tick. */
function planLine(item, at) {
  const { task, day, category, isDone } = item;
  const [cls, sign, action] = isEvent(task) ? ['event', eventSign(item), 'edit-event'] : [isDone ? 'done' : '', tickBox(item, at), 'edit-block'];
  const about = [timeOf(item), sinceOf(item)].filter(Boolean).join(' · ');
  return `<li class="${cls} ${tint(category)}" data-id="${task.id}" data-day="${day}">${sign}<button class="what" data-todo-do="${action}" data-key="edit:${keyOf(item)}">${isBlock(task) ? lengthTape(item) : ''}${esc(task.text)}${about ? `<small>${about}${marksOf(task)}</small>` : marksOf(task)}</button></li>`;
}
/** The names of the events of a day, for the calendar and the pages of the diary. */
export const eventNames = (day) => data.todos().events(day).map((event) => `<span class="${tint(event.category)}">${smallSign(event)}${esc(event.task.text)}</span>`).join('');
export const planLines = (items, at) => (items.length ? `<ul class="day-plan">${items.map((item) => planLine(item, at)).join('')}</ul>` : '');

/** The large sheet with the to-dos of one day, and its events and time blocks above them. */
const daySheet = (day, items, at) => `<section class="day-sheet ${isAllDone(items) ? 'all-done' : ''}" data-drop="${day}"><header><h2>${nameOf(day, showDay(day, { weekday: 'long' }))}</h2>${snacks(items, MAX_SNACKS)}</header>${planLines(plannedOn(day, at), at)}${rows(items, at, { withCategory: true })}${addForm(day)}${newEvent(day)}${isAllDone(items) ? CHEER : ''}</section>`;

export const week = (at) => (at.isPhone ? oneDay(at) : wideWeek(at));

// ---------- the month ----------

export function month(at) {
  const key = at.month;
  const [year, number] = key.split('-').map(Number);
  const entry = (item, words, cls = '') => `<span class="entry ${cls} ${item.isDone ? 'done' : ''} ${tint(item.category)}"><i></i><span>${words}</span></span>`;
  const withTime = ({ task, start }) => `${start === null ? '' : `${showTime(start).replace(':00', '')} `}${esc(task.text)}`;
  const cell = (day) => {
    const items = shown(data.todos().on(day), at);
    const [events, blocks] = [eventsOn(day, at), blocksOn(day, at)];
    const isDone = items.filter((item) => item.isDone).length;
    const lines = at.isPhone ? `${snacks(items, FEW_SNACKS)}${planMarks(plannedOn(day, at))}` : `${items.length ? `<small>${isDone}/${items.length}</small>` : ''}<span class="entries">${[...events.map((event) => entry(event, `${smallSign(event)}${withTime(event)}`, 'event')), ...items.map((item) => entry(item, `${isChallenge(item.task) ? `Day ${item.number} · ` : ''}${esc(item.task.text)}`)), ...blocks.map((block) => entry(block, withTime(block), 'block'))].slice(0, MAX_LINES).join('')}</span>`;
    return `<button class="cell ${day === today() ? 'today' : ''}" data-todo-do="pick" data-day="${day}" data-drop="${day}" ${day === at.day ? 'aria-current="date"' : ''} aria-label="${showDay(day)}, ${plural(items.length, 'to-do')}${blocks.length ? `, ${plural(blocks.length, 'time block')}` : ''}${events.map((event) => `, ${fullName(event)}`).join('')}"><b>${Number(day.slice(8))}</b>${lines}</button>`;
  };
  const days = Array.from({ length: daysInMonth(year, number) }, (_, i) => `${key}-${String(i + 1).padStart(2, '0')}`);
  return `<div class="page month-page"><div class="month-side"><div class="top"><h1>${monthName(number)} ${year}</h1>${at.switcher(key)}${filterField(at)}${hideBlocks(at)}${key === monthKey(today()) ? '' : '<button class="btn" data-todo-do="to-today">Today</button>'}${step('back', 'step-month', 'The month before')}${step('next', 'step-month', 'The month after')}</div>
    <div class="week-names">${weekOf(today()).map((day) => `<small>${showDay(day, { weekday: 'short' })}</small>`).join('')}</div><div class="cells">${'<i></i>'.repeat(sinceMonday(days[0]))}${days.map(cell).join('')}</div></div>
    <div class="month-beside"><div class="day-side" data-keep="beside:${at.day}"><p class="day-name">${showDay(at.day)}</p>${daySheet(at.day, shown(data.todos().on(at.day), at), at)}</div>${goalsNote(GOAL.MONTH, `${key}-01`, at)}</div></div>`;
}

// ---------- the inbox ----------

export function inbox(at) {
  const all = shown(data.todos().inbox(), at);
  const isOld = (item) => item.isDone && item.task.done_on < today();
  const old = all.filter(isOld).sort((a, b) => b.task.done_on.localeCompare(a.task.done_on));
  const now = all.filter((item) => !isOld(item));
  return `<div class="page inbox-page"><div class="top"><h1>Inbox</h1>${filterField(at)}</div><p>For things without a day. Open one to give it a day.</p>
    <section class="day-sheet" data-drop="">${rows(now, at, { withCategory: true })}${addForm(null)}</section>
    ${old.length ? `<details><summary>Done before <small>${old.length}</small></summary><section class="note">${rows(old, at)}</section></details>` : ''}
    ${at.isPhone ? quick(null, 'Add to the Inbox') : ''}</div>`;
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

/** `look` says for a bar: { height, part, label, words, isFull }. `height` and `part`, the strong part of it, are percent. */
function barChart(bars, period, look) {
  return `<ol class="bars ${bars.length > FEW_BARS ? 'many' : ''}">${bars.map((bar) => {
    const [short, full] = barNames[period](bar.key);
    const { height, part, label, words, isFull } = look(bar);
    return `<li tabindex="0"><span class="column" style="--planned: ${height}%; --done: ${part}%">${bars.length <= FEW_BARS && label ? `<b>${label}</b>` : ''}<i class="${isFull ? 'full' : ''}"></i></span><small aria-hidden="true">${short}</small><span class="tip"><strong>${full}</strong>${words}</span></li>`;
  }).join('')}</ol>`;
}
function doneChart(bars, period) {
  const most = Math.max(...bars.map((bar) => bar.planned));
  return barChart(bars, period, ({ planned, done }) => ({
    height: percent(planned, most), part: percent(done, planned), label: planned ? `${done}/${planned}` : '', words: planned ? `${done} of ${planned} done` : 'Nothing planned', isFull: planned > 0 && done === planned,
  }));
}
function focusChart(bars, period) {
  const most = Math.max(...bars.map((bar) => bar.minutes));
  return barChart(bars, period, ({ minutes }) => ({ height: percent(minutes, most), part: 100, label: minutes ? shortLength(minutes) : '', words: minutes ? `${showLength(minutes)} of focus` : 'No focus time', isFull: false }));
}

const HALF_YEAR = '07-01'; // the first day of the second half
const LEVELS = 4; // how many strengths the color of a day with something done can have
const PALEST = 10; // percent of the color on a day with nothing done
const strength = (level) => PALEST + (level / LEVELS) * (100 - PALEST);
const EDGE_WEEKS = 8; // so close to the side of a half the words of a day open to the other side
const MAX_WEEKS = 28; // in one half of a year
/** A year with one square for each day, in two halves. The columns are weeks, and Monday is on top. The more is done on a day, the stronger its color. */
function yearSquares(days, now) {
  const most = Math.max(...days.map((one) => one.done));
  const half = (own) => {
    const start = sinceMonday(own[0].day);
    const week = (i) => Math.floor((start + i) / WEEK_DAYS) + 1;
    const months = own.map(({ day }, i) => (day.endsWith('-01') ? `<small style="grid-column: ${week(i)}">${monthName(monthOf(day), 'short')}</small>` : '')).join('');
    const squares = own.map(({ day, done, minutes }, i) => {
      const side = week(i) <= EDGE_WEEKS ? 'from-left' : week(i) > MAX_WEEKS - EDGE_WEEKS ? 'from-right' : '';
      const words = [done ? `${done} done` : 'Nothing done', minutes ? `${showLength(minutes)} of focus` : ''].filter(Boolean).join(' · ');
      return `<li tabindex="-1" class="${side} ${day === now ? 'today' : ''} ${day > now ? 'later' : ''}" style="--strength: ${strength(done ? Math.ceil((done / most) * LEVELS) : 0)}%${i ? '' : `; grid-row: ${start + 1}`}"><span class="tip"><strong>${showDay(day, SHORT_DAY)}</strong>${words}</span></li>`;
    }).join('');
    return `<div><p>${months}</p><ol>${squares}</ol></div>`;
  };
  const isFirst = ({ day }) => day.slice(5) < HALF_YEAR;
  const busy = days.filter((one) => one.done);
  return `<div class="squares" role="img" aria-label="${busy.reduce((sum, one) => sum + one.done, 0)} done on ${plural(busy.length, 'day')}">${half(days.filter(isFirst))}${half(days.filter((one) => !isFirst(one)))}</div>
    <p class="key levels" aria-hidden="true">less${Array.from({ length: LEVELS + 1 }, (_, level) => `<i style="--strength: ${strength(level)}%"></i>`).join('')}more</p>`;
}
const track = (part) => `<span class="track" aria-hidden="true"><i style="width: ${part}%"></i></span>`;
const countSnacks = ({ planned, done }) => `<span aria-hidden="true">${snacks(Array.from({ length: planned }, (_, i) => ({ isDone: i < done })), LINE_SNACKS)}</span>`;
/** A line for each count: its name, a snack for each time it was planned, and the numbers. All lines have a bar when one has too many snacks. */
function countLines(counts, showName) {
  const areFew = counts.every(({ planned }) => planned <= LINE_SNACKS);
  return `<ul class="lines">${counts.map((one) => `<li><span class="name">${showName(one.key)}</span>${areFew ? countSnacks(one) : track(percent(one.done, one.planned))}<small>${one.done} of ${one.planned}</small></li>`).join('')}</ul>`;
}
/** Minutes as text: 80 -> "1 h 20 min" */
export function showLength(minutes) {
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  return [hours ? `${hours} h` : '', rest || !hours ? `${rest} min` : ''].filter(Boolean).join(' ');
}
/** Minutes as short text: 80 -> "1h 20m" */
const shortLength = (minutes) => showLength(minutes).replace(' h', 'h').replace(' min', 'm');
const tile = (number, name, about = '', change = '') => `<div class="tile"><b>${number}</b> <span>${name}</span>${about ? `<small>${about}</small>` : ''}${change ? `<small class="change">${change}</small>` : ''}</div>`;
/** How a number changed: "2 more than the week before". `show` writes the number, and `less` is the word for a smaller one. */
function changeOf(now, then, name, show = String, less = 'fewer') {
  if (now === then) return `the same as ${name}`;
  return `${show(Math.abs(now - then))} ${now > then ? 'more' : less} than ${name}`;
}

export function stats(at) {
  const list = data.todos();
  const now = today();
  const { period } = at;
  const isShown = (item) => shown([item], at).length > 0;
  const numbers = statsOf(list, period, period === PERIOD.ALL ? now : at.anchor, now, isShown);
  const { focus, planned, done } = numbers;
  const before = periodBefore(period, at.anchor, now);
  const old = before && statsOf(list, period, before.day, before.until, isShown);
  const hasOld = old && (old.planned || old.focus.count);
  const word = PERIOD_NAME[period].toLowerCase();
  const compare = (number, then, ...how) => (hasOld ? changeOf(number, then, before.isRunning ? `by this day last ${word}` : `the ${word} before`, ...how) : '');
  const inARow = daysInARow(list, now);
  const card = (title, inner) => `<section class="card" data-keep="${title}"><h2>${title}</h2>${inner}</section>`;

  const tiles = [
    focus.count || old?.focus.count ? tile(shortLength(focus.minutes), 'of focus', plural(focus.count, 'Pomodoro'), compare(focus.minutes, old?.focus.minutes, showLength, 'less')) : '',
    ...(planned ? [
      tile(done, 'done', `of ${planned} planned, ${percent(done, planned)}%`, compare(done, old?.done)),
      tile(inARow, inARow === 1 ? 'day in a row' : 'days in a row'),
      tile(numbers.fullDays, numbers.fullDays === 1 ? 'full day' : 'full days', '', compare(numbers.fullDays, old?.fullDays)),
      tile(numbers.bestWeekday === null ? '–' : WEEKDAYS[numbers.bestWeekday], 'best day'),
    ] : []),
  ].join('');
  const charts = `${focus.count ? card('Focus', focusChart(numbers.bars, period)) : ''}${planned ? card('Done', `${doneChart(numbers.bars, period)}<p class="key"><span class="k-done">done</span><span class="k-planned">planned</span></p>`) : ''}`;
  const squares = period === PERIOD.YEAR && planned ? card('Every day of the year', yearSquares(numbers.days, now)) : '';

  const sumOf = (own, what) => own.reduce((sum, one) => sum + one[what], 0);
  const names = [...Map.groupBy(numbers.pomodoros, ({ key }) => list.nameOf(key) || 'Something else')].map(([name, own]) => ({ name, count: sumOf(own, 'count'), minutes: sumOf(own, 'minutes') })).sort((a, b) => b.minutes - a.minutes);
  const pomodoros = names.map(({ name, count, minutes }) => `<li><span class="name">${esc(name)}<small title="${plural(count, 'Pomodoro')}">×${count}</small></span>${track(percent(minutes, names[0].minutes))}<small>${shortLength(minutes)}</small></li>`);
  const groups = [
    numbers.categories.length > 1 ? card('Categories', countLines(numbers.categories, (key) => `${badge(key)}${key ? esc(key.name) : 'No category'}`)) : '',
    numbers.repeating.length ? card('What repeats', countLines(numbers.repeating, esc)) : '',
    pomodoros.length ? card('Pomodoros', `<ul class="lines">${pomodoros.join('')}</ul>`) : '',
  ].join('');
  const blocks = numbers.blocks.length ? card('Time blocks', countLines(numbers.blocks, esc)) : '';
  const cards = (inner) => (inner ? `<div class="cards">${inner}</div>` : '');
  const lists = `${squares}${blocks}${cards(groups)}`;
  return `<div class="page stats-page"><div class="top"><h1>${periodTitle(period, at.anchor)}</h1>${filterField(at)}
      <div class="periods" role="group" aria-label="How long">${Object.values(PERIOD).map((one) => `<button data-todo-do="period" data-period="${one}" aria-pressed="${one === period}">${PERIOD_NAME[one]}</button>`).join('')}</div>
      ${period === PERIOD.ALL ? '' : `<span class="steps">${step('back', 'step-period', 'Before')}${step('next', 'step-period', 'After')}</span>`}</div>
    ${tiles ? `<div class="tiles">${tiles}</div>` : ''}${tiles || lists ? `<div class="stats-body">${cards(charts)}${lists ? `<div class="stats-lists">${lists}</div>` : ''}</div>` : ''}${tiles || lists ? '' : empty('Nothing here yet. Tick off a to-do, and it is counted.')}</div>`;
}
