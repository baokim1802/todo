// Tests of the days, the lists and the statistics. They need nothing but Node.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays } from '../app/dates.js';
import { PERIOD, REPEAT, STATE } from '../app/todo-rules.js';
import { comesOn, createList } from '../app/todo-list.js';
import { daysInARow, partsOf, statsOf, stepPeriod } from '../app/todo-stats.js';

const MONDAY = '2026-12-28';
const TODAY = '2026-12-30';
let count = 0;
const task = (values) => ({ id: `t${++count}`, text: 'Something', note: '', day: TODAY, time: null, category_id: null, position: count, repeat: null, until: null, done_on: null, is_deleted: false, ...values });
const mark = ({ id }, day, state) => ({ task_id: id, day, state });
const texts = (items) => items.map((item) => item.task.text);
const listOf = (tasks, marks = [], categories = []) => createList(tasks, marks, categories);
/** The days of a time when a repeating to-do comes. */
function daysOf(values, from, length) {
  return Array.from({ length }, (_, i) => addDays(from, i)).filter((day) => comesOn(task(values), day));
}

test('every day, and never before the first day or after the last one', () => {
  assert.deepEqual(daysOf({ repeat: REPEAT.DAY, day: TODAY, until: '2027-01-01' }, MONDAY, 10), [TODAY, '2026-12-31', '2027-01-01']);
});
test('Monday to Friday leaves out the weekend', () => {
  assert.deepEqual(daysOf({ repeat: REPEAT.WEEKDAY, day: MONDAY }, '2026-12-31', 5), ['2026-12-31', '2027-01-01', '2027-01-04']);
});
test('every week comes on the same weekday', () => {
  assert.deepEqual(daysOf({ repeat: REPEAT.WEEK, day: TODAY }, MONDAY, 15), [TODAY, '2027-01-06']);
});
test('every month on the 31st comes on the last day of shorter months', () => {
  assert.deepEqual(daysOf({ repeat: REPEAT.MONTH, day: '2027-01-31' }, '2027-01-01', 120), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
});
test('every year on February 29 comes on the 28th in other years', () => {
  assert.deepEqual(daysOf({ repeat: REPEAT.YEAR, day: '2028-02-29' }, '2028-02-01', 400), ['2028-02-29', '2029-02-28']);
});

test('a day has its own to-dos and the repeating ones, in the order of their positions', () => {
  const list = listOf([task({ text: 'last', position: 9 }), task({ text: 'again', repeat: REPEAT.DAY, day: MONDAY, position: 5 }), task({ text: 'first', position: 1 }), task({ text: 'gone', is_deleted: true }), task({ text: 'other day', day: MONDAY })]);
  assert.deepEqual(texts(list.on(TODAY)), ['first', 'again', 'last']);
  assert.deepEqual(list.on('2020-01-01'), []);
});
test('marks tick, open and skip single days of a repeating to-do', () => {
  const again = task({ repeat: REPEAT.DAY, day: MONDAY });
  const list = listOf([again], [mark(again, MONDAY, STATE.DONE), mark(again, '2026-12-29', STATE.SKIPPED), mark(again, TODAY, STATE.OPEN)]);
  assert.deepEqual([MONDAY, '2026-12-29', TODAY].map((day) => list.on(day).map((item) => item.isDone)), [[true], [], [false]]);
  assert.equal(list.find(again.id, '2026-12-29'), null);
});
test('left from before has only single to-dos that are open, the oldest first', () => {
  const list = listOf([task({ text: 'b', day: MONDAY }), task({ text: 'a', day: '2026-11-01' }), task({ text: 'done', day: MONDAY, done_on: MONDAY }), task({ repeat: REPEAT.DAY, day: MONDAY }), task({ day: null }), task({})]);
  assert.deepEqual(texts(list.leftBefore(TODAY)), ['a', 'b']);
});
test('a to-do of a deleted category has no category', () => {
  const category = { id: 'c', name: 'Home', color: 'green', position: 1, is_deleted: false };
  const one = task({ category_id: 'c' });
  assert.equal(listOf([one], [], [category]).on(TODAY)[0].category.name, 'Home');
  assert.equal(listOf([one], [], [{ ...category, is_deleted: true }]).on(TODAY)[0].category, null);
});

test('the parts of a period', () => {
  assert.deepEqual(partsOf(PERIOD.WEEK, '2027-01-03', null).map((part) => part.key), [MONDAY, '2026-12-29', TODAY, '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
  assert.equal(partsOf(PERIOD.MONTH, '2028-02-10', null).length, 29);
  assert.deepEqual(partsOf(PERIOD.YEAR, TODAY, null)[1], { key: '2026-02', from: '2026-02-01', to: '2026-02-28' });
  assert.deepEqual(partsOf(PERIOD.ALL, TODAY, '2024-05-05').map((part) => part.key), ['2024', '2025', '2026']);
  assert.deepEqual(partsOf(PERIOD.ALL, TODAY, null).map((part) => part.key), ['2026']);
});
test('steps to the period before and after', () => {
  assert.equal(stepPeriod(PERIOD.WEEK, TODAY, 1), '2027-01-06');
  assert.equal(stepPeriod(PERIOD.MONTH, '2026-01-31', 1), '2026-02-01');
  assert.equal(stepPeriod(PERIOD.YEAR, TODAY, -1), '2025-12-01');
});
test('statistics count up to today, and a to-do without a day on the day it was done', () => {
  const again = task({ repeat: REPEAT.DAY, day: MONDAY });
  const list = listOf([again, task({ day: MONDAY, done_on: MONDAY }), task({ day: '2027-01-01' }), task({ day: null, done_on: '2026-12-29' }), task({ day: null })], [mark(again, MONDAY, STATE.DONE), mark(again, TODAY, STATE.DONE)]);
  const stats = statsOf(list, PERIOD.WEEK, TODAY, TODAY);
  assert.deepEqual([stats.planned, stats.done, stats.fullDays, stats.bestWeekday], [5, 4, 2, 1]);
  assert.deepEqual(stats.bars.map(({ planned, done }) => `${done}/${planned}`), ['2/2', '1/2', '1/1', '0/1', '0/2', '0/1', '0/1']);
  assert.deepEqual(stats.repeating.map(({ planned, done }) => `${done}/${planned}`), ['2/3']);
  assert.equal(statsOf(list, PERIOD.WEEK, TODAY, TODAY, () => false).planned, 0);
});
test('statistics of an empty list', () => {
  const stats = statsOf(listOf([]), PERIOD.ALL, TODAY, TODAY);
  assert.deepEqual([stats.planned, stats.done, stats.bestWeekday, daysInARow(listOf([]), TODAY)], [0, 0, null, 0]);
});
test('days in a row do not break before today is over', () => {
  const done = (day) => task({ day, done_on: day });
  assert.equal(daysInARow(listOf([done('2026-12-29'), done(MONDAY)]), TODAY), 2);
  assert.equal(daysInARow(listOf([done(TODAY), done('2026-12-29'), done('2026-12-27')]), TODAY), 2);
});
