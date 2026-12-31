// The Today screen: the time blocks of a day, the Pomodoro timer, and the to-dos for any time.
import { addDays, showDay, today } from './dates.js';
import { closeSheet, esc, field, openSheet, plural, toast } from './parts.js';
import { blockAt, fits, shift } from './plan.js';
import * as timer from './timer.js';
import * as data from './todo-data.js';
import { MIDNIGHT, isBlock, toMinutes, toTime } from './todo-list.js';
import { MAX_LETTERS, VIEW } from './todo-rules.js';
import { timesInARow } from './todo-stats.js';
import { categoryField, chosenCategory, clean, doing, draw, itemOf, noteField, repeatField } from './todo-ui.js';
import { addForm, icon, leftNotice, quick, row, showLength, showTime, step, tickBox, tint } from './todo-views.js';

const { PHASE } = timer;
const LATE = 15; // minutes
const USUAL_LENGTH = 60; // of a new block
const FOLD_AFTER = 60; // what is over and not ticked stays in sight for so many minutes
const RADIUS = 100;
const AROUND = 2 * Math.PI * RADIUS;
const TITLE = document.title;

let isEarlyOpen = false;
let undo = null; // how to take back the last "15 min late": { day, moves: [{ id, own }] }

const hasLength = (block) => block.end > block.start;
const isRest = (now) => now.phase !== PHASE.FOCUS;
const face = (now) => { const seconds = Math.ceil(timer.leftOf(now) / 1000); return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':'); };
const passed = (now) => 1 - timer.leftOf(now) / now.whole;
const button = (action, label, cls = '') => `<button class="btn ${cls}" data-todo-do="${action}">${label}</button>`;

/** "3:30 – 5:00 PM" */
function hours({ start, end }) {
  if (start === end) return showTime(start);
  const [from, to] = [showTime(start), showTime(end)];
  return `${from.slice(-2) === to.slice(-2) ? from.slice(0, -3) : from} – ${to}`;
}

/** One small picture for each Pomodoro of a block: the finished ones, the one that runs, and those that still fit. */
function treats(block, day, cls = '') {
  const now = timer.state();
  const isOwn = now && now.day === day && now.block === (block?.task.id ?? null);
  const count = timer.countOf(block?.task.id ?? null, day);
  const time = timer.minutesOf();
  const isRunning = isOwn && now.phase === PHASE.FOCUS;
  let more = 0;
  if (block && !block.isDone && day >= today()) {
    if (isRunning) more = fits(time + timer.leftOf(now) / 60_000, block.end, count + 1, true);
    else if (isOwn && now.phase !== PHASE.READY) more = fits(time + timer.leftOf(now) / 60_000, block.end, count, false);
    else more = fits(day === today() ? Math.max(time, block.start) : block.start, block.end, count, false);
  }
  return `<span class="treats ${cls}" role="img" aria-label="${plural(count, 'Pomodoro')} done, ${more + isRunning} to go">${'<i></i>'.repeat(count)}${isRunning ? '<i class="half"></i>' : ''}${'<i class="next"></i>'.repeat(more)}</span>`;
}

// ---------- the day ----------

function blockCard(block, at, items, { isNow }) {
  const { task, day, isDone } = block;
  const inside = items.filter((item) => item.block === task.id);
  const inARow = task.repeat ? timesInARow(data.todos(), task, today()) : 0;
  const about = [hours(block), inARow > 1 ? `${inARow} in a row` : '', task.is_fixed ? 'fixed' : ''].filter(Boolean).join(' · ');
  const isOver = day < today() || (day === today() && block.end <= timer.minutesOf());
  return `<li class="slot ${tint(block.category)} ${isNow ? 'is-now' : ''} ${isDone ? 'done' : ''}" data-id="${task.id}" data-day="${day}" data-drop="${day}" data-block="${task.id}" style="--length: ${isDone ? 0 : block.end - block.start}">
    ${tickBox(block, at)}<button class="name" data-todo-do="edit-block">${esc(task.text)}</button>${task.has_timer ? treats(block, day, 'small') : ''}
    <small class="hours">${about}${task.note ? icon('note', 'mark') : ''}</small>
    ${isNow ? '' : `<ul class="todos">${inside.map((item) => row(item, at)).join('')}</ul>${task.has_timer && !isDone && !isOver ? addForm(day, `Add to ${esc(task.text)}`, task.id) : ''}`}</li>`;
}
/** Something without a length, like "Wake up", or a to-do that has a time. */
const moment = (item, at) => `<li class="moment ${item.isDone ? 'done' : ''}" data-id="${item.task.id}" data-day="${item.day}">${tickBox(item, at)}<button class="name" data-todo-do="${isBlock(item.task) ? 'edit-block' : 'edit'}">${esc(item.task.text)}</button><small>${showTime(startOf(item))}</small></li>`;
const startOf = (item) => item.start ?? toMinutes(item.task.time);

function dayPart(at, day, blocks, items, current) {
  const time = timer.minutesOf();
  const all = [...blocks, ...items.filter((item) => item.task.time && !item.block)].sort((a, b) => startOf(a) - startOf(b));
  const show = (item) => (isBlock(item.task) && hasLength(item) ? blockCard(item, at, items, { isNow: item.task.id === current?.task.id }) : moment(item, at));
  const isEarly = (item) => {
    const end = item.end ?? startOf(item);
    return day === today() && item.task.id !== current?.task.id && end <= time && (item.isDone || end + FOLD_AFTER <= time);
  };
  const early = all.filter(isEarly);
  const list = (some) => `<ul class="plan">${some.map(show).join('')}</ul>`;
  return `<section class="plan-part" aria-label="Time blocks">${early.length ? `<button class="early" data-todo-do="early" aria-expanded="${isEarlyOpen}">Earlier: ${early.filter((item) => item.isDone).length} of ${early.length} done</button>${isEarlyOpen ? list(early) : ''}` : ''}${list(all.filter((item) => !isEarly(item)))}
    <button class="link" data-todo-do="new-block" data-day="${day}">New time block</button></section>`;
}

// ---------- now ----------

const ring = (part, isResting) => `<div class="ring ${isResting ? 'rest' : ''}"><svg viewBox="0 0 220 220" aria-hidden="true"><circle class="back" cx="110" cy="110" r="${RADIUS}"/><circle class="part" cx="110" cy="110" r="${RADIUS}" stroke-dasharray="${AROUND}" stroke-dashoffset="${AROUND * (1 - part)}"/></svg><i></i></div>`;

/** What stands beside the ring, and the buttons below it: { words, part, clock, buttons }. */
function clockOf(now, block, next) {
  const late = block ? button('late', `${LATE} min late`) : '';
  const nextWords = next ? `Next: ${esc(next.task.text)} at ${showTime(next.start)}` : 'Nothing more is planned today.';
  if (now) {
    const chosen = now.task && data.todos().find(now.task, now.day);
    const isPaused = now.left !== null;
    const work = chosen && !chosen.isDone ? esc(chosen.task.text) : 'Focus';
    const stop = button('timer-stop', 'Stop');
    const run = { part: passed(now), clock: face(now) };
    return {
      [PHASE.FOCUS]: () => ({ ...run, words: work, buttons: button('timer-pause', isPaused ? 'Go on' : 'Pause', 'primary') + late + stop }),
      [PHASE.BREAK]: () => ({ ...run, words: 'A short break. Stand up and drink some water.', buttons: button('timer-skip', 'Skip the break', 'primary') + late + stop }),
      [PHASE.LONG_BREAK]: () => ({ ...run, words: 'The long break. You did four!', buttons: button('timer-skip', 'Skip the break', 'primary') + late + stop }),
      [PHASE.READY]: () => ({ part: 1, words: 'The break is over. Ready?', buttons: button('timer-skip', 'Start', 'primary') + late + stop }),
    }[now.phase]();
  }
  if (!block) return { part: 0, words: nextWords, buttons: '' };
  if (block.isDone) return { part: 1, words: `${esc(block.task.text)} is finished.<br>${nextWords}`, buttons: '' };
  const time = timer.minutesOf();
  const part = (time - block.start) / (block.end - block.start);
  const words = `${showLength(Math.ceil(block.end - time))} left`;
  return { part, words, buttons: (block.task.has_timer ? button('timer-begin', 'Start', 'primary') : button('toggle', 'Done', 'primary')) + late };
}

/** Asks where the open to-dos of the blocks that are over go. */
function leftOver(blocks, items, now) {
  const time = timer.minutesOf();
  return blocks.filter((block) => (block.isDone || block.end <= time) && block.task.id !== now?.block).map((block) => {
    const { id, text } = block.task;
    const open = items.filter((item) => item.block === id && !item.isDone && !item.task.repeat);
    if (!open.length) return '';
    const next = blocks.find((one) => one.task.has_timer && !one.isDone && one.end > time && one.task.id !== id);
    const send = (to, label) => `<button class="btn" data-todo-do="send-left" data-to="${to}">${label}</button>`;
    return `<div class="choice" data-id="${id}" data-day="${block.day}"><p>${plural(open.length, 'to-do')} left in ${esc(text)}. Where to?</p><div class="row">${next ? send(next.task.id, esc(next.task.text)) : ''}${send('', 'Any time')}${send(TOMORROW, 'Tomorrow')}</div></div>`;
  }).join('');
}
const TOMORROW = 'tomorrow';

function optionsPart() {
  const chosen = timer.options();
  const check = (name, label) => `<label class="check"><input type="checkbox" data-timer-option="${name}" data-key="option:${name}" ${chosen[name] ? 'checked' : ''}>${label}</label>`;
  return `<div class="options">${check('auto', 'Start by itself')}${check('sound', 'Bell')}${timer.canNotify() ? check('notify', 'Notification') : ''}</div>
    ${chosen.sound && timer.state() && !timer.canRing() ? '<p><small>Press anywhere on this page once, so the browser lets the bell ring.</small></p>' : ''}`;
}

function nowPart(at, blocks, items, now, current) {
  const day = today();
  const time = timer.minutesOf();
  const next = blocks.find((block) => hasLength(block) && !block.isDone && block.start > time);
  const inside = current ? items.filter((item) => item.block === current.task.id) : [];
  const { part, words, clock, buttons } = clockOf(now, current, next);
  const isTimed = Boolean(now) || (current?.task.has_timer && !current.isDone);
  const chosen = now?.task ?? null;
  const line = (item) => {
    const isChosen = item.task.id === chosen && !item.isDone;
    const count = data.todos().pomodoros(day).filter((one) => one.task_id === item.task.id).length;
    return row(item, at, { cls: isChosen ? 'chosen' : '', after: `${count ? `<span class="treats small" title="${plural(count, 'Pomodoro')}">${'<i></i>'.repeat(count)}</span>` : ''}${isTimed && !item.isDone && !isChosen ? '<button class="link" data-todo-do="work-on">Do this</button>' : ''}` });
  };
  const title = current ? esc(current.task.text) : now ? 'Focus' : 'Free time';
  const about = current ? hours(current) : next ? `until ${showTime(next.start)}` : '';
  const isUndo = undo?.day === day;
  return `<section class="now-sheet now-part" ${current ? `data-id="${current.task.id}" data-day="${day}" data-drop="${day}" data-block="${current.task.id}"` : ''}><header>${current ? tickBox(current, at) : ''}<h2>${title}</h2><span class="sub">${about}</span></header>
    <div class="clock">${ring(part, now ? isRest(now) : !current || current.isDone)}<div><p class="doing">${words}</p>${clock ? `<div class="time">${clock}</div>` : ''}${current?.task.has_timer || now ? `<p class="treat-line">${treats(current, day)}</p>` : ''}</div></div>
    ${buttons || isUndo ? `<div class="buttons">${buttons}${isUndo ? '<button class="link" data-todo-do="undo-late">Undo the delay</button>' : ''}</div>` : ''}
    ${leftOver(blocks, items, now)}
    ${current ? `<ul class="todos">${inside.map(line).join('')}</ul>${addForm(day, `Add to ${title}`, current.task.id)}` : ''}
    ${now || blocks.some((block) => block.task.has_timer) ? optionsPart() : ''}</section>`;
}

const EMPTY = `<section class="now-sheet now-part first-block"><h2>Plan your day in blocks</h2><p>A time block is a part of your day for one thing, like “Study, 3:30 to 5:00 PM”. Put to-dos into it, or leave them in Any time. A block can run the Pomodoro timer for you.</p><div class="buttons"><button class="btn primary" data-todo-do="new-block">New time block</button></div></section>`;

export function todayView(at) {
  const { day } = at;
  const list = data.todos();
  const isToday = day === today();
  const blocks = list.blocks(day);
  const items = list.on(day);
  const now = isToday ? timer.state() : null;
  const current = now ? timer.blockOf(now) : isToday ? blockAt(blocks, timer.minutesOf()) : null;
  const canFocus = isToday && !now && !(current?.task.has_timer && !current.isDone);
  const free = items.filter((item) => !item.block && !item.task.time);
  const anyTime = `<aside class="note any-time" data-drop="${day}" data-block=""><header><h3>Any time</h3></header><ul class="todos">${free.map((item) => row(item, at, { after: canFocus && !item.isDone ? '<button class="link" data-todo-do="work-on">Focus</button>' : '' })).join('')}</ul>${addForm(day, 'Add a to-do', '')}</aside>`;
  const middle = blocks.length ? (isToday ? nowPart(at, blocks, items, now, current) : '') : EMPTY;
  return `<div class="page today-page"><div class="top"><h1>${showDay(day, at.isPhone ? { weekday: 'short', month: 'short', day: 'numeric' } : { weekday: 'long', month: 'long', day: 'numeric' })}</h1>${isToday ? '' : '<button class="btn" data-todo-do="to-today">Today</button>'}${step('back', 'step-day', 'The day before')}${step('next', 'step-day', 'The day after')}</div>
    ${isToday ? leftNotice(list.leftBefore(day), day) : ''}
    <div class="today-grid ${middle ? '' : 'two'}">${blocks.length || items.some((item) => item.task.time) ? dayPart(at, day, blocks, items, current) : ''}${middle}${anyTime}</div>${at.isPhone ? quick(day, 'Add a to-do', '') : ''}</div>`;
}

// ---------- adding and changing a block ----------

const ANOTHER = 'another';
const checkbox = (name, label, isOn) => `<label class="check"><input type="checkbox" name="${name}" ${isOn ? 'checked' : ''}>${label}</label>`;

/** `block` is null for a new one, and `usual` has what its form starts with. */
function blockSheet(block, usual = {}) {
  const { text = '', note = '', repeat = null, has_timer = false, is_fixed = false } = block?.task ?? usual;
  const { day, start, end } = block ?? usual;
  const asTime = (minutes) => (minutes === undefined ? '' : toTime(minutes % MIDNIGHT));
  openSheet(block ? 'Edit' : 'New time block', `<form class="edit-todo" data-todo-form="save-block" ${block ? `data-id="${block.task.id}"` : ''} data-day="${day}">
    ${field('Name', 'text', { value: text, required: true, attrs: `maxlength="${MAX_LETTERS.TEXT}" autocomplete="off"` })}
    <div class="pair three-fields">${field('Day', 'day', { type: 'date', value: day, required: true })}${field('From', 'from', { type: 'time', value: asTime(start), required: true })}${field('To', 'to', { type: 'time', value: start === end ? '' : asTime(end), hint: 'Empty for a moment, like “Wake up”' })}</div>
    <div>${checkbox('timer', 'Run the Pomodoro timer', has_timer)}${checkbox('fixed', 'Fixed time: it does not move when I am late', is_fixed)}${block?.task.repeat ? checkbox('only-day', 'Change the time only on this day', Boolean(block.own.time)) : ''}</div>
    ${repeatField(repeat)}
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
  const [text, day, from, to] = [clean(values.get('text')), values.get('day'), values.get('from'), values.get('to')];
  if (!text) throw new Error('Write a name first.');
  const start = toMinutes(from);
  const end = to ? toMinutes(to) || MIDNIGHT : start;
  if (to && end <= start) throw new Error('The end has to be after the start. A block that goes past midnight needs a second block on the next day.');
  const repeat = values.get('repeat') || null;
  const [time, minutes] = [toTime(start), end - start];
  const row = { text, note: clean(values.get('note')), category_id: await chosenCategory(values), has_timer: values.has('timer') && end > start, is_fixed: values.has('fixed'), day, repeat, time, minutes };
  closeSheet();
  if (!block) {
    await doing(data.addTask(row));
    if (submitter?.value === ANOTHER) newBlock(day, { repeat, category: data.todos().categories.find((one) => one.id === row.category_id) });
    return;
  }
  const isSame = block.task.repeat && repeat === block.task.repeat && day === block.day; // it keeps its row and its days
  if (isSame && values.has('only-day')) {
    await doing(data.save(block, { ...row, time: block.task.time, minutes: block.task.minutes }));
    return doing(data.retime(block, time, minutes));
  }
  await doing(data.save(block, row));
  if (isSame && block.own.time) await doing(data.retime(block, null, null));
}

// ---------- what buttons do ----------

const redraw = (change) => { change(); draw(); };

const actions = {
  early: () => redraw(() => { isEarlyOpen = !isEarlyOpen; }),
  'new-block': ({ dataset }) => newBlock(dataset.day ?? today()),
  'edit-block': (el) => { const block = itemOf(el); if (block) blockSheet(block); },
  'timer-begin': (el) => redraw(() => { const { task, day } = itemOf(el); timer.begin({ block: task.id, day }); }),
  'timer-pause': () => redraw(timer.pause),
  'timer-stop': () => redraw(timer.stop),
  'timer-skip': () => redraw(() => timer.begin(timer.state())),
  /** Works on this to-do: in the Pomodoro that runs, or in a new one. */
  'work-on': (el) => redraw(() => {
    const { task, day, block } = itemOf(el);
    if (timer.state()) return timer.workOn(task.id);
    const time = timer.minutesOf();
    const next = data.todos().blocks(day).find((one) => hasLength(one) && !one.isDone && one.start > time);
    timer.begin({ block, day, task: task.id, until: next?.start ?? MIDNIGHT });
  }),
  late(el) {
    const block = itemOf(el);
    const { moves, wall } = shift(data.todos().blocks(block.day), block, LATE);
    const place = wall ? `${wall.task.text} at ${showTime(wall.start)}` : 'midnight';
    if (!moves) return toast(`There is no more room before ${place}.`);
    undo = { day: block.day, moves: moves.map(({ item }) => ({ id: item.task.id, own: item.own })) };
    toast(moves.length > 1 ? `${block.task.text} is ${LATE} minutes longer, and what comes after it moved.` : `${block.task.text} is ${LATE} minutes longer.`);
    return doing(Promise.all(moves.map(({ item, start, end }) => data.retime(item, toTime(start), end - start))));
  },
  'undo-late'() {
    const { day, moves } = undo;
    undo = null;
    return doing(Promise.all(moves.map(({ id, own }) => { const block = data.todos().find(id, day); return block && data.retime(block, own.time, own.minutes); })));
  },
  'send-left'(el) {
    const { task, day } = itemOf(el);
    const { to } = el.dataset;
    const open = data.todos().on(day).filter((item) => item.block === task.id && !item.isDone && !item.task.repeat);
    return doing(Promise.all(open.map((item) => (to === TOMORROW ? data.moveTo(item, addDays(day, 1)) : data.moveTo(item, day, to || null)))));
  },
};

/** What only this app adds to the to-dos. */
export const more = { views: { [VIEW.TODAY]: todayView }, actions, forms: { 'save-block': saveBlock } };

const shown = () => document.querySelector(`[data-todo="${VIEW.TODAY}"]`);
let lastMinute = null;
/** Runs every second. Only the numbers change, and once a minute the whole screen. */
function show(isChanged) {
  const now = timer.state();
  document.title = now && now.phase !== PHASE.READY ? `${face(now)} ${timer.blockOf(now)?.task.text ?? 'Focus'}` : TITLE;
  if (!shown()) return;
  const minute = toTime(Math.floor(timer.minutesOf()));
  if (isChanged || minute !== lastMinute) { lastMinute = minute; return draw(); }
  const clock = document.querySelector('.now-sheet .time');
  if (!now || !clock) return;
  clock.textContent = face(now);
  document.querySelector('.ring .part').setAttribute('stroke-dashoffset', AROUND * (1 - passed(now)));
}

/** Starts the timer. The to-dos have to be open already. */
export function start(problem) {
  document.addEventListener('change', async ({ target }) => {
    const { timerOption } = target.dataset;
    if (!timerOption) return;
    if (timerOption === 'notify' && target.checked && !await timer.askToNotify()) {
      target.checked = false;
      return toast('Your browser does not allow notifications for this page. You can change that in the settings of the browser.', true);
    }
    timer.choose(timerOption, target.checked);
    draw();
  });
  timer.start({ show, isOpen: shown, problem });
}
