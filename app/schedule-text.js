// The weekly schedule as text, one line for each time block or event, and back. Nothing here is saved or shown.
import { weekdayOf } from './dates.js';
import { categoryOf, compareLines, joinLine, nameOf, readName } from './text-lines.js';
import { MIDNIGHT, everyOf, isEvent, toMinutes, toTime, weekdaysOf } from './todo-list.js';
import { REPEAT } from './todo-rules.js';

const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const SHORT = 3; // letters of a short name, like "mon"
export const WORK_DAYS = [0, 1, 2, 3, 4]; // places in WEEK
const EVERY_DAY = 'every day';
const MONDAY_TO_FRIDAY = 'mon-fri';
const EVENT = 'event:'; // stands before the name of an event
const HOUR = 60;
const NOON = 12 * HOUR;

export const ALL_DAYS = WEEK.map((_, i) => i);
export const isSameDays = (a, b) => a.join() === b.join();
/** The place in WEEK of a weekday that counts from 0 for Sunday, and back. */
export const placeOf = (weekday) => (weekday + WEEK.length - 1) % WEEK.length;
export const weekdayAt = (place) => (place + 1) % WEEK.length;
export const inOrder = (places) => [...new Set(places)].sort((a, b) => a - b);

// ---------- to text ----------

/** True for what the schedule shows: a time block, or an event with a time, that comes every week. */
export const isInSchedule = (task) => Number.isInteger(task.minutes) && everyOf(task) === 1 && [REPEAT.DAY, REPEAT.WEEKDAY, REPEAT.WEEK].includes(task.repeat);

function daysOf(task) {
  if (task.repeat === REPEAT.DAY) return ALL_DAYS;
  return task.repeat === REPEAT.WEEKDAY ? WORK_DAYS : inOrder(weekdaysOf(task).map(placeOf));
}
/** 570 -> "9:30am" */
const showTime = (minutes) => `${Math.floor(minutes / HOUR) % 12 || 12}:${String(minutes % HOUR).padStart(2, '0')}${minutes % MIDNIGHT < NOON ? 'am' : 'pm'}`;
export function showDays(days) {
  if (isSameDays(days, ALL_DAYS)) return EVERY_DAY;
  return isSameDays(days, WORK_DAYS) ? MONDAY_TO_FRIDAY : days.map((place) => WEEK[place].slice(0, SHORT)).join(' ');
}
const kindOf = (one) => (one.isEvent ? EVENT : '');
export const showTimes = ({ start, end }) => (start === end ? showTime(start) : `${showTime(start)}-${showTime(end)}`);
const showLine = (entry) => joinLine([showDays(entry.days), showTimes(entry), kindOf(entry), entry.text], entry.category);

/** What one line says, for a block or event that is there already. */
function entryOf(task, categories) {
  const start = toMinutes(task.time);
  return { task, days: daysOf(task), start, end: start + task.minutes, text: task.text, isEvent: isEvent(task), category: categoryOf(task, categories) };
}
const entriesOf = (tasks, categories) => tasks.map((task) => entryOf(task, categories)).sort((a, b) => a.start - b.start || a.days[0] - b.days[0] || a.end - b.end);
/** The schedule as text, in the order of the time. */
export const toText = (tasks, categories) => entriesOf(tasks, categories).map(showLine).join('\n');

// ---------- from text ----------

export const TIME = String.raw`\d{1,2}(?::\d{2})?(?:\s*[ap]m)?`;
const LINE = new RegExp(String.raw`^(?<days>\D+?):? (?<from>${TIME})(?:\s*(?:[-–—]|to )\s*(?<to>${TIME}))? (?<name>(?![-–—]|[ap]m$).+)$`, 'i');

function readDay(word) {
  const place = word.length < SHORT ? -1 : WEEK.findIndex((name) => name.startsWith(word));
  if (place < 0) throw new Error(`“${word}” is not a day. Write days like “mon”, “tue wed fri”, “mon-fri” or “every day”.`);
  return place;
}
export function readDays(text) {
  const words = text.toLowerCase();
  if (words === EVERY_DAY) return ALL_DAYS;
  return inOrder(words.replace(/\s*[-–—]\s*/g, '-').split(/[\s,]+/).filter(Boolean).flatMap((part) => {
    const [from, to = from] = part.split('-').map(readDay);
    return Array.from({ length: (to - from + WEEK.length) % WEEK.length + 1 }, (_, i) => (from + i) % WEEK.length);
  }));
}

const halfOf = (text) => /[ap]m$/i.exec(text)?.[0].toLowerCase() ?? '';
/** "4:30pm" or "16:30" -> 990 */
function readTime(text, half = halfOf(text)) {
  const [hours, minutes = 0] = text.replace(/\s*[ap]m$/i, '').split(':').map(Number);
  const isRight = minutes < HOUR && (half ? hours >= 1 && hours <= 12 : hours < 24 || (hours === 24 && minutes === 0));
  if (!isRight) throw new Error(`“${text}” is not a time. Write it like 4:30pm or 16:30.`);
  return (half ? hours % 12 + (half === 'pm' ? 12 : 0) : hours) * HOUR + minutes;
}
/** The start and end in minutes. In "10-11am" and "11-1pm" the start has no am or pm, so it is the last such time before the end. */
export function readTimes(from, to) {
  const end = to ? readTime(to) || MIDNIGHT : readTime(from);
  const isShort = to && halfOf(to) && !halfOf(from) && Number(from.split(':')[0]) <= 12 && Number(from.split(':')[0]) > 0;
  const start = isShort ? ['pm', 'am'].map((half) => readTime(from, half)).find((time) => time < end) ?? end : readTime(from);
  if (start >= MIDNIGHT || (to && end <= start)) throw new Error('The end has to be after the start, and not after midnight.');
  return { start, end };
}

function readLine(line, categories) {
  const parts = LINE.exec(line)?.groups;
  if (!parts) throw new Error('Write the days, the time and the name, like “mon-fri 9:00am-10:30am Study”.');
  const days = readDays(parts.days);
  const { start, end } = readTimes(parts.from, parts.to);
  const isMeeting = parts.name.toLowerCase().startsWith(EVENT);
  const words = isMeeting ? parts.name.slice(EVENT.length).trim() : parts.name;
  return { days, start, end, isEvent: isMeeting, ...readName(words, categories) };
}

/** What a block or event gets from its line. It counts from `day` on. */
export function toValues({ days, start, end, text, isEvent: isMeeting, category }, day) {
  const isWeekly = !isSameDays(days, ALL_DAYS) && !isSameDays(days, WORK_DAYS);
  const repeat = isWeekly ? REPEAT.WEEK : isSameDays(days, ALL_DAYS) ? REPEAT.DAY : REPEAT.WEEKDAY;
  return { text, day, time: toTime(start), minutes: end - start, repeat, weekdays: isWeekly ? days.map(weekdayAt) : null, category_id: category?.id ?? null, is_event: isMeeting };
}

const RULES = {
  show: showLine,
  read: readLine,
  matches: [
    (one) => [kindOf(one), nameOf(one), showDays(one.days), showTimes(one)],
    (one) => [kindOf(one), nameOf(one), showDays(one.days)],
    (one) => [kindOf(one), nameOf(one), showTimes(one)],
    (one) => [kindOf(one), nameOf(one)],
    (one) => [kindOf(one), showDays(one.days), showTimes(one)],
  ],
  isSame: (before, entry) => showLine(before) === showLine(entry),
};
/** Compares the text with the blocks and events that are there, like compareLines. */
export const compare = (text, tasks, categories) => compareLines(text, entriesOf(tasks, categories), categories, RULES);
/** True when a changed line keeps its days of the week. */
export const keepsDays = ({ before, entry }) => isSameDays(before.days, entry.days);
