// Tests of the events as text. They need nothing but Node.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compare, isHere, toText, toValues } from '../app/events-text.js';
import { REPEAT } from '../app/todo-rules.js';

const TODAY = '2026-12-31';
const FAMILY = { id: 'f', name: 'Family' };
const NO_TIME = { time: null, minutes: null };
let count = 0;
const task = (text, day, values) => ({ id: `t${++count}`, text, day, note: '', ...NO_TIME, repeat: null, every: null, weekdays: null, category_id: null, is_event: true, until: null, ...values });
const yearly = (text, day, values) => task(text, day, { repeat: REPEAT.YEAR, ...values });
const add = (line, today = TODAY) => toValues(compare(line, [], [FAMILY]).added[0], today);
const daysOf = (lines, today) => lines.map((line) => add(line, today).day);
const patternOf = (line) => { const { repeat, every, weekdays, day } = add(line); return [repeat, every, weekdays, day]; };
const changesOf = (tasks, text) => { const { added, changed, removed } = compare(text, tasks, [FAMILY]); return [added.map((one) => one.text), changed.map(({ before, entry }) => { const { day, text: name, repeat } = toValues(entry, TODAY, before); return [before.text, day, name, repeat]; }), removed.map((one) => one.text)]; };
const NOTHING = [[], [], []];

test('a line is an event that comes once, and with yearly it comes every year', () => {
  const birthday = { text: 'Birthday of Anna', day: '2027-05-12', ...NO_TIME, repeat: null, every: null, weekdays: null, dates: null, category_id: 'f', is_event: true, no_year: false };
  assert.deepEqual(add('May 12 Birthday of Anna #family'), birthday);
  assert.deepEqual(add('yearly May 12 Birthday of Anna #family'), { ...birthday, repeat: REPEAT.YEAR, no_year: true });
});
test('how often it comes can be written in several ways', () => {
  const lines = { 'monthly Jan 5': [REPEAT.MONTH, null, null, '2027-01-05'], 'Every month: Jan 5': [REPEAT.MONTH, null, null, '2027-01-05'], 'every 2 months Jan 14': [REPEAT.MONTH, 2, null, '2027-01-14'], 'every 4 months 14 Jan 2027': [REPEAT.MONTH, 4, null, '2027-01-14'], 'every 1 year Jan 5': [REPEAT.YEAR, null, null, '2027-01-05'], 'every 2 years Jan 5': [REPEAT.YEAR, 2, null, '2027-01-05'], 'daily Jan 5': [REPEAT.DAY, null, null, '2027-01-05'], 'every 10 days Jan 5': [REPEAT.DAY, 10, null, '2027-01-05'], 'weekly Jan 5': [REPEAT.WEEK, null, [2], '2027-01-05'], 'every 2 weeks on tue, fri Jan 5': [REPEAT.WEEK, 2, [2, 5], '2027-01-05'], 'weekly mon-fri Jan 5': [REPEAT.WEEKDAY, null, null, '2027-01-05'], 'every 2 weeks mon-fri Jan 5': [REPEAT.WEEK, 2, [1, 2, 3, 4, 5], '2027-01-05'], 'once Jan 5': [null, null, null, '2027-01-05'] };
  for (const [line, pattern] of Object.entries(lines)) assert.deepEqual(patternOf(`${line} Tea`), pattern, line);
});
test('every month on more than one date', () => {
  const lines = { 'monthly Jan 5': [5], 'monthly on 1,15 Jan 1': [1, 15], 'Every 2 months on 15th, 1st: Jan 1 2027': [1, 15], 'monthly on 1 15 1/1/2027': [1, 15], 'monthly on 31 Feb 28 2027': [31], 'monthly on 5 Jan 5': [5] };
  for (const [line, dates] of Object.entries(lines)) { const values = add(`${line} Rent`); assert.deepEqual([values.repeat, values.dates, values.text], [REPEAT.MONTH, dates, 'Rent'], line); }
  const rent = task('Rent', '2027-01-01', { repeat: REPEAT.MONTH, dates: [15, 1] });
  const line = 'monthly on 1,15 Jan 1 2027 Rent';
  assert.equal(toText([rent], []), line);
  assert.deepEqual(changesOf([rent], line), NOTHING);
  assert.deepEqual(changesOf([rent], 'monthly on 1,20 Jan 1 2027 Rent'), [[], [['Rent', '2027-01-01', 'Rent', REPEAT.MONTH]], []]);
  assert.equal(toText([{ ...rent, dates: [1] }], []), 'monthly Jan 1 2027 Rent');
});
test('dates can be written in several ways', () => {
  const lines = ['may 12 Anna', 'May 12: Anna', 'May 12 - Anna', 'May 12th, Anna', '12 May Anna', '5/12 Anna'];
  assert.deepEqual(lines.map((line) => { const { day, text } = add(line); return [day, text]; }), lines.map(() => ['2027-05-12', 'Anna']));
  assert.deepEqual(daysOf(['May 12 1990 Anna', 'May 12, 1990: Anna', '12 May 1990 Anna', '5/12/1990 Anna', '1990-05-12 Anna']), Array(5).fill('1990-05-12'));
});
test('a time has am, pm or minutes, so a number in the name is not a time', () => {
  const lines = { 'Jan 14 3:00pm-4:00pm Dentist': ['15:00', 60, 'Dentist'], 'Jan 14 2027 at 3pm Dentist': ['15:00', 0, 'Dentist'], 'Jan 14, 3-4 pm: Dentist': ['15:00', 60, 'Dentist'], '1/14 16:30 to 17:00 Dentist': ['16:30', 30, 'Dentist'], 'Jan 14 11pm-12am Party': ['23:00', 60, 'Party'], 'Jan 14 10 years in Paris': [null, null, '10 years in Paris'], 'Jan 14 2 Americans': [null, null, '2 Americans'] };
  for (const [line, expected] of Object.entries(lines)) { const { time, minutes, text } = add(line); assert.deepEqual([time, minutes, text], expected, line); }
});
test('without a year it is the next day it comes', () => {
  assert.deepEqual(daysOf(['Dec 31 A', 'Dec 30 A', 'yearly Jan 1 A', 'yearly Dec 30 A']), [TODAY, '2027-12-30', '2027-01-01', '2027-12-30']);
  assert.deepEqual(daysOf(['Aug 1 A'], '2026-07-31'), ['2026-08-01']);
});
test('what repeats within a year can have started a short time ago', () => {
  assert.deepEqual(daysOf(['monthly Dec 5 A', 'every 2 months Nov 14 A', 'monthly Jan 5 A', 'every 2 years Dec 5 A']), ['2026-12-05', '2026-11-14', '2027-01-05', '2027-12-05']);
});
test('February 29 is the next one for a single event, and no year is left out when it repeats', () => {
  assert.deepEqual(daysOf(['Feb 29 Leap', 'yearly Feb 29 Leap']), ['2028-02-29', '2024-02-29']);
});
test('a mistake names its line', () => {
  const wrong = { 'Anna May 12': /Line 2: Write the date/, 'Mai 12 Anna': /“Mai” is not a month/, 'Feb 30 Anna': /does not exist/, '13/5 Anna': /does not exist/, 'Feb 29 2027 Anna': /does not exist/, 'May 12': /Write the date/, 'May 12 #Family': /name is missing/, 'May 12 3:00pm': /Write the date/, 'May 12 25:00 Tea': /not a time/, 'May 12 4pm-3pm Tea': /end has to be after/, 'every 0 months May 12 Tea': /between 1 and 99/, 'every 100 days May 12 Tea': /between 1 and 99/, 'monthly tue May 12 Tea': /Days of the week/, 'weekly on 5 May 12 Tea': /Dates like/, 'monthly on 32 May 12 Tea': /between 1 and 31/ };
  for (const [line, message] of Object.entries(wrong)) assert.throws(() => compare(`May 1 Fine\n${line}`, [], [FAMILY]), message, line);
});
test('a repeat at another place of the line is a mistake, and not a part of the name', () => {
  for (const line of ['May 12 yearly Anna', 'May 12 Anna yearly', 'May 12 Anna #Family yearly', 'May 12 Anna every 2 months']) assert.throws(() => add(line), /at the start/, line);
  assert.equal(add('once Jan 5 Yearly review').text, 'Yearly review');
  assert.equal(add('May 12 Anna #Daily').text, 'Anna');
});
test('the text comes back in three groups, and the same text changes nothing', () => {
  const tasks = [
    yearly('Wedding', '2015-08-30', { category_id: 'f' }), yearly('Anna', '1990-05-12'), yearly('2020 was #1', '2020-01-02'),
    task('Dentist', '2027-01-14', { time: '15:00', minutes: 60 }), task('Yearly review', '2027-01-05'), task('Concert', '2027-01-14', { time: '09:00', minutes: 0 }),
    task('Rent', '2026-01-05', { repeat: REPEAT.MONTH }), task('Filter', '2026-02-01', { repeat: REPEAT.MONTH, every: 4 }), task('Club', '2027-01-05', { repeat: REPEAT.WEEK, every: 2, weekdays: [5, 2], time: '16:30', minutes: 30 }), task('Trip', '2027-03-01', { repeat: REPEAT.WEEKDAY }), task('Sunday', '2027-01-03', { repeat: REPEAT.WEEK }),
    task('Every', '2027-04-05', { repeat: REPEAT.WEEK, every: 3, weekdays: [0, 1, 2, 3, 4, 5, 6] }),
  ];
  const text = `once Jan 5 2027 Yearly review
Jan 14 2027 9:00am Concert
Jan 14 2027 3:00pm-4:00pm Dentist

monthly Jan 5 2026 Rent
every 4 months Feb 1 2026 Filter
weekly Jan 3 2027 Sunday
every 2 weeks tue fri Jan 5 2027 4:30pm-5:00pm Club
weekly mon-fri Mar 1 2027 Trip
every 3 weeks mon-sun Apr 5 2027 Every

yearly Jan 2 2020 2020 was #1
yearly May 12 1990 Anna
yearly Aug 30 2015 Wedding #Family`;
  assert.equal(toText(tasks, [FAMILY]), text);
  assert.deepEqual(changesOf(tasks, text), NOTHING);
  assert.equal(toText([], []), '');
  // Each line that is read again is the same event.
  for (const [i, line] of text.split('\n').filter((one) => one && !one.includes('#1')).entries()) {
    const values = add(line);
    assert.equal(toText([task('', '', { ...values })], [FAMILY]), line, `line ${i}`);
  }
});
test('another date, name or year changes the event that is there, and it keeps its first year', () => {
  const tasks = [yearly('Anna', '1990-05-12'), yearly('Tom', '2026-11-02')];
  assert.deepEqual(changesOf(tasks, 'yearly May 13 1990 Anna\nyearly Nov 2 2026 Tom'), [[], [['Anna', '1990-05-13', 'Anna', REPEAT.YEAR]], []]);
  assert.deepEqual(changesOf(tasks, 'yearly May 12 1990 Anna B\nyearly Nov 2 1988 Tom'), [[], [['Tom', '1988-11-02', 'Tom', REPEAT.YEAR], ['Anna', '1990-05-12', 'Anna B', REPEAT.YEAR]], []]);
  assert.deepEqual(changesOf(tasks, 'yearly May 12 1990 Anna\nJun 1 Eva'), [['Eva'], [], ['Tom']]);
});
test('a birthday without yearly comes once, the next time', () => {
  assert.deepEqual(changesOf([yearly('Anna', '1990-05-12')], 'May 12 Anna'), [[], [['Anna', '2027-05-12', 'Anna', null]], []]);
});
test('a single event keeps its year, can repeat, and can move to another day', () => {
  const tasks = [task('Dentist', '2028-01-14')];
  assert.deepEqual(changesOf(tasks, 'Jan 14 Dentist'), NOTHING);
  assert.deepEqual(changesOf(tasks, 'every 6 months Jan 14 Dentist'), [[], [['Dentist', '2028-01-14', 'Dentist', REPEAT.MONTH]], []]);
  assert.deepEqual(changesOf([task('Dentist', TODAY)], 'Jan 5 Dentist'), [[], [['Dentist', '2027-01-05', 'Dentist', null]], []]);
});
test('of two events with the same name the right one changes', () => {
  const tasks = [task('Dentist', '2027-01-14'), task('Dentist', '2027-07-14')];
  assert.deepEqual(changesOf(tasks, 'Jan 14 2027 Dentist\nJul 15 2027 Dentist'), [[], [['Dentist', '2027-07-15', 'Dentist', null]], []]);
  assert.deepEqual(changesOf(tasks, 'Jul 14 2027 Dentist'), [[], [], ['Dentist']]);
});
test('a yearly event shows the year it began in, and a line without a year says that it has none', () => {
  const tasks = [yearly('Anna', '1990-05-12')];
  assert.equal(toText(tasks, []), 'yearly May 12 1990 Anna');
  const { changed: [{ before, entry }] } = compare('yearly May 13 Anna', tasks, []);
  const { day, no_year } = toValues(entry, TODAY, before);
  assert.deepEqual([day, no_year], ['1990-05-13', true]);
  const unknown = [yearly('Anna', '2026-05-12', { no_year: true })];
  assert.equal(toText(unknown, []), 'yearly May 12 Anna');
  assert.deepEqual(changesOf(unknown, 'yearly May 12 Anna'), NOTHING);
  assert.deepEqual(changesOf(unknown, 'yearly May 12 1990 Anna'), [[], [['Anna', '1990-05-12', 'Anna', REPEAT.YEAR]], []]);
});
test('in a text with only some events, a new name on the day of another event is a new event', () => {
  const tasks = [yearly('Anna', '1990-05-12'), yearly('Tom', '2026-11-02')];
  const partOf = (text) => { const { added, changed } = compare(text, tasks, [FAMILY], false); return [added.map((one) => one.text), changed.map(({ before, entry }) => [before.text, toValues(entry, TODAY, before).day])]; };
  assert.deepEqual(partOf('yearly May 12 1993 Eva'), [['Eva'], []]);
  assert.deepEqual(partOf('yearly May 12 1991 anna'), [[], [['Anna', '1991-05-12']]]);
  assert.deepEqual(changesOf(tasks, 'yearly May 12 1993 Eva\nyearly Nov 2 2026 Tom'), [[], [['Anna', '1993-05-12', 'Eva', REPEAT.YEAR]], []]);
});
test('every event is here, but not the meetings of the weekly schedule', () => {
  const meeting = { time: '09:00', minutes: 30, repeat: REPEAT.WEEK };
  assert.deepEqual([{}, { repeat: REPEAT.YEAR }, { time: '09:00', minutes: 30 }, { repeat: REPEAT.WEEK }, { ...meeting, every: 2 }, meeting, { is_event: false }].map((values) => isHere(task('A', TODAY, values))), [true, true, true, true, true, false, false]);
});
