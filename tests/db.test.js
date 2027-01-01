// Tests of the tables and their rules in a real Postgres. They need Docker.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { addDays } from '../app/dates.js';
import { HTTP, createClient } from '../app/supa.js';
import { ICON } from '../app/todo-icons.js';
import { CHALLENGE, GOAL, MAX_DATE, MAX_EVERY, REPEAT, STATE, TABLE } from '../app/todo-rules.js';
import { PEOPLE, PUBLISHABLE_KEY, memoryStorage, startSupabase } from './local-supabase.js';

let supa;
const people = [];
before(async () => {
  supa = await startSupabase();
  for (const { email, password } of PEOPLE) {
    const db = createClient({ url: supa.url, publishableKey: PUBLISHABLE_KEY, storage: memoryStorage() });
    await db.signIn(email, password);
    people.push(db);
  }
});
after(() => supa?.stop());

const newTask = (values) => ({ id: randomUUID(), text: 'Buy milk', day: '2026-12-30', position: 1, ...values });
const refused = (status) => (err) => { assert.equal(err.status, status); return true; };

test('you read and change only your own rows', async () => {
  const [me, other] = people;
  const { id, user_id, updated_at } = await me.insert(TABLE.TASKS, newTask());
  assert.equal(user_id, me.user.id);
  assert.deepEqual(await other.select(TABLE.TASKS, `id=eq.${id}`), []);
  assert.equal(await other.update(TABLE.TASKS, `id=eq.${id}`, { text: 'Mine now' }), null);
  const changed = await me.update(TABLE.TASKS, `id=eq.${id}`, { text: 'Buy tea' });
  assert.equal(changed.text, 'Buy tea');
  assert.ok(changed.updated_at > updated_at, 'the database sets the time of the change');
});
test('nobody writes rows for another person, or uses their to-dos and categories', async () => {
  const [me, other] = people;
  await assert.rejects(other.insert(TABLE.TASKS, { ...newTask(), user_id: me.user.id }), refused(HTTP.FORBIDDEN));
  const mine = await me.insert(TABLE.TASKS, newTask({ repeat: REPEAT.DAY }));
  await assert.rejects(other.insert(TABLE.MARKS, { task_id: mine.id, day: '2026-12-30', state: STATE.DONE }), refused(HTTP.CONFLICT));
  const category = await me.insert(TABLE.CATEGORIES, { id: randomUUID(), name: 'Home', color: 'green', position: 1 });
  await assert.rejects(other.insert(TABLE.TASKS, newTask({ category_id: category.id })), refused(HTTP.CONFLICT));
});
test('visitors get nothing', async () => {
  const res = await fetch(`${supa.url}/rest/v1/${TABLE.TASKS}`, { headers: { apikey: PUBLISHABLE_KEY } });
  assert.equal(res.status, HTTP.UNAUTHORIZED);
});
test('wrong values are refused', async () => {
  const [me] = people;
  for (const wrong of [{ repeat: 'sometimes' }, { repeat: REPEAT.DAY, day: null }, { repeat: REPEAT.DAY, done_on: '2026-12-30' }, { time: '25:00' }, { text: 'x'.repeat(301) }]) {
    await assert.rejects(me.insert(TABLE.TASKS, newTask(wrong)), refused(HTTP.BAD_REQUEST), JSON.stringify(wrong));
  }
});
test('something can come every week on more than one weekday', async () => {
  const [me] = people;
  const { weekdays } = await me.insert(TABLE.TASKS, newTask({ repeat: REPEAT.WEEK, weekdays: [2, 3, 5] }));
  assert.deepEqual(weekdays, [2, 3, 5]);
  for (const wrong of [[], [7], [-1], [null]]) await assert.rejects(me.insert(TABLE.TASKS, newTask({ repeat: REPEAT.WEEK, weekdays: wrong })), refused(HTTP.BAD_REQUEST), JSON.stringify(wrong));
});
test('something can come every month on more than one date', async () => {
  const [me] = people;
  const { dates } = await me.insert(TABLE.TASKS, newTask({ repeat: REPEAT.MONTH, dates: [1, 15, MAX_DATE] }));
  assert.deepEqual(dates, [1, 15, MAX_DATE]);
  for (const wrong of [[], [0], [MAX_DATE + 1], [null], [1, null]]) await assert.rejects(me.insert(TABLE.TASKS, newTask({ repeat: REPEAT.MONTH, dates: wrong })), refused(HTTP.BAD_REQUEST), JSON.stringify(wrong));
});
test('something can come every 2 months', async () => {
  const [me] = people;
  assert.equal((await me.insert(TABLE.TASKS, newTask({ repeat: REPEAT.MONTH, every: 2 }))).every, 2);
  for (const wrong of [{ every: 2 }, { repeat: REPEAT.MONTH, every: 0 }, { repeat: REPEAT.MONTH, every: MAX_EVERY + 1 }, { repeat: REPEAT.WEEKDAY, every: 2 }]) await assert.rejects(me.insert(TABLE.TASKS, newTask(wrong)), refused(HTTP.BAD_REQUEST), JSON.stringify(wrong));
});
test('a category can have any color, and the names from before still work', async () => {
  const [me] = people;
  const add = (color) => me.insert(TABLE.CATEGORIES, { id: randomUUID(), name: 'Work', color, position: 1 });
  for (const color of ['sky', '#3f7fbf']) assert.equal((await add(color)).color, color);
  for (const wrong of ['purple', '#3f7', '#3F7FBF', '#3f7fbf; color: red']) await assert.rejects(add(wrong), refused(HTTP.BAD_REQUEST), wrong);
});
test('a category can have an icon, or none', async () => {
  const [me] = people;
  const add = (values) => me.insert(TABLE.CATEGORIES, { id: randomUUID(), name: 'Birthday', color: '#f9b8cf', position: 1, ...values });
  assert.equal((await add({})).icon, null);
  for (const icon of Object.values(ICON)) assert.equal((await add({ icon })).icon, icon);
  for (const wrong of ['', 'Cake', '<svg>']) await assert.rejects(add({ icon: wrong }), refused(HTTP.BAD_REQUEST), wrong);
});
test('everybody has the categories Birthday and Anniversary on top, and nobody changes them', async () => {
  const [me, other] = people;
  await me.insert(TABLE.CATEGORIES, { id: randomUUID(), name: 'First', color: 'green', position: 0 });
  for (const db of [me, other]) {
    const [birthday, anniversary] = await db.select(TABLE.CATEGORIES, `user_id=eq.${db.user.id}&order=position,id`);
    assert.deepEqual([birthday, anniversary].map(({ name, fixed, is_deleted }) => [name, fixed, is_deleted]), [['Birthday', 'birthday', false], ['Anniversary', 'anniversary', false]]);
    for (const change of [{ name: 'Party' }, { is_deleted: true }, { color: '#3f7fbf' }, { fixed: null }]) await assert.rejects(db.update(TABLE.CATEGORIES, `id=eq.${birthday.id}`, change), refused(HTTP.BAD_REQUEST), JSON.stringify(change));
  }
  const { id } = await me.insert(TABLE.CATEGORIES, { id: randomUUID(), name: 'Birthday', color: 'pink', position: 3 });
  await assert.rejects(me.update(TABLE.CATEGORIES, `id=eq.${id}`, { fixed: 'birthday' }), refused(HTTP.BAD_REQUEST));
  await assert.rejects(me.insert(TABLE.CATEGORIES, { id: randomUUID(), name: 'Birthday', color: 'pink', position: 3, fixed: 'birthday' }), refused(HTTP.BAD_REQUEST));
});
test('a day of a repeating to-do has one mark', async () => {
  const [me] = people;
  const { id } = await me.insert(TABLE.TASKS, newTask({ repeat: REPEAT.WEEK }));
  const mark = { task_id: id, day: '2026-12-30', state: STATE.DONE };
  await me.insert(TABLE.MARKS, mark);
  await assert.rejects(me.insert(TABLE.MARKS, mark), refused(HTTP.CONFLICT));
});

const newBlock = (values) => newTask({ text: 'Study', time: '15:30', minutes: 90, ...values });
test('a time block needs a day and a time, and is not inside another block', async () => {
  const [me] = people;
  const { id } = await me.insert(TABLE.TASKS, newBlock());
  assert.equal((await me.insert(TABLE.TASKS, newTask({ block_id: id }))).block_id, id);
  for (const wrong of [{ day: null }, { time: null }, { minutes: 1441 }, { minutes: -1 }, { block_id: id }]) await assert.rejects(me.insert(TABLE.TASKS, newBlock(wrong)), refused(HTTP.BAD_REQUEST), JSON.stringify(wrong));
});
test('an event has a day, and both a time and a length or none of them', async () => {
  const [me] = people;
  const add = (values) => me.insert(TABLE.TASKS, newTask({ text: 'Birthday', is_event: true, ...values }));
  assert.equal((await add({ repeat: REPEAT.YEAR })).is_event, true);
  assert.deepEqual([(await add({ repeat: REPEAT.YEAR })).no_year, (await add({ repeat: REPEAT.YEAR, no_year: true })).no_year], [false, true]);
  const { id } = await add({ time: '15:00', minutes: 60 });
  assert.equal((await me.insert(TABLE.TASKS, newTask())).is_event, false);
  for (const wrong of [{ day: null }, { time: '15:00' }, { minutes: 60 }, { done_on: '2026-12-30' }, { block_id: id }]) await assert.rejects(add(wrong), refused(HTTP.BAD_REQUEST), JSON.stringify(wrong));
});
test('a goal has the first day of its week or month, with or without a day', async () => {
  const [me] = people;
  const [week, month] = [{ goal: GOAL.WEEK, goal_from: '2026-12-28' }, { goal: GOAL.MONTH, goal_from: '2026-12-01' }];
  for (const right of [week, month, { ...week, day: null }]) assert.equal((await me.insert(TABLE.TASKS, newTask(right))).goal_from, right.goal_from);
  const wrong = [{ goal: GOAL.WEEK }, { goal_from: '2026-12-28' }, { ...week, goal_from: '2026-12-29' }, { ...month, goal_from: '2026-12-02' }, { ...month, goal: 'year' }, { ...week, repeat: REPEAT.DAY }, { ...week, is_event: true }, { ...week, time: '09:00', minutes: 30 }];
  for (const values of wrong) await assert.rejects(me.insert(TABLE.TASKS, newTask(values)), refused(HTTP.BAD_REQUEST), JSON.stringify(values));
});
test('a challenge repeats, but not every year, and has a last day, and only a challenge has a link', async () => {
  const [me] = people;
  const add = (values) => me.insert(TABLE.TASKS, newTask({ repeat: REPEAT.DAY, until: '2027-01-29', is_challenge: true, ...values }));
  const { link, first_video, videos } = await add({ link: 'https://youtu.be/abc', first_video: 2 });
  assert.deepEqual(videos, []);
  assert.deepEqual((await add({ videos: ['Nvlxn0EnmbM', 'a-b_c123456'] })).videos, ['Nvlxn0EnmbM', 'a-b_c123456']);
  assert.deepEqual([link, first_video], ['https://youtu.be/abc', 2]);
  assert.equal((await add({ until: addDays('2026-12-30', CHALLENGE.MAX_SPAN) })).link, '');
  for (const values of [{ every: 2 }, { repeat: REPEAT.WEEKDAY }, { repeat: REPEAT.WEEK, weekdays: [1, 3] }, { repeat: REPEAT.MONTH, dates: [1, 15] }]) assert.equal((await add(values)).is_challenge, true);
  const wrong = [{ until: null }, { until: '2026-12-29' }, { until: addDays('2026-12-30', CHALLENGE.MAX_SPAN + 1) }, { repeat: null }, { repeat: REPEAT.YEAR }, { is_event: true }, { time: '09:00', minutes: 30 }, { link: 'javascript:alert(1)' }, { link: 'https://youtu.be/abc', is_challenge: false }, { first_video: 0 }, { videos: ['short'] }, { videos: [null] }, { videos: ['Nvlxn0EnmbM x'] }, { videos: ['Nvlxn0EnmbM'], is_challenge: false }, { first_video: CHALLENGE.MAX_VIDEO + 1 }];
  for (const values of wrong) await assert.rejects(add(values), refused(HTTP.BAD_REQUEST), JSON.stringify(values));
});
test('blocks and Pomodoros belong to one person', async () => {
  const [me, other] = people;
  const { id } = await me.insert(TABLE.TASKS, newBlock({ repeat: REPEAT.DAY }));
  await assert.rejects(other.insert(TABLE.TASKS, newTask({ block_id: id })), refused(HTTP.CONFLICT));
  const pomodoro = { id: randomUUID(), day: '2026-12-30', minutes: 25, block_id: id, task_id: null };
  await assert.rejects(other.insert(TABLE.POMODOROS, pomodoro), refused(HTTP.CONFLICT));
  await me.insert(TABLE.POMODOROS, pomodoro);
  await assert.rejects(me.insert(TABLE.POMODOROS, pomodoro), refused(HTTP.CONFLICT), 'one Pomodoro is saved once');
  assert.deepEqual(await other.select(TABLE.POMODOROS, 'order=id'), []);
});
test('one day of a repeating block can have its own time', async () => {
  const [me] = people;
  const { id } = await me.insert(TABLE.TASKS, newBlock({ repeat: REPEAT.DAY }));
  const mark = await me.insert(TABLE.MARKS, { task_id: id, day: '2026-12-30', state: STATE.OPEN, time: '16:00', minutes: 60 });
  assert.deepEqual([mark.time, mark.minutes], ['16:00', 60]);
});
test('the database says when a column is missing, so the app can wait', async () => {
  const [me] = people;
  await assert.rejects(me.insert(TABLE.TASKS, newTask({ not_there: 1 })), (err) => err.code === 'PGRST204');
});

// ---------- adding from an iPhone shortcut ----------

const KEY = 'a-key-for-the-tests';
const hashOf = (key) => createHash('sha256').update(key).digest('hex');
/** Sends what a shortcut sends: no sign-in, only the key. */
async function shortcut(body) {
  const res = await fetch(`${supa.url}/rest/v1/rpc/todo_add`, { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, ...await res.json() };
}
const newest = async (db, count) => (await db.select(TABLE.TASKS, `user_id=eq.${db.user.id}&order=position,id`)).slice(-count);

test('a shortcut adds one to-do for each line', async () => {
  const [me, other] = people;
  const before = (await other.select(TABLE.TASKS, 'order=id')).length;
  await me.insert(TABLE.KEYS, { hash: hashOf(KEY), time_zone: 'Asia/Ho_Chi_Minh' });
  const answer = await shortcut({ key: KEY, text: '- Buy milk\r\n\n  • Trời mưa: đóng cửa sổ\nCall 3-4 friends' });
  assert.deepEqual([answer.status, answer.added, answer.message], [200, 3, '3 to-dos added for today.']);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format();
  assert.deepEqual((await newest(me, 3)).map(({ text, day }) => [text, day]), [['Buy milk', today], ['Trời mưa: đóng cửa sổ', today], ['Call 3-4 friends', today]]);
  assert.equal((await other.select(TABLE.TASKS, 'order=id')).length, before);
});
test('a shortcut can say the day, the time and the category', async () => {
  const [me] = people;
  const category = await me.insert(TABLE.CATEGORIES, { id: randomUUID(), name: 'Garden', color: 'green', position: 2 });
  await shortcut({ key: KEY, text: 'Water the roses', day: '2027-02-28', time: '09:30', category: 'garden' });
  const [task] = await newest(me, 1);
  assert.deepEqual([task.day, task.time, task.category_id], ['2027-02-28', '09:30', category.id]);
  await shortcut({ key: KEY, text: 'Read a book', day: 'Someday', time: '', category: '' });
  assert.equal((await newest(me, 1))[0].day, null);
});
test('a shortcut with something wrong adds nothing and says why', async () => {
  const [me] = people;
  const count = async () => (await me.select(TABLE.TASKS, 'order=id')).length;
  const before = await count();
  const good = { key: KEY, text: 'Buy milk' };
  for (const [wrong, status] of [[{ key: 'other' }, 401], [{ text: ' \n ' }, 400], [{ day: '2027-02-30' }, 400], [{ day: 'soon' }, 400], [{ time: '9.30' }, 400], [{ category: 'Nothing' }, 400], [{ text: 'x'.repeat(301) }, 400], [{ text: 'x\n'.repeat(101) }, 400]]) {
    const answer = await shortcut({ ...good, ...wrong });
    assert.equal(answer.status, status, JSON.stringify([wrong, answer]));
    assert.ok(answer.message);
  }
  assert.equal(await count(), before);
});
test('a key that was removed stops working, and nobody else sees it', async () => {
  const [me, other] = people;
  assert.deepEqual(await other.select(TABLE.KEYS, 'order=user_id'), []);
  await me.remove(TABLE.KEYS, `user_id=eq.${me.user.id}`);
  assert.equal((await shortcut({ key: KEY, text: 'Buy milk' })).status, HTTP.UNAUTHORIZED);
});
