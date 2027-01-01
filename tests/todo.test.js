// Tests of the days, the lists and the statistics. They need nothing but Node.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays } from '../app/dates.js';
import { CHALLENGE, GOAL, PERIOD, REPEAT, STATE, colorOf } from '../app/todo-rules.js';
import { blockAt, breakAfter } from '../app/plan.js';
import { linkOn, playlistOf, readLink } from '../app/todo-links.js';
import { comesOn, createList, firstDayOf, goalStart, isSameRepeat, lastDayOf, lengthOf, toMinutes, toTime } from '../app/todo-list.js';
import { ICON, ICON_PATH, iconOf, ownColor } from '../app/todo-icons.js';
import { challengeNumbers, daysInARow, partsOf, periodBefore, statsOf, stepPeriod, timesInARow } from '../app/todo-stats.js';

const MONDAY = '2026-12-28';
const TODAY = '2026-12-30';
let count = 0;
const task = (values) => ({ id: `t${++count}`, text: 'Something', note: '', day: TODAY, time: null, category_id: null, position: count, repeat: null, until: null, done_on: null, is_deleted: false, ...values });
const mark = ({ id }, day, state) => ({ task_id: id, day, state });
const texts = (items) => items.map((item) => item.task.text);
const listOf = (tasks, marks = [], categories = [], pomodoros = []) => createList(tasks, marks, categories, pomodoros);
const block = (text, from, to, values) => task({ text, time: from, minutes: toMinutes(to) - toMinutes(from), ...values });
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
test('every week on chosen weekdays', () => {
  const meeting = { repeat: REPEAT.WEEK, weekdays: [2, 3, 5], day: '2026-12-31' };
  assert.deepEqual(daysOf(meeting, MONDAY, 14), ['2027-01-01', '2027-01-05', '2027-01-06', '2027-01-08']);
  assert.deepEqual(daysOf({ ...meeting, weekdays: [0], until: '2027-01-09' }, MONDAY, 21), ['2027-01-03']);
});
test('something can come every 2, 3 or 4 times, counted from its first day', () => {
  assert.deepEqual(daysOf({ repeat: REPEAT.MONTH, every: 2, day: '2026-12-31' }, MONDAY, 200), ['2026-12-31', '2027-02-28', '2027-04-30', '2027-06-30']);
  assert.deepEqual(daysOf({ repeat: REPEAT.MONTH, every: 4, day: '2026-10-05' }, '2026-10-01', 300), ['2026-10-05', '2027-02-05', '2027-06-05']);
  assert.deepEqual(daysOf({ repeat: REPEAT.DAY, every: 3, day: TODAY }, MONDAY, 10), [TODAY, '2027-01-02', '2027-01-05']);
  assert.deepEqual(daysOf({ repeat: REPEAT.YEAR, every: 2, day: '2026-05-01' }, '2026-05-01', 1100), ['2026-05-01', '2028-05-01']);
  assert.deepEqual(daysOf({ repeat: REPEAT.WEEK, every: 2, weekdays: [1, 0], day: MONDAY }, MONDAY, 28), [MONDAY, '2027-01-03', '2027-01-11', '2027-01-17']);
});
test('every 2 weeks starts on the next of its weekdays, and another number is another repeat', () => {
  const weekly = { repeat: REPEAT.WEEK, every: 2, weekdays: [2], day: TODAY };
  assert.equal(firstDayOf(weekly), '2027-01-05');
  assert.ok(!isSameRepeat(weekly, { ...weekly, every: null }));
  assert.ok(isSameRepeat({ ...weekly, every: undefined }, { ...weekly, every: null }));
});
test('the first day of something that repeats is a day when it comes', () => {
  assert.equal(firstDayOf({ repeat: REPEAT.WEEK, weekdays: [2, 3, 5], day: '2026-12-31' }), '2027-01-01');
  assert.equal(firstDayOf({ repeat: REPEAT.WEEK, weekdays: [3], day: TODAY }), TODAY);
  assert.equal(firstDayOf({ repeat: REPEAT.WEEKDAY, day: '2027-01-02' }), '2027-01-04');
  assert.deepEqual([firstDayOf({ repeat: null, day: TODAY }), firstDayOf({ repeat: null, day: null })], [TODAY, null]);
});
test('the same weekdays in another order, or from the first day, are the same repeat', () => {
  const weekly = { repeat: REPEAT.WEEK, day: TODAY };
  assert.ok(isSameRepeat(weekly, { ...weekly, day: MONDAY, weekdays: [3] }));
  assert.ok(isSameRepeat({ ...weekly, weekdays: [5, 2] }, { ...weekly, weekdays: [2, 5] }));
  assert.ok(!isSameRepeat(weekly, { ...weekly, weekdays: [3, 5] }));
  assert.ok(!isSameRepeat(weekly, { ...weekly, repeat: REPEAT.DAY }));
  assert.ok(isSameRepeat({ repeat: null, day: null }, { repeat: null, day: TODAY }));
});
test('every month on the 31st comes on the last day of shorter months', () => {
  assert.deepEqual(daysOf({ repeat: REPEAT.MONTH, day: '2027-01-31' }, '2027-01-01', 120), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
});
test('every month on chosen dates, and a shorter month has its last day only once', () => {
  assert.deepEqual(daysOf({ repeat: REPEAT.MONTH, dates: [15, 1], day: '2027-01-01' }, '2027-01-01', 59), ['2027-01-01', '2027-01-15', '2027-02-01', '2027-02-15']);
  assert.deepEqual(daysOf({ repeat: REPEAT.MONTH, dates: [30, 31], day: '2027-01-30' }, '2027-01-01', 90), ['2027-01-30', '2027-01-31', '2027-02-28', '2027-03-30', '2027-03-31']);
  assert.deepEqual(daysOf({ repeat: REPEAT.MONTH, every: 2, dates: [5, 20], day: '2027-01-20' }, '2027-01-01', 90), ['2027-01-20', '2027-03-05', '2027-03-20']);
});
test('the first day on a chosen date, and the same dates in another order are the same repeat', () => {
  const rent = { repeat: REPEAT.MONTH, dates: [1, 15], day: '2027-01-20' };
  assert.equal(firstDayOf(rent), '2027-02-01');
  assert.equal(firstDayOf({ ...rent, dates: [31], day: '2027-02-10' }), '2027-02-28');
  assert.ok(isSameRepeat(rent, { ...rent, dates: [15, 1] }));
  assert.ok(isSameRepeat({ repeat: REPEAT.MONTH, day: '2027-01-05' }, { repeat: REPEAT.MONTH, day: '2027-02-05', dates: [5] }), 'one from before there were dates');
  assert.ok(!isSameRepeat(rent, { ...rent, dates: [1] }));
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

test('the color of a category is what you chose, and one from before keeps its color', () => {
  assert.deepEqual(['#3f7fbf', 'sky'].map((color) => colorOf({ color })), ['#3f7fbf', '#58a6cf']);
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
test('the period before counts only as far as this one has come', () => {
  const before = (...args) => { const { day, until, isRunning } = periodBefore(...args); return [day, until, isRunning]; };
  assert.deepEqual(before(PERIOD.WEEK, TODAY, TODAY), ['2026-12-23', '2026-12-23', true]);
  assert.deepEqual(before(PERIOD.WEEK, '2027-01-02', '2027-01-03'), ['2026-12-26', '2026-12-27', false], 'on Sunday the week is complete');
  assert.deepEqual(before(PERIOD.WEEK, '2026-12-16', TODAY), ['2026-12-09', '2026-12-13', false]);
  assert.deepEqual(before(PERIOD.MONTH, '2027-03-30', '2027-03-30'), ['2027-02-01', '2027-02-28', true], 'a shorter month');
  assert.deepEqual(before(PERIOD.MONTH, '2026-11-05', TODAY), ['2026-10-01', '2026-10-31', false]);
  assert.deepEqual(before(PERIOD.YEAR, '2028-02-29', '2028-02-29'), ['2027-02-01', '2027-02-28', true], 'February 29');
  assert.deepEqual([periodBefore(PERIOD.ALL, TODAY, TODAY), periodBefore(PERIOD.WEEK, '2027-01-06', TODAY)], [null, null]);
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

// ---------- time blocks ----------

test('times become minutes and back', () => {
  assert.deepEqual(['00:00', '09:05', '23:59'].map(toMinutes), [0, 545, 1439]);
  assert.deepEqual([0, 545, 1439].map(toTime), ['00:00', '09:05', '23:59']);
});
test('time blocks are not to-dos, and come in the order of their time', () => {
  const list = listOf([block('Study', '15:30', '17:00'), task({ text: 'milk' }), block('Wake up', '07:30', '07:30'), block('Old', '08:00', '09:00', { day: MONDAY })]);
  assert.deepEqual(texts(list.on(TODAY)), ['milk']);
  assert.deepEqual(list.blocks(TODAY).map(({ task: { text }, start, end }) => [text, start, end]), [['Wake up', 450, 450], ['Study', 930, 1020]]);
  assert.deepEqual(texts(list.leftBefore(TODAY)), []);
});
test('a copy from before there were time blocks is a to-do', () => {
  const { minutes, block_id, ...old } = task({ text: 'old' });
  assert.deepEqual(texts(listOf([old]).on(TODAY)), ['old']);
  assert.equal(listOf([old]).on(TODAY)[0].block, null);
});
test('a to-do is in its block only on the days of the block', () => {
  const study = block('Study', '15:30', '17:00', { repeat: REPEAT.DAY });
  const inside = (day) => task({ block_id: study.id, day });
  const tasks = [study, inside(TODAY), inside('2026-12-31'), inside(MONDAY)];
  const list = listOf(tasks, [mark(study, '2026-12-31', STATE.SKIPPED)]);
  assert.deepEqual([TODAY, '2026-12-31', MONDAY].map((day) => list.on(day)[0].block), [study.id, null, null]);
  assert.equal(listOf([{ ...study, is_deleted: true }, tasks[1]]).on(TODAY)[0].block, null);
});
test('a repeating block can have another time on one day', () => {
  const study = block('Study', '15:30', '17:00', { repeat: REPEAT.DAY, day: MONDAY });
  const list = listOf([study], [{ ...mark(study, TODAY, STATE.OPEN), time: '16:00', minutes: 30 }, { ...mark(study, MONDAY, STATE.DONE), time: null, minutes: null }]);
  assert.deepEqual([MONDAY, TODAY].map((day) => { const { start, end, own } = list.blocks(day)[0]; return [start, end, own.time]; }), [[930, 1020, null], [960, 990, '16:00']]);
});
test('blocks and Pomodoros have their own statistics', () => {
  const study = block('Study', '15:30', '17:00', { repeat: REPEAT.DAY, day: MONDAY });
  const pomodoro = (day, block_id) => ({ id: `p${++count}`, day, minutes: 25, block_id, task_id: null });
  const list = listOf([study, task({ done_on: TODAY })], [mark(study, MONDAY, STATE.DONE)], [], [pomodoro(TODAY, study.id), pomodoro(MONDAY, study.id), pomodoro(TODAY, null)]);
  const stats = statsOf(list, PERIOD.WEEK, TODAY, TODAY);
  assert.deepEqual([stats.planned, stats.done, stats.repeating.length], [1, 1, 0]);
  assert.deepEqual(stats.blocks.map(({ key, planned, done }) => [key, done, planned]), [['Study', 1, 3]]);
  assert.deepEqual(stats.pomodoros, [{ key: study.id, count: 2, minutes: 50 }, { key: null, count: 1, minutes: 25 }]);
});
test('blocks and repeating to-dos with the same name count as one, the ones done most often first', () => {
  const [early, late] = [block('Meeting', '09:00', '10:00', { day: MONDAY }), block('Meeting', '14:00', '15:00', { day: TODAY })];
  const [walk, lunch] = [block('Walk', '08:00', '08:30', { repeat: REPEAT.DAY, day: MONDAY }), block('Lunch', '12:00', '13:00', { day: TODAY, done_on: TODAY })];
  const [before, after] = [task({ text: 'Water plants', repeat: REPEAT.DAY, day: MONDAY, until: MONDAY }), task({ text: 'Water plants', repeat: REPEAT.DAY, day: TODAY })];
  const stats = statsOf(listOf([early, late, walk, lunch, before, after], [mark(before, MONDAY, STATE.DONE)]), PERIOD.WEEK, TODAY, TODAY);
  const lines = (own) => own.map(({ key, planned, done }) => [key, done, planned]);
  assert.deepEqual(lines(stats.blocks), [['Lunch', 1, 1], ['Walk', 0, 3], ['Meeting', 0, 2]]);
  assert.deepEqual(lines(stats.repeating), [['Water plants', 1, 2]]);
});
test('the focus time of each day, and of one category', () => {
  const [study, work] = [{ id: 'study', name: 'Study', position: 1 }, { id: 'work', name: 'Work', position: 2 }];
  const reading = block('Reading', '15:30', '17:00', { repeat: REPEAT.DAY, day: MONDAY, category_id: study.id });
  const report = task({ category_id: work.id });
  const pomodoro = (day, block_id, task_id) => ({ id: `p${++count}`, day, minutes: 25, block_id, task_id });
  const list = listOf([reading, report], [], [study, work], [pomodoro(MONDAY, reading.id, report.id), pomodoro(TODAY, reading.id, null), pomodoro(TODAY, null, report.id), pomodoro(TODAY, null, null)]);
  const focusOf = (id) => { const { focus } = statsOf(list, PERIOD.WEEK, TODAY, TODAY, (item) => (item.category?.id ?? null) === id); return [focus.count, focus.minutes]; };
  assert.deepEqual([study.id, work.id, null].map(focusOf), [[2, 50], [1, 25], [1, 25]], 'the block comes before the to-do');
  const stats = statsOf(list, PERIOD.WEEK, TODAY, TODAY);
  assert.deepEqual([stats.focus, stats.bars.map((bar) => bar.minutes)], [{ count: 4, minutes: 100 }, [25, 0, 75, 0, 0, 0, 0]]);
  assert.deepEqual(stats.days.find(({ day }) => day === TODAY), { day: TODAY, done: 0, minutes: 75 });
  assert.equal(statsOf(list, PERIOD.YEAR, TODAY, TODAY).days.length, 365);
});
test('times in a row leave out the days without the block, and today until it is over', () => {
  const run = block('Workout', '18:00', '20:00', { repeat: REPEAT.WEEKDAY, day: '2026-12-21' });
  const done = (day) => mark(run, day, STATE.DONE);
  const days = ['2026-12-24', '2026-12-25', MONDAY, '2026-12-29'];
  assert.equal(timesInARow(listOf([run], days.map(done)), run, TODAY), 4);
  assert.equal(timesInARow(listOf([run], [...days, TODAY].map(done)), run, TODAY), 5);
  assert.equal(timesInARow(listOf([run], [done(MONDAY)]), run, TODAY), 0);
});

// ---------- Pomodoros ----------

test('after four Pomodoros comes the long break', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 8].map(breakAfter), [5, 5, 5, 15, 5, 15]);
});
test('of two blocks at the same time, the open one and then the later one is now', () => {
  const at = (tasks, time) => blockAt(listOf(tasks).blocks(TODAY), toMinutes(time))?.task.text ?? null;
  const rest = block('Rest', '21:00', '23:00');
  assert.equal(at([rest, block('Call', '21:30', '22:30')], '22:00'), 'Call');
  assert.equal(at([rest, block('Call', '21:30', '22:30', { done_on: TODAY })], '22:00'), 'Rest');
  assert.equal(at([rest], '23:00'), null);
});

// ---------- events ----------

const event = (text, values) => task({ text, is_event: true, minutes: null, ...values });
const meeting = (text, from, to, values) => block(text, from, to, { is_event: true, ...values });
test('events come before the day starts, and then in the order of their time', () => {
  const list = listOf([meeting('Dentist', '15:00', '16:00'), event('Birthday'), meeting('Doctor', '09:30', '09:30'), task({ text: 'milk' }), block('Study', '10:00', '11:00')]);
  assert.deepEqual(list.events(TODAY).map(({ task: { text }, start, end }) => [text, start, end]), [['Birthday', null, null], ['Doctor', 570, 570], ['Dentist', 900, 960]]);
  assert.deepEqual([texts(list.on(TODAY)), texts(list.blocks(TODAY))], [['milk'], ['Study']]);
  assert.deepEqual(list.events(MONDAY), []);
});
test('a birthday comes every year, and a day that was taken out does not', () => {
  const birthday = event('Birthday', { repeat: REPEAT.YEAR, day: '1990-05-12' });
  const list = listOf([birthday], [mark(birthday, '2028-05-12', STATE.SKIPPED)]);
  assert.deepEqual(['2027-05-12', '2027-05-13', '2028-05-12'].map((day) => list.events(day).length), [1, 0, 0]);
  assert.equal(list.find(birthday.id, '2027-05-12').start, null);
});
test('events are never left from before, and do not count in the statistics', () => {
  const list = listOf([event('Birthday', { repeat: REPEAT.YEAR, day: '1990-12-28' }), meeting('Dentist', '15:00', '16:00', { day: MONDAY }), task({ day: MONDAY, done_on: MONDAY })]);
  assert.deepEqual(list.leftBefore(TODAY), []);
  assert.equal(list.firstDay(), MONDAY);
  const stats = statsOf(list, PERIOD.ALL, TODAY, TODAY);
  assert.deepEqual([stats.planned, stats.done, stats.fullDays, stats.blocks.length, stats.repeating.length, stats.bars.length], [1, 1, 1, 0, 0, 1]);
});
test('a to-do is never inside an event', () => {
  const dentist = meeting('Dentist', '15:00', '16:00');
  assert.equal(listOf([dentist, task({ block_id: dentist.id })]).on(TODAY)[0].block, null);
});
test('a category has the icon you chose, or the one of its name, or the calendar', () => {
  assert.equal(iconOf({ name: 'Birthday', icon: null }), ICON.CAKE);
  assert.equal(iconOf({ name: ' anniversary ' }), ICON.HEART);
  assert.equal(iconOf({ name: 'Health', icon: ICON.STAR }), ICON.STAR);
  assert.equal(iconOf({ name: 'Health', icon: 'rocket' }), ICON.HEALTH, 'an icon that this version does not know');
  for (const other of [{ name: 'Something', icon: null }, { name: 'constructor' }, null]) assert.equal(iconOf(other), ICON.CALENDAR);
});
test('popular names have a color of their own, and every icon can be drawn', () => {
  assert.equal(ownColor('Birthday'), '#f9b8cf');
  assert.equal(ownColor('Something'), null);
  for (const icon of Object.values(ICON)) assert.match(ICON_PATH[icon], /^[mM][\d .,a-zA-Z-]+$/, icon);
});
test('a week of goals starts on Monday and a month on the 1st, also around the new year', () => {
  assert.deepEqual(['2027-01-01', '2027-01-03', '2027-01-04'].map((day) => goalStart(GOAL.WEEK, day)), [MONDAY, MONDAY, '2027-01-04']);
  assert.deepEqual(['2026-12-31', '2027-01-01'].map((day) => goalStart(GOAL.MONTH, day)), ['2026-12-01', '2027-01-01']);
});
test('a goal is in its week or month, and on its day when it has one, but not in the Inbox or left from before', () => {
  const week = { goal: GOAL.WEEK, goal_from: MONDAY };
  const list = listOf([task({ text: 'Run', day: null, ...week }), task({ text: 'Call', day: MONDAY, ...week }), task({ text: 'Passport', day: null, goal: GOAL.MONTH, goal_from: '2026-12-01' }), task({ text: 'Milk', day: null }), task({ text: 'Gone', day: null, ...week, is_deleted: true })]);
  assert.deepEqual(texts(list.goals(GOAL.WEEK, MONDAY)), ['Run', 'Call']);
  assert.deepEqual(texts(list.goals(GOAL.MONTH, '2026-12-01')), ['Passport']);
  assert.deepEqual(list.goals(GOAL.WEEK, '2027-01-04'), []);
  assert.deepEqual([texts(list.on(MONDAY)), texts(list.inbox()), list.leftBefore(TODAY)], [['Call'], ['Milk'], []]);
});
test('only open goals of earlier weeks are not done before', () => {
  const list = listOf([task({ text: 'Open', day: null, goal: GOAL.WEEK, goal_from: '2026-12-21' }), task({ text: 'Done', day: null, goal: GOAL.WEEK, goal_from: '2026-12-21', done_on: TODAY }), task({ text: 'Now', day: null, goal: GOAL.WEEK, goal_from: MONDAY })]);
  assert.deepEqual(texts(list.goalsBefore(GOAL.WEEK, MONDAY)), ['Open']);
});
test('a goal without a day counts on the day you did it', () => {
  const list = listOf([task({ day: null, goal: GOAL.MONTH, goal_from: '2026-12-01', done_on: TODAY })]);
  assert.equal(statsOf(list, PERIOD.WEEK, TODAY, TODAY).done, 1);
  assert.equal(daysInARow(list, TODAY), 1);
});

const challenge = (values) => task({ text: 'Yoga', repeat: REPEAT.DAY, is_challenge: true, day: '2026-12-28', until: '2027-01-27', link: '', first_video: 1, ...values });
test('a challenge has a number for each day, also over the new year', () => {
  const yoga = challenge();
  const list = listOf([yoga, task({ repeat: REPEAT.DAY })]);
  assert.equal(lengthOf(yoga), 31);
  assert.deepEqual(['2026-12-28', '2027-01-01', '2027-01-27'].map((day) => list.find(yoga.id, day).number), [1, 5, 31]);
  assert.deepEqual(['2026-12-27', '2027-01-28'].map((day) => list.find(yoga.id, day)), [null, null]);
  const [{ days }, ...others] = list.challenges();
  assert.equal(others.length, 0, 'a to-do that repeats is not a challenge');
  assert.deepEqual([days.length, days[0].number, days.at(-1).number, days.at(-1).day], [31, 1, 31, '2027-01-27']);
});
test('a challenge of one day, and one that was deleted', () => {
  const list = listOf([challenge({ until: '2026-12-28' }), challenge({ is_deleted: true })]);
  assert.deepEqual(list.challenges().map(({ days }) => days.length), [1]);
});
test('a challenge that does not come every day has a number for each day when it comes', () => {
  const yoga = challenge({ every: 2, until: '2027-01-01' });
  const list = listOf([yoga]);
  assert.deepEqual(list.challenges()[0].days.map(({ day, number }) => [day, number]), [['2026-12-28', 1], ['2026-12-30', 2], ['2027-01-01', 3]]);
  assert.equal(list.find(yoga.id, '2026-12-29'), null);
  assert.equal(list.on('2026-12-30')[0].number, 2);
  const done = [mark(yoga, '2026-12-28', STATE.DONE), mark(yoga, '2026-12-29', STATE.DONE)]; // the second one is from before the repeat was changed
  assert.deepEqual(challengeNumbers(listOf([yoga], done).challenges()[0], '2026-12-29'), { done: 1, inARow: 1, best: 1, left: 2 }, 'a day between does not break the row');
});
test('the last day of a challenge comes from the number of its days, in every way it can repeat', () => {
  const day = '2027-01-01'; // a Friday
  const last = (values, count) => lastDayOf({ day, ...values }, count);
  assert.equal(last({ repeat: REPEAT.DAY }, 31), '2027-01-31');
  assert.equal(last({ repeat: REPEAT.DAY, every: 2 }, 30), addDays(day, 58));
  assert.equal(last({ repeat: REPEAT.WEEKDAY }, 2), '2027-01-04');
  assert.equal(last({ repeat: REPEAT.WEEK, weekdays: [1, 5] }, 3), '2027-01-08');
  assert.equal(last({ repeat: REPEAT.MONTH, dates: [1, 15] }, 4), '2027-02-15');
  assert.equal(last({ repeat: REPEAT.DAY }, 1), day);
  assert.equal(last({ repeat: REPEAT.WEEK }, CHALLENGE.MAX_DAYS), addDays(day, 7 * (CHALLENGE.MAX_DAYS - 1)));
  assert.equal(last({ repeat: REPEAT.MONTH, dates: [1] }, CHALLENGE.MAX_DAYS), null, 'it would take 30 years');
  for (const one of [{ repeat: REPEAT.DAY, every: 3 }, { repeat: REPEAT.MONTH, dates: [1, 31] }]) assert.equal(lengthOf({ day, ...one, until: last(one, 7) }), 7);
});
test('the numbers of a challenge: today does not break the row before it is over, and a missed day does', () => {
  const yoga = challenge({ until: '2027-01-03' }); // 7 days
  const numbers = (today, ...done) => challengeNumbers(listOf([yoga], done.map((day) => mark(yoga, day, STATE.DONE))).challenges()[0], today);
  const [D1, D2, D3, D4, D7] = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-03'];
  assert.deepEqual(numbers('2026-12-20'), { done: 0, inARow: 0, best: 0, left: 7 }, 'before it starts');
  assert.deepEqual(numbers(D3, D1, D2), { done: 2, inARow: 2, best: 2, left: 5 });
  assert.deepEqual(numbers(D3, D1, D2, D3), { done: 3, inARow: 3, best: 3, left: 4 });
  assert.deepEqual(numbers(D4, D1, D2), { done: 2, inARow: 0, best: 2, left: 4 }, 'day 3 was missed');
  assert.deepEqual(numbers('2027-02-01', D1, D2, D7), { done: 3, inARow: 1, best: 2, left: 0 }, 'when it is over');
});
test('with the videos of a playlist a day opens its own video, and a day without one the playlist', () => {
  const yoga = { link: 'https://www.youtube.com/playlist?list=PLabc', first_video: 2, videos: ['intro______', 'day1_______', 'day2_______'] };
  assert.deepEqual([1, 2, 3].map((number) => linkOn(yoga, number)), ['https://www.youtube.com/watch?v=day1_______', 'https://www.youtube.com/watch?v=day2_______', 'https://www.youtube.com/playlist?list=PLabc']);
  assert.match(linkOn({ ...yoga, videos: [] }, 1), /index=2$/);
});
test('a link can be typed without https, and only a web address is one', () => {
  assert.equal(readLink(' youtu.be/abc '), 'https://youtu.be/abc');
  assert.equal(readLink('http://example.com/a?b=1'), 'http://example.com/a?b=1');
  for (const wrong of ['', 'yoga', 'day one', 'javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd']) assert.equal(readLink(wrong), null, wrong);
});
test('with a playlist each day has its own video, and another link is the same every day', () => {
  const PLAYLIST = 'https://www.youtube.com/playlist?list=PLabc_-123&si=x';
  const dayOf = (link, first_video, number) => linkOn({ link, first_video }, number);
  assert.equal(dayOf(PLAYLIST, 1, 5), 'https://www.youtube.com/playlist?list=PLabc_-123&playnext=1&index=5');
  assert.equal(dayOf(PLAYLIST, 2, 1), 'https://www.youtube.com/playlist?list=PLabc_-123&playnext=1&index=2', 'the first video is an introduction');
  assert.deepEqual(playlistOf('https://m.youtube.com/watch?v=abc&list=PLabc&index=3'), { id: 'PLabc', index: 3 });
  assert.deepEqual(playlistOf('https://youtu.be/abc?list=PLabc'), { id: 'PLabc', index: null });
  for (const other of ['https://www.youtube.com/watch?v=abc', 'https://www.youtube.com/watch?v=abc&list=RDabc', 'https://example.com/?list=PLabc']) {
    assert.equal(playlistOf(other), null);
    assert.equal(dayOf(other, 2, 5), other);
  }
});
