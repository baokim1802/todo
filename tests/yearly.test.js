// Tests of the birthdays and anniversaries as text. They need nothing but Node.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REPEAT } from '../app/todo-rules.js';
import { compare, isYearly, nextYear, toText, toValues } from '../app/yearly-text.js';

const TODAY = '2026-12-31';
const FAMILY = { id: 'f', name: 'Family' };
let count = 0;
const task = (text, day, values) => ({ id: `t${++count}`, text, day, note: '', time: null, minutes: null, repeat: REPEAT.YEAR, weekdays: null, category_id: null, is_event: true, until: null, ...values });
const add = (line, today = TODAY) => { const [entry] = compare(line, [], [FAMILY]).added; return toValues(entry, nextYear(entry, today)); };
const changesOf = (tasks, text) => { const { added, changed, removed } = compare(text, tasks, [FAMILY]); return [added.map((one) => one.text), changed.map(({ before, entry }) => [before.text, toValues(entry, before.year).day, entry.text]), removed.map((one) => one.text)]; };

test('a line becomes an event for the whole day, every year', () => {
  assert.deepEqual(add('May 12 Birthday of Anna #family'), { text: 'Birthday of Anna', day: '2027-05-12', time: null, minutes: null, repeat: REPEAT.YEAR, weekdays: null, category_id: 'f', is_event: true });
});
test('dates can be written in several ways', () => {
  const lines = ['may 12 Anna', 'May 12: Anna', 'May 12 - Anna', 'May 12th, Anna', '12 May Anna', '5/12 Anna'];
  assert.deepEqual(lines.map((line) => { const { day, text } = add(line); return [day, text]; }), lines.map(() => ['2027-05-12', 'Anna']));
  assert.deepEqual(['May 12 1990 Anna', 'May 12, 1990: Anna', '12 May 1990 Anna', '5/12/1990 Anna', '1990-05-12 Anna'].map((line) => add(line).day), Array(5).fill('1990-05-12'));
});
test('a new one starts on the next day it comes', () => {
  assert.deepEqual(['Dec 31 A', 'Dec 30 A', 'Jan 1 A'].map((line) => add(line).day), [TODAY, '2027-12-30', '2027-01-01']);
  assert.equal(add('Aug 1 A', '2026-07-31').day, '2026-08-01');
});
test('February 29 starts in the last year that has it, so no year is left out', () => {
  assert.equal(add('Feb 29 Leap').day, '2024-02-29');
});
test('a mistake names its line', () => {
  const wrong = { 'Anna May 12': /Line 2: Write the date/, 'Mai 12 Anna': /“Mai” is not a month/, 'Feb 30 Anna': /does not exist/, '13/5 Anna': /does not exist/, 'Feb 29 2027 Anna': /does not exist/, 'May 12': /Write the date/, 'May 12 #Family': /name is missing/ };
  for (const [line, message] of Object.entries(wrong)) assert.throws(() => compare(`May 1 Fine\n${line}`, [], [FAMILY]), message, line);
});
test('the text comes back from January to December, and the same text changes nothing', () => {
  const tasks = [task('Wedding', '2015-08-30', { category_id: 'f' }), task('Anna', '1990-05-12'), task('2020 was #1', '2020-01-02')];
  const text = 'Jan 2 2020 was #1\nMay 12 Anna\nAug 30 Wedding #Family';
  assert.equal(toText(tasks, [FAMILY]), text);
  assert.deepEqual(changesOf(tasks, text), [[], [], []]);
  assert.deepEqual(changesOf(tasks, text.replace('May 12 Anna', '5/12/1990  Anna')), [[], [], []]);
  assert.equal(toText([], []), '');
});
test('another date, name or year changes the event that is there, and it keeps its first year', () => {
  const tasks = [task('Anna', '1990-05-12'), task('Tom', '2026-11-02')];
  assert.deepEqual(changesOf(tasks, 'May 13 Anna\nNov 2 Tom'), [[], [['Anna', '1990-05-13', 'Anna']], []]);
  assert.deepEqual(changesOf(tasks, 'May 12 Anna B\nNov 2 1988 Tom'), [[], [['Tom', '1988-11-02', 'Tom'], ['Anna', '1990-05-12', 'Anna B']], []]);
  assert.deepEqual(changesOf(tasks, 'May 12 Anna\nJun 1 Eva'), [['Eva'], [], ['Tom']]);
});
test('only whole days that come every year are here', () => {
  assert.deepEqual([{}, { time: '09:00', minutes: 30 }, { repeat: null }, { is_event: false }].map((values) => isYearly(task('A', TODAY, values))), [true, false, false, false]);
});
