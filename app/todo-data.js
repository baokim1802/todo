// The to-dos: keeps them on this device, changes them, and keeps them in step with the database.
// A change shows at once. It waits on this device until the database has it, so everything also works without internet.
import { openBoxes } from './boxes.js';
import { addDays, today } from './dates.js';
import { HTTP, isOffline } from './supa.js';
import { createList, markKey } from './todo-list.js';
import { STATE, TABLE } from './todo-rules.js';

const BOX = { ROWS: 'rows', WAITING: 'waiting', ABOUT: 'about' };
const VERSION = 1;
// What the box ABOUT has: the account that the rows belong to, and for each table the time of the newest row that was asked for.
const OWNER = 'owner';
const seenOf = (table) => `seen/${table}`;
const SEND_MS = 300; // changes that follow each other quickly are sent together
const OVERLAP_MS = 60_000; // asks again for the last minute, so no change that was saved at the same moment is missed
const REFUSED = [HTTP.BAD_REQUEST, HTTP.CONFLICT]; // the database will never take this change

const byId = { keyOf: (row) => row.id, about: ({ id }) => ({ id }), filter: (row) => `id=eq.${row.id}`, order: 'updated_at,id' };
// In this order they are sent, because a to-do needs its category and a mark needs its to-do.
const KINDS = {
  [TABLE.CATEGORIES]: byId,
  [TABLE.TASKS]: byId,
  [TABLE.MARKS]: { keyOf: (row) => markKey(row.task_id, row.day), about: ({ task_id, day }) => ({ task_id, day }), filter: (row) => `task_id=eq.${row.task_id}&day=eq.${row.day}`, order: 'updated_at,task_id,day' },
};

let db;
let boxes;
let onChange;
const saved = new Map(); // "table/key" -> { id, table, row }: what the database has
const waiting = new Map(); // "table/key" -> { id, table, about, patch, isNew, stamp }: what it does not have yet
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
export const todos = () => (list ??= createList(rowsOf(TABLE.TASKS), rowsOf(TABLE.MARKS), rowsOf(TABLE.CATEGORIES)));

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
    else if (err.status === HTTP.NOT_FOUND) trouble = 'The to-do tables are not in your database yet. Paste the file with the to-do tables into Supabase → SQL Editor and run it. Until then your to-dos are kept only on this device.';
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
    for (const change of [...waiting.values()].filter((one) => one.table === table)) {
      let isTaken = true;
      try { await keepRow(table, await send(change)); } catch (err) {
        if (!REFUSED.includes(err.status)) throw err;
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
const EMPTY = { note: '', day: null, time: null, category_id: null, repeat: null, until: null, done_on: null, is_deleted: false };

async function addTask(values) {
  const task = { ...EMPTY, position: atTheEnd(), ...values, id: crypto.randomUUID() };
  const { id, ...columns } = task;
  await change(TABLE.TASKS, { id }, columns);
  return task;
}
const mark = (task, day, state) => change(TABLE.MARKS, { task_id: task.id, day }, { state });
const doneOn = (isDone) => (isDone ? today() : null);

export const add = (text, day, categoryId) => addTask({ text, day, category_id: categoryId });

export const tick = ({ task, day }, isDone) => (task.repeat ? mark(task, day, isDone ? STATE.DONE : STATE.OPEN) : change(TABLE.TASKS, task, { done_on: doneOn(isDone) }));

/** Takes one day out of a repeating to-do and puts it on another day, as a to-do of its own. */
async function moveOne({ task, day, isDone }, to, position = atTheEnd()) {
  const { text, note, time, category_id } = task;
  await Promise.all([mark(task, day, STATE.SKIPPED), addTask({ text, note, time, category_id, day: to, done_on: doneOn(isDone), position })]);
}

/** Moves a to-do to a day, or to someday with null. */
export const moveTo = (item, day) => (item.task.repeat ? moveOne(item, day) : change(TABLE.TASKS, item.task, { day, position: atTheEnd() }));

const CLOSE = 1e-4; // positions that are closer than this have no room between them
/** Puts a to-do on a day between two others, `above` and `below`. Each can be null at an end of the list. */
export async function place(item, day, above, below) {
  let position;
  if (!above && !below) position = item.task.position;
  else if (!above) position = below.task.position - 1;
  else if (!below) position = above.task.position + 1;
  else {
    if (below.task.position - above.task.position < CLOSE) return spread(item, day, below);
    position = (above.task.position + below.task.position) / 2;
  }
  if (item.day !== day && item.task.repeat) return moveOne(item, day, position);
  return change(TABLE.TASKS, item.task, item.day === day ? { position } : { day, position });
}
/** Numbers a whole list again, so there is room between its to-dos, and puts the item before `below`. */
async function spread(item, day, below) {
  const others = (day ? todos().on(day) : todos().someday()).filter((one) => one.task.id !== item.task.id);
  const from = others[0].task.position;
  await Promise.all(others.map(({ task }, i) => change(TABLE.TASKS, task, { position: from + 2 * i })));
  const at = others.findIndex((one) => one.task.id === below.task.id);
  const position = from + 2 * at - 1;
  if (item.day !== day && item.task.repeat) return moveOne(item, day, position);
  return change(TABLE.TASKS, item.task, { day: item.task.repeat ? item.task.day : day, position });
}

/** Saves what was typed for a to-do: { text, note, time, category_id, day, repeat }. */
export async function save(item, values) {
  const { task, day, isDone } = item;
  const { day: newDay, repeat, ...words } = values;
  if (!task.repeat) {
    if (!repeat) return change(TABLE.TASKS, task, { ...words, day: newDay });
    await change(TABLE.TASKS, task, { ...words, day: newDay, repeat, done_on: null });
    return isDone ? mark(task, newDay, STATE.DONE) : undefined;
  }
  // The words belong to all of its days. A new day moves only this one.
  if (repeat === task.repeat) {
    await change(TABLE.TASKS, task, words);
    return newDay === day ? undefined : moveOne({ ...item, task: { ...task, ...words } }, newDay);
  }
  // It repeats in another way from this day on. The days before stay as they were.
  const next = { ...words, day: newDay, repeat, until: null, done_on: repeat ? null : doneOn(isDone) };
  let after = task;
  if (day === task.day) await change(TABLE.TASKS, task, next);
  else {
    await change(TABLE.TASKS, task, { until: addDays(day, -1) });
    after = await addTask({ ...next, position: task.position });
  }
  return repeat && isDone ? mark(after, newDay, STATE.DONE) : undefined;
}

const GONE = { is_deleted: true, text: '', note: '' };
/** Deletes a to-do. One that repeats is deleted only on this day, or with `andLater` also on all days after it. */
export function remove({ task, day }, andLater) {
  if (!task.repeat || (andLater && day === task.day)) return change(TABLE.TASKS, task, GONE);
  return andLater ? change(TABLE.TASKS, task, { until: addDays(day, -1) }) : mark(task, day, STATE.SKIPPED);
}

// ---------- categories ----------

export async function addCategory(name, color) {
  const id = crypto.randomUUID();
  await change(TABLE.CATEGORIES, { id }, { name, color, position: atTheEnd(), is_deleted: false });
  return id;
}
export const saveCategory = (category, name, color) => change(TABLE.CATEGORIES, category, { name, color });
/** Deletes a category. Its to-dos stay, without a category. */
export const removeCategory = (category) => change(TABLE.CATEGORIES, category, { is_deleted: true, name: '' });
