// The events as text, one line for each, and back. Nothing here is saved or shown.
import { makeDay, monthName, monthOf, weekdayOf, yearOf } from './dates.js';
import { ALL_DAYS, TIME, WORK_DAYS, inOrder, isInSchedule, isSameDays, placeOf, readDays, readTimes, showDays, showTimes, weekdayAt } from './schedule-text.js';
import { categoryOf, compareLines, joinLine, nameOf, readName } from './text-lines.js';
import { dateOf, dayIn, datesOf, everyOf, isEvent, toMinutes, toTime, weekdaysOf } from './todo-list.js';
import { MAX_DATE, MAX_EVERY, REPEAT } from './todo-rules.js';

const MONTHS = Array.from({ length: 12 }, (_, i) => monthName(i + 1));
const SHORT = 3; // letters of a short name, like "may"
const LEAP_YEAR = 2000; // has every date, also February 29
const ONCE = 'once';
const WORD = { [REPEAT.DAY]: 'daily', [REPEAT.WEEK]: 'weekly', [REPEAT.MONTH]: 'monthly', [REPEAT.YEAR]: 'yearly' };

/** True for what this text shows: every event that is not in the weekly schedule. */
export const isHere = (task) => isEvent(task) && !isInSchedule(task);

// What one line says is an entry: { repeat, every, days, dates, month, date, year, start, end, text, category }. `repeat` is null for an event that
// comes once, and REPEAT.WEEK for Monday to Friday too. `days` are the days of the week as in schedule-text.js, or null for the day of the date.
// `dates` are the dates of what comes every month, or null for the one of the date.
// `year` is null when the line has none, or when a yearly event has no year that it began in, and `start` and `end` are null for the whole day.

// ---------- to text ----------

const REPEATS = String.raw`(?:daily|weekly|monthly|yearly|every (?:\d+ )?(?:day|week|month|year)s?)`;
const LOOKS_REPEATING = new RegExp(String.raw`^${REPEATS}\b|\b${REPEATS}$`, 'i');
const REPEATS_AT_END = new RegExp(String.raw`#[^#]* ${REPEATS}$`, 'i'); // after a category

const showWeekdays = (days) => (isSameDays(days, ALL_DAYS) ? 'mon-sun' : showDays(days));
function showRepeat({ repeat, every, days, dates, text }) {
  if (!repeat) return LOOKS_REPEATING.test(text) ? ONCE : '';
  return [every > 1 ? `every ${every} ${repeat}s` : WORD[repeat], days ? showWeekdays(days) : '', dates ? `on ${dates.join()}` : ''].filter(Boolean).join(' ');
}
/** The date of a line, with the year when it has one. For an event that repeats it is its first year. */
const showDate = ({ month, date, year }) => `${MONTHS[month - 1].slice(0, SHORT)} ${date}${year === null ? '' : ` ${year}`}`;
const showClock = (entry) => (entry.start === null ? '' : showTimes(entry));
export const showLine = (entry) => joinLine([showRepeat(entry), showDate(entry), showClock(entry), entry.text], entry.category);

/** True for what comes every year, like a birthday. */
const isPlainYear = (one) => one.repeat === REPEAT.YEAR && everyOf(one) === 1;

/** The dates of what comes every month, in their order, or null when it is only the one of its first day. */
function ownDates(dates, first) {
  const own = [...new Set(dates)].sort((a, b) => a - b);
  return own.length === 1 && own[0] === first ? null : own;
}

function entryOf(task, categories) {
  const isWeekdays = task.repeat === REPEAT.WEEKDAY;
  const start = task.time === null ? null : toMinutes(task.time);
  const weekdays = weekdaysOf(task);
  const isOwnDay = weekdays.length === 1 && weekdays[0] === weekdayOf(task.day);
  return {
    task, repeat: isWeekdays ? REPEAT.WEEK : task.repeat, every: everyOf(task),
    days: isWeekdays ? WORK_DAYS : task.repeat === REPEAT.WEEK && !isOwnDay ? inOrder(weekdays.map(placeOf)) : null,
    dates: task.repeat === REPEAT.MONTH ? ownDates(datesOf(task), dateOf(task.day)) : null,
    month: monthOf(task.day), date: dateOf(task.day), year: isPlainYear(task) && task.no_year ? null : yearOf(task.day),
    start, end: start === null ? null : start + task.minutes, text: task.text, category: categoryOf(task, categories),
  };
}
// The groups of the text: what comes once, what repeats, and what comes every year from January to December.
const GROUPS = [({ repeat }) => !repeat, (one) => one.repeat && !isPlainYear(one), isPlainYear];
const orderOf = (one) => (isPlainYear(one) ? 0 : one.year);
const entriesOf = (tasks, categories) => tasks.map((task) => entryOf(task, categories)).sort((a, b) => orderOf(a) - orderOf(b) || a.month - b.month || a.date - b.date || a.start - b.start);
/** The events as text, with an empty line between the groups. */
export function toText(tasks, categories) {
  const entries = entriesOf(tasks, categories);
  return GROUPS.map((isIn) => entries.filter(isIn).map(showLine).join('\n')).filter(Boolean).join('\n\n');
}

// ---------- from text ----------

const DAY_WORDS = String.raw`(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*(?:(?:\s*[-–—]\s*|[,\s]+)(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*)*`;
const DATES = String.raw`\d{1,2}(?:st|nd|rd|th)?(?:[,\s]+\d{1,2}(?:st|nd|rd|th)?)*`;
const START = new RegExp(String.raw`^(?:(?<once>once)|(?<word>daily|weekly|monthly|yearly)|every (?:(?<every>\d+) )?(?<unit>day|week|month|year)s?)(?: (?:on )?(?<days>${DAY_WORDS})| on (?<dates>${DATES}))?[:,]? `, 'i');
const DATE = String.raw`(?<date>\d{1,2})(?:st|nd|rd|th)?`;
const YEAR = String.raw`(?:,? (?<year>(?:19|20)\d\d)\b)?`;
// A time has am, pm or minutes, so that a number at the start of a name is not a time.
const CLOCK = String.raw`(?:\d{1,2}(?::\d{2})?\s*[ap]m\b|\d{1,2}:\d{2}\b)`;
const TIMES = String.raw`(?:,? (?:at )?(?:(?<from>${TIME})\s*(?:[-–—]|to )\s*(?<to>${CLOCK})|(?<at>${CLOCK})))?`;
const NAME = String.raw`[:,]?(?: [-–—])? (?!(?:at )?${CLOCK})(?<name>.+)$`;
const LINES = [
  String.raw`^(?<word>[a-z]+)\.? ${DATE}${YEAR}${TIMES}${NAME}`, // May 12, 1990
  String.raw`^${DATE} (?<word>[a-z]+)\.?${YEAR}${TIMES}${NAME}`, // 12 May 1990
  String.raw`^(?<month>\d{1,2})/(?<date>\d{1,2})(?:/(?<year>\d{4}))?${TIMES}${NAME}`, // 5/12/1990
  String.raw`^(?<year>\d{4})-(?<month>\d{1,2})-(?<date>\d{1,2})${TIMES}${NAME}`, // 1990-05-12
].map((line) => new RegExp(line, 'i'));

function readMonth(word) {
  const place = word.length < SHORT ? -1 : MONTHS.findIndex((name) => name.toLowerCase().startsWith(word.toLowerCase()));
  if (place < 0) throw new Error(`“${word}” is not a month. Write dates like “May 12”.`);
  return place + 1;
}
/** Reads the words before the date, like "every 2 months": { repeat, every, days, dates }. */
function readRepeat(parts) {
  if (!parts || parts.once) return { repeat: null, every: 1, days: null, dates: null };
  const word = parts.word?.toLowerCase();
  const repeat = word ? Object.values(REPEAT).find((one) => WORD[one] === word) : parts.unit.toLowerCase();
  const every = Number(parts.every ?? 1);
  if (every < 1 || every > MAX_EVERY) throw new Error(`The number after “every” has to be between 1 and ${MAX_EVERY}.`);
  if (parts.days && repeat !== REPEAT.WEEK) throw new Error('Days of the week go with “weekly” or “every 2 weeks”.');
  if (parts.dates && repeat !== REPEAT.MONTH) throw new Error('Dates like “on 1,15” go with “monthly” or “every 2 months”.');
  const dates = parts.dates?.match(/\d+/g).map(Number) ?? null;
  if (dates?.some((date) => date < 1 || date > MAX_DATE)) throw new Error(`The dates after “on” have to be between 1 and ${MAX_DATE}.`);
  return { repeat, every, days: parts.days ? readDays(parts.days) : null, dates };
}
function readClock({ from, to, at }) {
  if (!from && !at) return { start: null, end: null };
  return readTimes(from ?? at, to);
}
function readLine(line, categories) {
  const before = START.exec(line);
  const parts = LINES.map((one) => one.exec(line.slice(before?.[0].length ?? 0))?.groups).find(Boolean);
  if (!parts) throw new Error('Write the date and the name, like “Jan 14 3:00pm Dentist” or “yearly May 12 Anna #Birthday”.');
  if (!before && (LOOKS_REPEATING.test(parts.name.replace(/ #[^#]+$/, '')) || REPEATS_AT_END.test(parts.name))) throw new Error('Write how often it comes at the start, like “yearly May 12 Anna #Birthday”. If these words are a part of the name, write “once” at the start.');
  const repeating = readRepeat(before?.groups);
  const month = parts.word ? readMonth(parts.word) : Number(parts.month);
  const [date, year] = [Number(parts.date), parts.year ? Number(parts.year) : null];
  if (!makeDay(year ?? LEAP_YEAR, month, date)) throw new Error('This date does not exist. Write it like “May 12”, or with numbers the month first, like 5/12.');
  return { ...repeating, dates: repeating.dates && ownDates(repeating.dates, date), month, date, year, ...readClock(parts), ...readName(parts.name, categories) };
}

const daysFrom = (a, b) => Math.abs(Date.parse(a) - Date.parse(b));
/**
 * The year of a line that has none. It is the next time that the date comes, from `today` on.
 * What repeats more often than every year can also have started a short time ago, like "monthly Dec 5" at the end of December.
 */
export function startYear(entry, today) {
  const next = yearOf(today) + (makeDay(LEAP_YEAR, entry.month, entry.date).slice(5) < today.slice(5) ? 1 : 0);
  if (!entry.repeat || entry.repeat === REPEAT.YEAR) return next;
  return daysFrom(dayIn(entry, next - 1), today) < daysFrom(dayIn(entry, next), today) ? next - 1 : next;
}

/**
 * What an event gets from its line. `before` is the entry of the event that the line changes. A line without a year keeps the first day's year when it repeats.
 * A yearly line without a year has no year that it began in.
 */
export function toValues(entry, today, before = null) {
  const { every, start, end, text, category } = entry;
  const day = dayIn(entry, entry.year ?? (before && entry.repeat ? yearOf(before.task.day) : startYear(entry, today)));
  const isWeekdays = entry.repeat === REPEAT.WEEK && every === 1 && entry.days !== null && isSameDays(entry.days, WORK_DAYS);
  const isWeekly = entry.repeat === REPEAT.WEEK && !isWeekdays;
  return {
    text, day, time: start === null ? null : toTime(start), minutes: start === null ? null : end - start,
    repeat: isWeekdays ? REPEAT.WEEKDAY : entry.repeat, every: every > 1 ? every : null, weekdays: isWeekly ? entry.days?.map(weekdayAt) ?? [weekdayOf(day)] : null,
    dates: entry.repeat === REPEAT.MONTH ? entry.dates ?? [entry.date] : null,
    category_id: category?.id ?? null, is_event: true, no_year: isPlainYear(entry) && entry.year === null,
  };
}

// How a line finds its event: by the name, the closest first, and then by the day and time for an event with a new name.
const BY_NAME = [(one) => [nameOf(one), one.month, one.date, one.year], (one) => [nameOf(one), one.month, one.date], (one) => [nameOf(one)]];
const BY_DAY = (one) => [showRepeat(one), one.month, one.date, showClock(one)];
const RULES = {
  show: showLine,
  read: readLine,
  isSame: (before, entry) => showLine(before) === showLine({ ...entry, year: entry.year ?? (isPlainYear(entry) ? null : before.year) }),
};
/**
 * Compares the text with the events that are there, like compareLines.
 * A text with only some of the events is not whole. Then a line with a name that no event has is always a new event.
 */
export const compare = (text, tasks, categories, isWhole = true) => compareLines(text, entriesOf(tasks, categories), categories, { ...RULES, matches: isWhole ? [...BY_NAME, BY_DAY] : BY_NAME });
