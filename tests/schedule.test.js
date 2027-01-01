// Tests of the weekly schedule as text. They need nothing but Node.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compare, isInSchedule, keepsDays, toText, toValues } from '../app/schedule-text.js';
import { REPEAT } from '../app/todo-rules.js';

const TODAY = '2026-12-31';
const WORK = { id: 'w', name: 'Deep Work' };
let count = 0;
const task = (values) => ({ id: `t${++count}`, day: TODAY, note: '', category_id: null, is_event: false, until: null, weekdays: null, ...values });
const read = (line) => { const [entry] = compare(line, [], [WORK]).added; return toValues(entry, TODAY); };
const times = (text) => { const { time, minutes } = read(`mon ${text} Something`); return [time, minutes]; };
/** The blocks and events that a text makes. */
const tasksOf = (text) => compare(text, [], [WORK]).added.map((entry) => task(toValues(entry, TODAY)));

test('a line becomes a time block, a moment or an event', () => {
  assert.deepEqual(read('every day 8:30am Wake up, open curtains'), { text: 'Wake up, open curtains', day: TODAY, time: '08:30', minutes: 0, repeat: REPEAT.DAY, weekdays: null, category_id: null, is_event: false });
  assert.deepEqual(read('tue, wed, fri 10-11am event: Meeting #deep work'), { text: 'Meeting', day: TODAY, time: '10:00', minutes: 60, repeat: REPEAT.WEEK, weekdays: [2, 3, 5], category_id: 'w', is_event: true });
});
test('days can be written in several ways', () => {
  const days = (text) => { const { repeat, weekdays } = read(`${text} 9:00 Something`); return weekdays ?? repeat; };
  assert.deepEqual(['mon-fri', 'Monday - Friday', 'fri thu wed tue mon', 'mon-sun', 'Every day', 'sat-mon', 'Thursday:', 'sun'].map(days),
    [REPEAT.WEEKDAY, REPEAT.WEEKDAY, REPEAT.WEEKDAY, REPEAT.DAY, REPEAT.DAY, [1, 6, 0], [4], [0]]);
});
test('times can be written in several ways', () => {
  assert.deepEqual(['4:30pm -5:30pm', '16:30-17:30', '4:30 - 5:30 PM', '11-1pm', '12-1pm', '12am-1am', '11pm-12am', '22:00-24:00', '9:15 to 11:00', '12pm'].map(times),
    [['16:30', 60], ['16:30', 60], ['16:30', 60], ['11:00', 120], ['12:00', 60], ['00:00', 60], ['23:00', 60], ['22:00', 120], ['09:15', 105], ['12:00', 0]]);
});
test('a mistake names its line', () => {
  const wrong = { 'Study at nine': /Line 2: Write the days/, 'mun 9:00 Study': /“mun” is not a day/, 'mon 25:00 Study': /“25:00” is not a time/, 'mon 13pm Study': /not a time/, 'mon 11:00-10:00 Study': /end has to be after/,
    'mon 10pm-1am Study': /end has to be after/, [`mon 9:00 Study #${'a'.repeat(31)}`]: /category can have at most 30/, 'mon 9:00 event:': /name is missing/, 'mon 4:30pm -5:30pm': /Write the days/, [`mon 9:00 ${'a'.repeat(301)}`]: /at most 300/ };
  for (const [line, message] of Object.entries(wrong)) assert.throws(() => compare(`mon 9:00 Fine\n${line}`, [], [WORK]), message, line);
});

const SCHEDULE = 'every day 8:30am Wake up\nmon thu 9:15am-11:00am Study #Deep Work\ntue wed fri 9:15am-10:00am Study #Deep Work\ntue wed fri 10:00am-11:00am event: Meeting\nmon-fri 11:00pm-12:00am Read';
const changesOf = (before, after) => {
  const { added, changed, removed } = compare(after, tasksOf(before), [WORK]);
  return { added: added.map((one) => one.text), changed: changed.map((one) => [one.before.text, one.entry.text, keepsDays(one)]), removed: removed.map((one) => one.text) };
};
test('a category that is not there yet is new once, and one that is there keeps its id', () => {
  const { added, newCategories } = compare('mon 9:00 Run #Health\nmon 10:00 Swim #health\nmon 11:00 Study #DEEP WORK\nmon 12:00 Eat', [], [WORK]);
  assert.deepEqual(newCategories, [{ name: 'Health' }]);
  assert.deepEqual(added.map((one) => one.category), [newCategories[0], newCategories[0], WORK, null]);
});
test('a line that only gets a category is a change', () => {
  const [walk] = tasksOf('mon 9:00 Walk');
  assert.deepEqual(compare('mon 9:00 Walk #Health', [walk], []).changed.map(({ before, entry }) => [before.task.id, entry.category.name]), [[walk.id, 'Health']]);
});
const NOTHING = { added: [], changed: [], removed: [] };
test('the text comes back the same, in the order of the time', () => {
  assert.equal(toText(tasksOf(SCHEDULE.split('\n').reverse().join('\n')), [WORK]), SCHEDULE);
  assert.equal(toText([], []), '');
});
test('the same text, or the same written in another way, changes nothing', () => {
  assert.deepEqual(changesOf(SCHEDULE, SCHEDULE), NOTHING);
  assert.deepEqual(changesOf(SCHEDULE, `\n${SCHEDULE.replace('mon-fri 11:00pm-12:00am', 'Mon - Fri  23:00-24:00')}\n\n`), NOTHING);
});
test('only the lines that are different change, and each keeps its own block', () => {
  assert.deepEqual(changesOf(SCHEDULE, SCHEDULE.replace('10:00am-11:00am event', '1:00pm-2:00pm event')), { ...NOTHING, changed: [['Meeting', 'Meeting', true]] });
  assert.deepEqual(changesOf(SCHEDULE, SCHEDULE.replace('mon thu', 'mon')), { ...NOTHING, changed: [['Study', 'Study', false]] });
  assert.deepEqual(changesOf(SCHEDULE, SCHEDULE.replace('Read', 'Write')), { ...NOTHING, changed: [['Read', 'Write', true]] });
  assert.deepEqual(changesOf(SCHEDULE, SCHEDULE.replace('mon-fri 11:00pm-12:00am Read', 'sat 1:00pm Swim')), { added: ['Swim'], changed: [], removed: ['Read'] });
  assert.deepEqual(changesOf(SCHEDULE, '').removed.length, 5);
});
test('a line twice is two blocks', () => {
  const twice = 'mon 9:00am Walk\nmon 9:00am Walk';
  assert.equal(compare(twice, [], []).added.length, 2);
  assert.deepEqual(changesOf(twice, 'mon 9:00am Walk'), { ...NOTHING, removed: ['Walk'] });
});
test('a name that would be read as something else stays right while nobody changes its line', () => {
  const odd = [task({ text: 'Pay bill #3', time: '09:00', minutes: 0, repeat: REPEAT.DAY }), task({ text: '- a  b', time: '10:00', minutes: 5, repeat: REPEAT.WEEK })];
  assert.deepEqual(compare(toText(odd, []), odd, []), { ...NOTHING, newCategories: [] });
});
test('to-dos, whole days, birthdays and single blocks are not in the schedule', () => {
  const isIn = (values) => isInSchedule(task({ time: '09:00', minutes: 30, repeat: REPEAT.WEEK, ...values }));
  assert.deepEqual([{}, { is_event: true }, { minutes: null }, { repeat: null }, { repeat: REPEAT.YEAR }, { repeat: REPEAT.MONTH }, { every: 2 }].map(isIn), [true, true, false, false, false, false, false]);
});
