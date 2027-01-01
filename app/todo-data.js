// The to-dos: keeps them on this device, changes them, and keeps them in step with the database.
// A change shows at once. It waits on this device until the database has it, so everything also works without internet.
import { openBoxes } from './boxes.js';
import { addDays, today } from './dates.js';
import { HTTP, isOffline } from './supa.js';
import { createList, firstDayOf, isBlock, isSameRepeat, markKey } from './todo-list.js';
import { NO_GOAL, STATE, TABLE, colorOf } from './todo-rules.js';

const BOX = { ROWS: 'rows', WAITING: 'waiting', ABOUT: 'about' };
const VERSION = 1;
// What the box ABOUT has: the account that the rows belong to, the colors you picked and removed, and for each table the time of the newest row that was asked for.
const OWNER = 'owner';
const COLORS = 'colors';
const REMOVED_COLORS = 'removed-colors';
const MAX_COLORS = 16; // so many of the colors you picked are remembered
const seenOf = (table) => `seen/${table}`;
const SEND_MS = 300; // changes that follow each other quickly are sent together
const OVERLAP_MS = 60_000; // asks again for the last minute, so no change that was saved at the same moment is missed
const REFUSED = [HTTP.BAD_REQUEST, HTTP.CONFLICT]; // the database will never take this change

const NO_COLUMN = 'PGRST204'; // how the database says that a column is missing
/** True when the tables in the database are missing or from an older version of the app. */
const isOldDatabase = (err) => err.status === HTTP.NOT_FOUND || err.code === NO_COLUMN;

const byId = { keyOf: (row) => row.id, about: ({ id }) => ({ id }), filter: (row) => `id=eq.${row.id}`, order: 'updated_at,id' };
// In this order they are sent, because a to-do needs its category, and a mark and a Pomodoro need their to-do.
const KINDS = {
  [TABLE.CATEGORIES]: byId,
  [TABLE.TASKS]: byId,
  [TABLE.MARKS]: { keyOf: (row) => markKey(row.task_id, row.day), about: ({ task_id, day }) => ({ task_id, day }), filter: (row) => `task_id=eq.${row.task_id}&day=eq.${row.day}`, order: 'updated_at,task_id,day' },
  [TABLE.POMODOROS]: byId,
};

let db;
let boxes;
let onChange;
const saved = new Map(); // "table/key" -> { id, table, row }: what the database has
const waiting = new Map(); // "table/key" -> { id, table, about, patch, isNew, stamp }: what it does not have yet
let picked = []; // the colors you picked on this device, the newest first
let removed = []; // the colors you do not want to see any more. A category can still have one
let list = null; // the to-dos sorted by day, made again after each change
export let isOnline = true;
/** What stops the to-dos from being saved, as text for the screen, or an empty text. */
export let trouble = '';

const idOf = (table, row) => `${table}/${KINDS[table].keyOf(row)}`;

/** The rows of a table with the changes that are still waiting. */
function rowsOf(table) {
  const rows = [];
  for (const { id, table: own, row } of saved.values()) if (own === table) rows.push({ ...row, ...waiting.get(id)?.patch });
  for (const { id, table: own, about, patch } of waiting.values()) if (own === table && !saved.has(id)) rows.push({ ...about, ...patch });
  return rows;
}
/** The to-dos sorted by day. */
export const todos = () => (list ??= createList(rowsOf(TABLE.TASKS), rowsOf(TABLE.MARKS), rowsOf(TABLE.CATEGORIES), rowsOf(TABLE.POMODOROS)));

// ---------- opening ----------

/** Opens the copies on this device. `name` is the name of the boxes, and `changed` runs when something new came from the database. */
export async function open({ client, name, changed }) {
  db = client;
  onChange = changed;
  boxes = openBoxes(name, VERSION, Object.values(BOX));
  // One account per device: what another account left is removed first.
  if (await boxes.get(BOX.ABOUT, OWNER) !== db.user.id) {
    await boxes.clear();
    await boxes.put(BOX.ABOUT, OWNER, db.user.id);
  }
  picked = await boxes.get(BOX.ABOUT, COLORS) ?? [];
  removed = await boxes.get(BOX.ABOUT, REMOVED_COLORS) ?? [];
  for (const one of await boxes.all(BOX.ROWS)) saved.set(one.id, one);
  for (const one of await boxes.all(BOX.WAITING)) waiting.set(one.id, one);
}

/** How many changes the database does not have yet. */
export const countWaiting = () => waiting.size;

/** Removes the to-dos from this device. They stay in the database. */
export async function forget() {
  clearTimeout(timer);
  await running?.catch(() => {});
  saved.clear();
  waiting.clear();
  picked = [];
  removed = [];
  list = null;
  await boxes.clear();
}

// ---------- keeping in step ----------

let running = null;
let timer;
/** Sends what is waiting and gets what is new. */
export const sync = () => (running ??= work().finally(() => { running = null; }));

async function work() {
  try {
    const refused = await sendAll();
    if (await fetchNew()) { list = null; onChange(); }
    isOnline = true;
    trouble = '';
    if (refused) throw new Error(`The database did not take a change: ${refused.message}`);
  } catch (err) {
    if (isOffline(err)) isOnline = false;
    else if (isOldDatabase(err)) trouble = 'The to-do tables are missing in your database, or they are older than this app. Paste the file with the to-do tables into Supabase → SQL Editor and run it. Until then your changes are kept only on this device.';
    else throw err;
    onChange();
  }
}
function sendSoon() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    await running?.catch(() => {}); // its own problem is shown already
    sync().catch(onProblem);
  }, SEND_MS);
}
let onProblem = console.error;
/** Says what to do with a problem that comes up while nobody waits for the answer. */
export const reportTo = (report) => { onProblem = report; };

/** Sends the waiting changes. Returns the error of a change that the database refused. */
async function sendAll() {
  let refused = null;
  for (const table of Object.keys(KINDS)) {
    // A block goes before the to-dos that are in it.
    for (const change of [...waiting.values()].filter((one) => one.table === table).sort((a, b) => Boolean(a.patch.block_id) - Boolean(b.patch.block_id))) {
      let isTaken = true;
      try { await keepRow(table, await send(change)); } catch (err) {
        if (!REFUSED.includes(err.status) || isOldDatabase(err)) throw err;
        refused = err;
        isTaken = false;
      }
      // Another change of the same row can have come in the meantime. It is sent the next time.
      const now = waiting.get(change.id);
      if (now.stamp === change.stamp) {
        waiting.delete(change.id);
        await boxes.remove(BOX.WAITING, change.id);
      } else if (isTaken) await keepWaiting({ ...now, isNew: false });
      list = null;
    }
  }
  if (refused) onChange(); // the screen still shows the change that was refused
  return refused;
}
async function send({ table, about, patch, isNew }) {
  let row = null;
  // The row can be there already, when the answer to the last try got lost on the way.
  if (isNew) try { row = await db.insert(table, { ...about, ...patch }); } catch (err) { if (err.status !== HTTP.CONFLICT) throw err; }
  row ??= await db.update(table, KINDS[table].filter(about), patch);
  if (!row) throw Object.assign(new Error('it is not there any more.'), { status: HTTP.CONFLICT });
  return row;
}

async function fetchNew() {
  let isNew = false;
  for (const [table, { order }] of Object.entries(KINDS)) {
    const seen = await boxes.get(BOX.ABOUT, seenOf(table));
    const since = seen ? `&updated_at=gte.${new Date(new Date(seen).getTime() - OVERLAP_MS).toISOString()}` : '';
    const rows = await db.select(table, `user_id=eq.${db.user.id}${since}&order=${order}`);
    for (const row of rows) {
      if (saved.get(idOf(table, row))?.row.updated_at === row.updated_at) continue;
      await keepRow(table, row);
      isNew = true;
    }
    if (rows.length) await boxes.put(BOX.ABOUT, seenOf(table), rows.at(-1).updated_at);
  }
  return isNew;
}
async function keepRow(table, row) {
  const one = { id: idOf(table, row), table, row };
  saved.set(one.id, one);
  await boxes.put(BOX.ROWS, one.id, one);
}

// ---------- changing ----------

async function keepWaiting(change) {
  waiting.set(change.id, change);
  await boxes.put(BOX.WAITING, change.id, change);
}
/** Changes some columns of a row, or adds the row. The screen can show it at once, before the promise is done. */
async function change(table, row, patch) {
  const id = idOf(table, row);
  const before = waiting.get(id);
  list = null;
  await keepWaiting({ id, table, about: KINDS[table].about(row), patch: { ...before?.patch, ...patch }, isNew: before?.isNew ?? !saved.has(id), stamp: crypto.randomUUID() });
  sendSoon();
}

let lastPosition = 0;
/** A position after all others. */
const atTheEnd = () => (lastPosition = Math.max(lastPosition + 1, Date.now()));
const EMPTY = { note: '', day: null, time: null, category_id: null, repeat: null, every: null, weekdays: null, dates: null, until: null, done_on: null, minutes: null, block_id: null, is_event: false, no_year: false, ...NO_GOAL, is_deleted: false };

/** Adds a to-do, a time block when it has `minutes`, or an event when it has `is_event`. One that repeats starts on the first day when it comes. */
export async function addTask(values) {
  const task = { ...EMPTY, position: atTheEnd(), ...values, id: crypto.randomUUID() };
  task.day = firstDayOf(task);
  const { id, ...columns } = task;
  await change(TABLE.TASKS, { id }, columns);
  return task;
}
const mark = (task, day, state) => change(TABLE.MARKS, { task_id: task.id, day }, { state });
const doneOn = (isDone) => (isDone ? today() : null);

/** Adds a to-do with only its words. `goal` has the columns of a goal: { goal, goal_from }. */
export const add = (text, day, categoryId, blockId = null, goal = NO_GOAL) => addTask({ text, day, category_id: categoryId, block_id: blockId, ...goal });

export const tick = ({ task, day }, isDone) => (task.repeat ? mark(task, day, isDone ? STATE.DONE : STATE.OPEN) : change(TABLE.TASKS, task, { done_on: doneOn(isDone) }));

/** The to-dos of a block on one day go with it to another block or day. Those that repeat stay. */
const carry = (block, day, to, toDay) => Promise.all(todos().on(day).filter(({ task }) => task.block_id === block.id && !task.repeat).map(({ task }) => change(TABLE.TASKS, task, { block_id: to.id, day: toDay })));

/** Takes one day out of a repeating to-do and puts it on another day, as a to-do of its own. */
async function moveOne({ task, day, isDone }, to, position = atTheEnd(), blockId = task.block_id) {
  const { text, note, time, category_id, minutes, is_event } = task;
  const [moved] = await Promise.all([addTask({ text, note, time, category_id, minutes, is_event, block_id: blockId, day: to, done_on: doneOn(isDone), position }), mark(task, day, STATE.SKIPPED)]);
  if (isBlock(task)) await carry(task, day, moved, to);
}

/** The column for the block of a to-do. It stays as it is when no block is given; null takes the to-do out of its block. */
const inBlock = (blockId) => (blockId === undefined ? {} : { block_id: blockId });

/** Moves a to-do to a day, or to the Inbox with null, and into a block of that day when one is given. */
export function moveTo(item, day, blockId) {
  if (item.day === day) return change(TABLE.TASKS, item.task, { position: atTheEnd(), ...inBlock(blockId) });
  return item.task.repeat ? moveOne(item, day, atTheEnd(), blockId) : change(TABLE.TASKS, item.task, { day, position: atTheEnd(), ...inBlock(blockId) });
}

/** Moves a goal to the week or month that starts on `from`. A day before that is taken off. */
export const moveGoal = ({ task, day }, from) => change(TABLE.TASKS, task, { goal_from: from, ...(day && day < from ? { day: null, block_id: null } : {}) });

/** Gives a time block another time on this day only: "15:30" and its minutes. With null a repeating one gets its usual time back. */
export function retime({ task, day, isDone }, time, minutes) {
  if (!task.repeat) return change(TABLE.TASKS, task, { time, minutes });
  return change(TABLE.MARKS, { task_id: task.id, day }, { state: isDone ? STATE.DONE : STATE.OPEN, time, minutes });
}

/** Saves a finished Pomodoro. With the same id it is saved only once. */
export const addPomodoro = ({ id, ...columns }) => change(TABLE.POMODOROS, { id }, columns);

const CLOSE = 1e-4; // positions that are closer than this have no room between them
/**
 * Puts a to-do on a day between two others, `above` and `below`. Each can be null at an end of the list. `blockId` is like in moveTo.
 * With `goal`, the columns { goal, goal_from }, the list is the one of these goals, and the to-do becomes one of them.
 */
export async function place(item, day, above, below, blockId, goal = null) {
  let position;
  if (!above && !below) position = item.task.position;
  else if (!above) position = below.task.position - 1;
  else if (!below) position = above.task.position + 1;
  else {
    if (below.task.position - above.task.position < CLOSE) return spread(item, day, below, blockId, goal);
    position = (above.task.position + below.task.position) / 2;
  }
  if (item.day !== day && item.task.repeat) return moveOne(item, day, position, blockId);
  return change(TABLE.TASKS, item.task, { position, ...(item.day === day ? {} : { day }), ...inBlock(blockId), ...goal });
}
/** Numbers a whole list again, so there is room between its to-dos, and puts the item before `below`. */
async function spread(item, day, below, blockId, goal) {
  const inList = goal ? todos().goals(goal.goal, goal.goal_from) : day ? todos().on(day) : todos().inbox();
  const others = inList.filter((one) => one.task.id !== item.task.id);
  const from = others[0].task.position;
  await Promise.all(others.map(({ task }, i) => change(TABLE.TASKS, task, { position: from + 2 * i })));
  const at = others.findIndex((one) => one.task.id === below.task.id);
  const position = from + 2 * at - 1;
  if (item.day !== day && item.task.repeat) return moveOne(item, day, position, blockId);
  return change(TABLE.TASKS, item.task, { day: item.task.repeat ? item.task.day : day, position, ...inBlock(blockId), ...goal });
}

/**
 * Saves what was typed for a to-do: { text, note, time, category_id, day, repeat, every, weekdays, dates }, and for a time block or an event also { minutes }.
 * A new day moves only this one of something that repeats, or with `andLater` also all later ones.
 */
export async function save(item, values, andLater = false) {
  const { task, day, isDone } = item;
  const { day: newDay, repeat, every = null, weekdays, dates = null, ...words } = values;
  const first = firstDayOf(values);
  if (!task.repeat) {
    if (isBlock(task) && first !== day) await carry(task, day, task, first);
    if (!repeat) return change(TABLE.TASKS, task, { ...words, day: newDay });
    await change(TABLE.TASKS, task, { ...words, day: first, repeat, every, weekdays, dates, done_on: null });
    return isDone && first === newDay ? mark(task, first, STATE.DONE) : undefined;
  }
  // The words belong to all of its days.
  const movesAll = andLater && newDay !== day;
  if (isSameRepeat(task, values) && !movesAll) {
    await change(TABLE.TASKS, task, words);
    return newDay === day ? undefined : moveOne({ ...item, task: { ...task, ...words } }, newDay);
  }
  // It repeats in another way, or on other days, from this day on. The days before stay as they were.
  const next = { ...words, day: first, repeat, every, weekdays, dates, until: null, done_on: repeat ? null : doneOn(isDone) };
  let after = task;
  if (isBlock(task) && first !== day) await carry(task, day, task, first);
  if (day === task.day) await change(TABLE.TASKS, task, next);
  else {
    await change(TABLE.TASKS, task, { until: addDays(movesAll && first < day ? first : day, -1) });
    after = await addTask({ ...next, position: task.position });
    // The to-dos of the block from this day on belong to the new one.
    const inside = rowsOf(TABLE.TASKS).filter((one) => one.block_id === task.id && !one.is_deleted && (one.repeat ? !one.until || one.until >= day : one.day >= day));
    await Promise.all(inside.map((one) => change(TABLE.TASKS, one, { block_id: after.id })));
  }
  return repeat && isDone && first === newDay ? mark(after, first, STATE.DONE) : undefined;
}

/** Changes only one day of something that repeats. It becomes one of its own, with what was typed. */
export const saveOnly = ({ task, day }, values) => Promise.all([addTask({ ...values, repeat: null, every: null, weekdays: null, dates: null }), mark(task, day, STATE.SKIPPED)]);

/** Changes something that repeats on all of its days, also those before. */
export const saveAll = (task, values) => change(TABLE.TASKS, task, values);

const GONE = { is_deleted: true, text: '', note: '' };
/** Deletes a to-do. One that repeats is deleted only on this day, or with `andLater` also on all days after it. */
export function remove({ task, day }, andLater) {
  if (!task.repeat || (andLater && day === task.day)) return change(TABLE.TASKS, task, GONE);
  return andLater ? change(TABLE.TASKS, task, { until: addDays(day, -1) }) : mark(task, day, STATE.SKIPPED);
}

/** Deletes a challenge with all of its days. */
export const removeChallenge = (task) => change(TABLE.TASKS, task, { ...GONE, link: '' });

// ---------- categories ----------

/** Your colors: those you picked on this device, the newest first, and those of all categories. Without the ones you removed. */
export const pickedColors = () => [...new Set([...picked, ...todos().categories.map(colorOf)])].filter((color) => !removed.includes(color));
function keepColors(colors, gone) {
  picked = [...new Set(colors)].slice(0, MAX_COLORS);
  removed = [...new Set([...removed, ...gone])].filter((color) => !picked.includes(color));
  return Promise.all([boxes.put(BOX.ABOUT, COLORS, picked), boxes.put(BOX.ABOUT, REMOVED_COLORS, removed)]);
}
/** Remembers a new color, or null, and the colors that you changed in the row: old color -> new color. */
function rememberColors(color, edited) {
  const row = pickedColors().map((one) => edited.get(one) ?? one);
  return keepColors(color && !row.includes(color) ? [color, ...row] : row, edited.keys());
}
/** Takes a color out of your colors. Categories that have it keep it. */
export const removeColor = (color) => keepColors(pickedColors().filter((one) => one !== color), [color]);

/** Adds a category: { name, color, icon }. Without an icon it has the one of its name. `edited` is like in rememberColors. */
export async function addCategory({ name, color, icon }, edited) {
  const id = crypto.randomUUID();
  await Promise.all([rememberColors(color, edited), change(TABLE.CATEGORIES, { id }, { name, color, icon, position: atTheEnd(), is_deleted: false })]);
  return id;
}
export const saveCategory = (category, { name, color, icon }, edited) => Promise.all([rememberColors(color === colorOf(category) ? null : color, edited), change(TABLE.CATEGORIES, category, { name, color, icon })]);
/** Deletes a category. Its to-dos stay, without a category. */
export const removeCategory = (category) => Promise.all([rememberColors(null, new Map()), change(TABLE.CATEGORIES, category, { is_deleted: true, name: '' })]);
