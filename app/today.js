// The Today screen: the events and time blocks of a day, the Pomodoro timer, the goals of the week and the month, and the to-dos for any time.
import { addDays, showDay, today } from './dates.js';
import { closeSheet, esc, field, openSheet, plural, toast } from './parts.js';
import * as timer from './timer.js';
import * as data from './todo-data.js';
import { ICON, iconOf } from './todo-icons.js';
import { MIDNIGHT, isAllDay, isBlock, isChallenge, isEvent, isSameRepeat, toMinutes, toTime } from './todo-list.js';
import { GOAL, MAX_LETTERS, VIEW, isFixed } from './todo-rules.js';
import { timesInARow } from './todo-stats.js';
import { categoryField, checkbox, chosenCategory, chosenRepeat, chosenTimes, clean, doing, draw, itemOf, noteField, repeatField, sayFirstDay, timeFields } from './todo-ui.js';
import { addForm, badge, dayLink, dayTag, eventSign, goalsNote, hours, icon, keyOf, leftNotice, lengthTape, planLines, quick, row, showLength, showTime, snacks, step, tickBox, tint } from './todo-views.js';

const { PHASE } = timer;
const USUAL_LENGTH = 60; // of a new block
const FOLD_AFTER = 60; // what is over and not ticked stays in sight for so many minutes
const RADIUS = 100;
const AROUND = 2 * Math.PI * RADIUS;
const TITLE = document.title;
const FOCUS = 'Focus'; // the button that starts a Pomodoro for one to-do, and the title while it runs outside of all blocks
const SIGN = { [PHASE.FOCUS]: '🍅', [PHASE.BREAK]: '☕', [PHASE.LONG_BREAK]: '☕' };
const PAUSED = '⏸️';
const NO_TIMER = '📌';
const DAY_SIGN = { [ICON.CAKE]: '🎂', [ICON.HEART]: '❤️' };
const GAP = '\u2003'; // a wide space between the parts of the title

let isEarlyOpen = false;

const hasLength = (block) => block.end > block.start;
/** True from the start of a block of today until its end. */
const isGoingOn = ({ day, start, end }, time) => day === today() && start <= time && time < end;
/** How much of a block is over, from 0 to 1. */
const partOver = ({ start, end }, time) => (time - start) / (end - start);
const isRest = (now) => now.phase !== PHASE.FOCUS;
const face = (now) => { const seconds = Math.ceil(timer.leftOf(now) / 1000); return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':'); };
/** The name of the open to-do you work on, or undefined. */
function workOf(now) {
  const chosen = now.task && data.todos().find(now.task, now.day);
  return chosen && !chosen.isDone ? chosen.task.text : undefined;
}
/** The event with a time that is going on, or undefined. */
const eventAt = (events, time) => events.find((event) => event.start <= time && time < event.end);
/** The name of what it is time for: the block of now, or an event when there is none or you ticked it. It is undefined in free time. */
function nameOfNow() {
  const block = timer.currentBlock();
  const item = block && !block.isDone ? block : eventAt(data.todos().events(today()).filter((event) => !isAllDay(event)), timer.minutesOf());
  return item?.task.text;
}
/** The birthdays and anniversaries of today, like "🎂 Anna". */
const specialDays = () => data.todos().events(today()).filter(({ category }) => category && isFixed(category)).map(({ task, category }) => `${DAY_SIGN[iconOf(category)]} ${task.text}`);
/** What it is time for, like "🍅 18:42 Study", or "📌 Study" without a timer. A Pomodoro outside of all blocks has the name of its to-do. In free time it is the name of the app. */
function signOfNow(now) {
  if (now && now.phase !== PHASE.READY) return `${now.left === null ? SIGN[now.phase] : PAUSED} ${face(now)} ${isRest(now) ? 'Break' : timer.blockOf(now)?.task.text ?? workOf(now) ?? FOCUS}`;
  const name = nameOfNow();
  return name ? `${NO_TIMER} ${name}` : TITLE;
}
/** The title of the window. The extension in gnome/ reads it and shows its parts in the top bar of the computer. */
const titleOf = (now) => [signOfNow(now), ...specialDays()].map((part) => part.replaceAll(GAP, ' ')).join(GAP);
const passed = (now) => 1 - timer.leftOf(now) / now.whole;
const button = (action, label, cls = '') => `<button class="btn ${cls}" data-todo-do="${action}">${label}</button>`;

/** One small picture for each Pomodoro of a block, and a pale one for the one that runs. Without a block it is for those outside of all blocks. */
function treats(block, day, cls = '') {
  const now = timer.state();
  const id = block?.task.id ?? null;
  const count = timer.countOf(id, day);
  const isRunning = now?.phase === PHASE.FOCUS && now.day === day && now.block === id;
  if (!count && !isRunning) return '';
  return `<span class="treats ${cls}" role="img" aria-label="${plural(count, 'Pomodoro')} done">${'<i></i>'.repeat(count)}${isRunning ? '<i class="half"></i>' : ''}</span>`;
}

// ---------- the day ----------

function blockCard(block, at, items, { isNow, cls }) {
  const { task, day, isDone } = block;
  const inside = items.filter((item) => item.block === task.id);
  const inARow = task.repeat ? timesInARow(data.todos(), task, today()) : 0;
  const about = [hours(block), inARow > 1 ? `${inARow} in a row` : ''].filter(Boolean).join(' · ');
  const time = timer.minutesOf();
  const isOver = day < today() || (day === today() && block.end <= time);
  const isFilling = !isDone && isGoingOn(block, time);
  return `<li class="slot ${tint(block.category)} ${isNow ? 'is-now' : ''} ${isFilling ? 'filling' : ''} ${isDone ? 'done' : ''} ${cls}" data-id="${task.id}" data-day="${day}" ${hasLength(block) ? `data-drop="${day}" data-block="${task.id}"` : ''} style="--length: ${isDone ? 0 : block.end - block.start}${isFilling ? `; --over: ${(partOver(block, time) * 100).toFixed(1)}%` : ''}">
    ${tickBox(block, at)}<button class="name" data-todo-do="edit-block">${lengthTape(block)}${esc(task.text)}</button>
    <small class="hours">${about}${task.note ? icon('note', 'mark') : ''}${treats(block, day, 'small')}</small>
    ${hasLength(block) ? `<ul class="todos">${inside.map((item) => row(item, at)).join('')}</ul>${!isNow && !isDone && !isOver ? addForm(day, `Add to ${esc(task.text)}`, task.id) : ''}` : ''}</li>`;
}
/** A to-do that has a time. */
const timedCard = (item, at, cls) => `<li class="slot ${tint(item.category)} ${item.isDone ? 'done' : ''} ${cls}" data-id="${item.task.id}" data-day="${item.day}" style="--length: 0">${tickBox(item, at)}<button class="name" data-todo-do="edit">${esc(item.task.text)}${dayTag(item)}</button><small class="hours">${showTime(startOf(item))}${item.task.note ? icon('note', 'mark') : ''}${dayLink(item)}</small></li>`;
const startOf = (item) => item.start ?? toMinutes(item.task.time);
/** An event that has a time. */
const eventCard = (event) => `<li class="slot event ${tint(event.category)}" data-id="${event.task.id}" data-day="${event.day}" style="--length: 0">${eventSign(event)}<button class="name" data-todo-do="edit-event">${esc(event.task.text)}</button><small class="hours">${hours(event)}${event.task.note ? icon('note', 'mark') : ''}</small></li>`;

const ABOUT_BLOCKS = '<p>A time block is a part of your day for one thing, like “Study, 3:30 to 5:00 PM”. Put to-dos into it, or leave them in Any time.</p>';

/** `challenges` is the HTML of the challenges without a time. They are on top of the day. */
function dayPart(at, day, blocks, events, items, current, challenges) {
  const time = timer.minutesOf();
  const all = [...events, ...blocks, ...items.filter((item) => item.task.time && !item.block)].sort((a, b) => startOf(a) - startOf(b));
  const show = (item) => {
    if (isEvent(item.task)) return eventCard(item);
    const cls = isLeaving(item) ? LEAVING : '';
    return isBlock(item.task) ? blockCard(item, at, items, { isNow: item.task.id === current?.task.id, cls }) : timedCard(item, at, cls);
  };
  const endOf = (item) => item.end ?? startOf(item);
  const isLongOver = (item) => endOf(item) + FOLD_AFTER <= time;
  const isOver = (item) => day === today() && item.task.id !== current?.task.id && endOf(item) <= time;
  /** It was ticked just now, and goes to Earlier when its box has jumped. */
  const isLeaving = (item) => isOver(item) && !isLongOver(item) && item.isDone && at.popped.has(keyOf(item));
  const early = all.filter((item) => isOver(item) && (item.isDone || isLongOver(item)) && !isLeaving(item));
  const toTick = early.filter((item) => !isEvent(item.task));
  const list = (some) => `<ul class="plan">${some.map(show).join('')}</ul>`;
  return `<section class="plan-part" aria-label="The day">${challenges}${early.length ? `<button class="early" data-todo-do="early" aria-expanded="${isEarlyOpen}"><i></i>Earlier${toTick.length ? snacks(toTick.sort((a, b) => b.isDone - a.isDone), toTick.length) : ''}</button>${isEarlyOpen ? list(early) : ''}` : ''}${list(all.filter((item) => !early.includes(item)))}
    ${blocks.length ? '' : ABOUT_BLOCKS}<div class="row"><button class="link" data-todo-do="new-block" data-day="${day}">New time block</button><button class="link" data-todo-do="new-event" data-day="${day}">New event</button></div></section>`;
}

// ---------- moving ----------

const LEAVING = 'leaving'; // the class of a card that goes to Earlier in a moment
const GLIDE = { duration: 420, easing: 'cubic-bezier(.3, 1.25, .5, 1)' };
const FLY = { duration: 520, easing: 'cubic-bezier(.5, 0, .6, 1)', fill: 'forwards' };
const LAND = { delay: FLY.duration - 60, duration: 520, easing: 'ease-out', fill: 'backwards' };
const CALM = matchMedia('(prefers-reduced-motion: reduce)');

/** The cards of the day and the links below them. */
const partsOfDay = () => [...document.querySelectorAll('.plan-part .slot, .plan-part > .row')].map((el) => ({ el, id: el.dataset.id, place: el.getBoundingClientRect() }));

/** Lets a card that is no longer in the list fly into Earlier. */
function flyTo(face, { el, place }) {
  const to = face.getBoundingClientRect();
  const [x, y] = [to.left + to.width / 2 - place.left - place.width / 2, to.top + to.height / 2 - place.top - place.height / 2];
  Object.assign(el.style, { left: `${place.left}px`, top: `${place.top}px`, width: `${place.width}px` });
  el.classList.add('flying');
  el.inert = true;
  document.body.append(el);
  el.animate([{}, { scale: 1.04, rotate: '1.5deg', offset: 0.22 }, { opacity: 1, offset: 0.8 }, { translate: `${x}px ${y}px`, scale: 0.1, rotate: '-10deg', opacity: 0 }], FLY).finished.finally(() => el.remove());
}

/** Draws the screen. The cards glide to their new places, and those that are folded away fly into Earlier. */
function glide() {
  const before = new Map(partsOfDay().map((part) => [part.id, part]));
  draw();
  if (CALM.matches) return;
  for (const { el, id, place } of partsOfDay()) {
    const old = before.get(id);
    before.delete(id);
    if (!old) el.animate({ opacity: [0, 1], scale: [0.94, 1] }, GLIDE);
    else if (old.place.top !== place.top) el.animate({ translate: [`0 ${old.place.top - place.top}px`, '0 0'] }, GLIDE);
  }
  const box = document.querySelector('.early');
  if (!box || !before.size) return;
  const face = box.querySelector(':scope > i');
  for (const part of before.values()) flyTo(face, part);
  face.animate({ scale: [1, '1.3 .8', '.88 1.18', '1.08 .95', 1], rotate: ['0deg', '-8deg', '7deg', '-3deg', '0deg'] }, LAND);
  if (!isEarlyOpen && before.size === 1) [...box.querySelectorAll('.got')].at(-1)?.animate({ scale: [0, 1.5, 1], rotate: ['0deg', '-16deg', '0deg'] }, LAND);
}

// ---------- now ----------

const ring = (part, isResting) => `<div class="ring ${isResting ? 'rest' : ''}"><svg viewBox="0 0 220 220" aria-hidden="true"><circle class="back" cx="110" cy="110" r="${RADIUS}"/><circle class="part" cx="110" cy="110" r="${RADIUS}" stroke-dasharray="${AROUND}" stroke-dashoffset="${AROUND * (1 - part)}"/></svg><i></i></div>`;

const NOTHING_NEXT = 'Nothing more today';
const cheer = (words) => `<p class="cheer">${words}</p>`;
/** A small card with the block or event that comes next. */
const nextCard = (next) => `<small>Next up</small><span class="next ${tint(next.category)}">${next.category ? badge(next.category) : ''}<b>${esc(next.task.text)}</b><span class="length">${showTime(next.start)}</span></span>`;

/** What stands beside the ring, and the buttons below it: { words, part, clock, buttons }. */
function clockOf(now, block, next) {
  const start = button('timer-begin', 'Start a Pomodoro', 'primary');
  if (now) {
    const isPaused = now.left !== null;
    const work = esc(workOf(now) ?? FOCUS);
    const stop = button('timer-stop', 'Stop');
    const run = { part: passed(now), clock: face(now) };
    return {
      [PHASE.FOCUS]: () => ({ ...run, words: work, buttons: button('timer-pause', isPaused ? 'Go on' : 'Pause', 'primary') + stop }),
      [PHASE.BREAK]: () => ({ ...run, words: 'A short break. Stand up and drink some water.', buttons: button('timer-skip', 'Skip the break', 'primary') + stop }),
      [PHASE.LONG_BREAK]: () => ({ ...run, words: 'The long break. You did four!', buttons: button('timer-skip', 'Skip the break', 'primary') + stop }),
      [PHASE.READY]: () => ({ part: 1, words: 'The break is over. Ready?', buttons: button('timer-skip', 'Start', 'primary') + stop }),
    }[now.phase]();
  }
  if (!block) return { part: 0, words: next ? nextCard(next) : cheer(NOTHING_NEXT), buttons: start };
  if (block.isDone) return { part: 1, words: `${cheer('Yay, done!')}${next ? nextCard(next) : `<small>${NOTHING_NEXT}</small>`}`, buttons: start };
  const time = timer.minutesOf();
  const part = partOver(block, time);
  const words = `${showLength(Math.ceil(block.end - time))} left`;
  return { part, words, buttons: start + button('toggle', 'Done') };
}

/** Asks where the open to-dos of the blocks that are over go. `busy` is the id of the block with a Pomodoro that still runs. */
function leftOver(blocks, items, busy) {
  const time = timer.minutesOf();
  return blocks.filter((block) => (block.isDone || block.end <= time) && block.task.id !== busy).map((block) => {
    const { id, text } = block.task;
    const open = items.filter((item) => item.block === id && !item.isDone && !item.task.repeat);
    if (!open.length) return '';
    const [next, ...others] = blocks.filter((one) => hasLength(one) && !one.isDone && one.end > time && one.task.id !== id);
    const send = (to, label) => `<button class="btn" data-todo-do="send-left" data-to="${to}">${label}</button>`;
    const another = others.length ? `<select data-send-left aria-label="Another time block"><option value="" selected disabled>Another block</option>${others.map((one) => `<option value="${one.task.id}">${esc(one.task.text)} · ${hours(one)}</option>`).join('')}</select>` : '';
    return `<div class="choice" data-id="${id}" data-day="${block.day}"><p>${plural(open.length, 'to-do')} left in ${esc(text)}. Where to?</p><div class="row">${next ? send(next.task.id, esc(next.task.text)) : ''}${another}${send('', 'Any time')}${send(TOMORROW, 'Tomorrow')}</div></div>`;
  }).join('');
}
const TOMORROW = 'tomorrow';

function optionsPart() {
  const chosen = timer.options();
  const check = (name, label) => `<label class="check"><input type="checkbox" data-timer-option="${name}" data-key="option:${name}" ${chosen[name] ? 'checked' : ''}>${label}</label>`;
  return `<div class="options">${check('sound', 'Bell')}${timer.canNotify() ? check('notify', 'Notification') : ''}</div>
    ${chosen.sound && timer.state() && !timer.canRing() ? '<p><small>Press anywhere on this page once, so the browser lets the bell ring.</small></p>' : ''}`;
}

function nowPart(at, blocks, events, items, now, current) {
  const day = today();
  const time = timer.minutesOf();
  const next = [...blocks.filter((block) => hasLength(block) && !block.isDone), ...events].filter((item) => item.start > time).sort((a, b) => a.start - b.start)[0];
  const event = eventAt(events, time);
  const isFocus = now?.phase === PHASE.FOCUS;
  const inside = current ? items.filter((item) => item.block === current.task.id) : [];
  const { part, words, clock, buttons } = clockOf(now, current, next);
  const chosen = now?.task ?? null;
  const line = (item) => {
    const isChosen = item.task.id === chosen && !item.isDone;
    const count = data.todos().pomodoros(day).filter((one) => one.task_id === item.task.id).length;
    return row(item, at, { cls: isChosen ? 'chosen' : '', after: `${count ? `<span class="treats small" title="${plural(count, 'Pomodoro')}">${'<i></i>'.repeat(count)}</span>` : ''}${item.isDone || isChosen ? '' : `<button class="link" data-todo-do="work-on">${now ? 'Do this' : FOCUS}</button>`}` });
  };
  const shown = current ?? (isFocus ? null : event);
  const title = shown ? esc(shown.task.text) : isFocus ? FOCUS : 'Free time';
  const about = shown ? hours(shown) : next ? `until ${showTime(next.start)}` : '';
  const done = treats(current, day);
  return `<section class="now-sheet now-part" ${current ? `data-id="${current.task.id}" data-day="${day}" data-drop="${day}" data-block="${current.task.id}"` : ''}><header class="${tint(current?.category)}">${current ? tickBox(current, at) : ''}<h2>${title}</h2><span class="sub">${about}</span>${current ? lengthTape(current) : ''}</header>
    <div class="clock">${ring(part, now ? isRest(now) : !current || current.isDone)}<div><div class="doing">${words}</div>${clock ? `<div class="time">${clock}</div>` : ''}${done ? `<p class="treat-line">${done}</p>` : ''}</div></div>
    <div class="buttons">${buttons}</div>
    ${leftOver(blocks, items, isFocus ? now.block : null)}
    ${current ? `<ul class="todos">${inside.map(line).join('')}</ul>${addForm(day, `Add to ${title}`, current.task.id)}` : ''}
    ${optionsPart()}</section>`;
}

export function todayView(at) {
  const { day } = at;
  const list = data.todos();
  const isToday = day === today();
  const blocks = list.blocks(day);
  const items = list.on(day);
  const now = isToday ? timer.state() : null;
  const current = !isToday ? null : now?.phase === PHASE.FOCUS ? timer.blockOf(now) : timer.currentBlock();
  const [allDay, timed] = [list.events(day).filter(isAllDay), list.events(day).filter((event) => !isAllDay(event))];
  const free = items.filter((item) => !item.block && !item.task.time);
  const rows = (some) => some.map((item) => row(item, at, { cls: tint(item.category), after: isToday && !now && !item.isDone ? `<button class="link" data-todo-do="work-on">${FOCUS}</button>` : '' })).join('');
  const ofDay = free.filter((item) => isChallenge(item.task));
  const challenges = ofDay.length ? `<ul class="todos day-challenges">${rows(ofDay)}</ul>` : '';
  const anyTime = `<aside class="note any-time" data-drop="${day}" data-block=""><header><h3>Any time</h3></header><ul class="todos">${rows(free.filter((item) => !isChallenge(item.task)))}</ul>${addForm(day, 'Add a to-do', '')}</aside>`;
  return `<div class="page today-page"><div class="top"><h1>${showDay(day, at.isPhone ? { weekday: 'short', month: 'short', day: 'numeric' } : { weekday: 'long', month: 'long', day: 'numeric' })}</h1>${isToday ? '' : '<button class="btn" data-todo-do="to-today">Today</button>'}${step('back', 'step-day', 'The day before')}${step('next', 'step-day', 'The day after')}</div>
    ${planLines(allDay, at)}${isToday ? leftNotice(list.leftBefore(day), day) : ''}
    <div class="today-grid ${isToday ? '' : 'two'}">${dayPart(at, day, blocks, timed, items, current, challenges)}${isToday ? nowPart(at, blocks, timed, items, now, current) : ''}<div class="tiers">${goalsNote(GOAL.WEEK, day, at, false)}${goalsNote(GOAL.MONTH, day, at, false)}${anyTime}</div></div>${at.isPhone ? quick(day, 'Add a to-do', '') : ''}</div>`;
}

// ---------- adding and changing a block ----------

const ANOTHER = 'another';

/** `block` is null for a new one, and `usual` has what its form starts with. */
function blockSheet(block, usual = {}) {
  const { text = '', note = '' } = block?.task ?? usual;
  const { day } = block ?? usual;
  openSheet(block ? 'Edit' : 'New time block', `<form class="edit-todo" data-todo-form="save-block" ${block ? `data-id="${block.task.id}"` : ''} data-day="${day}">
    ${field('Name', 'text', { value: text, required: true, attrs: `maxlength="${MAX_LETTERS.TEXT}" autocomplete="off"` })}
    <div class="pair three-fields">${field('Day', 'day', { type: 'date', value: day, required: true })}${timeFields(block ?? usual, 'Empty for a moment, like “Wake up”')}</div>
    ${block?.task.repeat ? checkbox('only-day', 'Change the time only on this day', Boolean(block.own.time)) : ''}
    ${repeatField(block?.task ?? usual, day)}
    ${categoryField(block?.category ?? usual.category)}
    ${noteField(note)}
    <footer>${block ? '<button type="button" class="btn" data-todo-do="delete">Delete</button>' : `<button class="btn" value="${ANOTHER}">Save and add another</button>`}<button class="btn primary">Save</button></footer></form>`);
}
/** A new block starts where the last one of the day ends. */
function newBlock(day, usual = {}) {
  const start = data.todos().blocks(day).filter((block) => block.end < MIDNIGHT).at(-1)?.end;
  blockSheet(null, { ...usual, day, start, end: start === undefined ? undefined : Math.min(start + USUAL_LENGTH, MIDNIGHT) });
}

async function saveBlock(values, form, submitter) {
  const { id, day: oldDay } = form.dataset;
  const block = id ? data.todos().find(id, oldDay) : null;
  if (id && !block) throw new Error('This time block was deleted or moved on another device.');
  const [text, day] = [clean(values.get('text')), values.get('day')];
  if (!text) throw new Error('Write a name first.');
  const { time, minutes } = chosenTimes(values);
  const repeating = chosenRepeat(values);
  const row = { text, note: clean(values.get('note')), category_id: await chosenCategory(values, form), day, ...repeating, time, minutes };
  closeSheet();
  if (!block) {
    sayFirstDay(row);
    const adding = data.addTask(row);
    await doing(adding);
    if (submitter?.value === ANOTHER) newBlock((await adding).day, { ...repeating, category: data.todos().categories.find((one) => one.id === row.category_id) });
    return;
  }
  const isSamePattern = isSameRepeat(block.task, row);
  if (!isSamePattern) sayFirstDay(row);
  const isSame = row.repeat && isSamePattern && day === block.day; // it keeps its row and its days
  if (isSame && values.has('only-day')) {
    await doing(data.save(block, { ...row, time: block.task.time, minutes: block.task.minutes }));
    return doing(data.retime(block, time, minutes));
  }
  await doing(data.save(block, row));
  if (isSame && block.own.time) await doing(data.retime(block, null, null));
}

// ---------- what buttons do ----------

/** Moves the open to-dos of the block of `el` to the block `to`, to Any time when `to` is empty, or to tomorrow. */
function sendLeft(el, to) {
  const { task, day } = itemOf(el);
  const open = data.todos().on(day).filter((item) => item.block === task.id && !item.isDone && !item.task.repeat);
  return doing(Promise.all(open.map((item) => (to === TOMORROW ? data.moveTo(item, addDays(day, 1)) : data.moveTo(item, day, to || null)))));
}

const redraw = (change) => { change(); draw(); };

const actions = {
  early() { isEarlyOpen = !isEarlyOpen; glide(); },
  'new-block': ({ dataset }) => newBlock(dataset.day ?? today()),
  'edit-block': (el) => { const block = itemOf(el); if (block) blockSheet(block); },
  'timer-begin': () => redraw(timer.begin),
  'timer-pause': () => redraw(timer.pause),
  'timer-stop': () => redraw(timer.stop),
  'timer-skip': () => redraw(timer.next),
  /** Works on this to-do: in the Pomodoro that runs, or in a new one. */
  'work-on': (el) => redraw(() => {
    const { id } = itemOf(el).task;
    if (timer.state()) timer.workOn(id);
    else timer.begin(id);
  }),
  'send-left': (el) => sendLeft(el, el.dataset.to),
};

/** What only this app adds to the to-dos. */
export const more = { views: { [VIEW.TODAY]: todayView }, actions, forms: { 'save-block': saveBlock }, settled() { if (document.querySelector(`.plan-part .${LEAVING}`)) glide(); } };

const shown = () => document.querySelector(`[data-todo="${VIEW.TODAY}"]`);
let lastMinute = null;
/** Runs every second. Only the numbers change, and once a minute the whole screen. */
function show(isChanged) {
  const now = timer.state();
  document.title = titleOf(now);
  if (!shown()) return;
  const minute = toTime(Math.floor(timer.minutesOf()));
  if (isChanged || minute !== lastMinute) { lastMinute = minute; return glide(); }
  const clock = document.querySelector('.now-sheet .time');
  if (!now || !clock) return;
  clock.textContent = face(now);
  document.querySelector('.ring .part').setAttribute('stroke-dashoffset', AROUND * (1 - passed(now)));
}

/** Starts the timer. The to-dos have to be open already. */
export function start(problem) {
  document.addEventListener('change', async ({ target }) => {
    if ('sendLeft' in target.dataset) return sendLeft(target, target.value).catch(problem);
    const { timerOption } = target.dataset;
    if (!timerOption) return;
    if (timerOption === 'notify' && target.checked && !await timer.askToNotify()) {
      target.checked = false;
      return toast('Your browser does not allow notifications for this page. You can change that in the settings of the browser.', true);
    }
    timer.choose(timerOption, target.checked);
    draw();
  });
  timer.start({ show, problem });
}
