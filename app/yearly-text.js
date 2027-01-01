// Birthdays and anniversaries as text, one line for each, and back. Nothing here is saved or shown.
import { makeDay, monthName, monthOf, yearOf } from './dates.js';
import { categoryOf, compareLines, joinLine, nameOf, readName } from './text-lines.js';
import { isEvent } from './todo-list.js';
import { REPEAT } from './todo-rules.js';

const MONTHS = Array.from({ length: 12 }, (_, i) => monthName(i + 1));
const SHORT = 3; // letters of a short name, like "may"
const LEAP_YEAR = 2000; // has every date, also February 29

/** True for what this text shows: an event for the whole day that comes every year. */
export const isYearly = (task) => isEvent(task) && task.repeat === REPEAT.YEAR && task.time === null;

// ---------- to text ----------

const showDate = ({ month, date }) => `${MONTHS[month - 1].slice(0, SHORT)} ${date}`;
const showLine = (entry) => joinLine([showDate(entry), entry.text], entry.category);
const entryOf = (task, categories) => ({ task, month: monthOf(task.day), date: Number(task.day.slice(8)), year: yearOf(task.day), text: task.text, category: categoryOf(task, categories) });
const entriesOf = (tasks, categories) => tasks.map((task) => entryOf(task, categories)).sort((a, b) => a.month - b.month || a.date - b.date);
/** The events as text, from January to December. */
export const toText = (tasks, categories) => entriesOf(tasks, categories).map(showLine).join('\n');

// ---------- from text ----------

const DATE = String.raw`(?<date>\d{1,2})(?:st|nd|rd|th)?`;
const YEAR = String.raw`(?:,? (?<year>(?:19|20)\d\d)\b)?`;
const NAME = String.raw`[:,]?(?: [-–—])? (?<name>.+)$`;
const LINES = [
  String.raw`^(?<word>[a-z]+)\.? ${DATE}${YEAR}${NAME}`, // May 12, 1990
  String.raw`^${DATE} (?<word>[a-z]+)\.?${YEAR}${NAME}`, // 12 May 1990
  String.raw`^(?<month>\d{1,2})/(?<date>\d{1,2})(?:/(?<year>\d{4}))?${NAME}`, // 5/12/1990
  String.raw`^(?<year>\d{4})-(?<month>\d{1,2})-(?<date>\d{1,2})${NAME}`, // 1990-05-12
].map((line) => new RegExp(line, 'i'));

function readMonth(word) {
  const place = word.length < SHORT ? -1 : MONTHS.findIndex((name) => name.toLowerCase().startsWith(word.toLowerCase()));
  if (place < 0) throw new Error(`“${word}” is not a month. Write dates like “May 12”.`);
  return place + 1;
}
function readLine(line, categories) {
  const parts = LINES.map((one) => one.exec(line)?.groups).find(Boolean);
  if (!parts) throw new Error('Write the date and the name, like “May 12 Birthday of Anna”.');
  const month = parts.word ? readMonth(parts.word) : Number(parts.month);
  const [date, year] = [Number(parts.date), parts.year ? Number(parts.year) : null];
  if (!makeDay(year ?? LEAP_YEAR, month, date)) throw new Error('This date does not exist. Write it like “May 12”, or with numbers the month first, like 5/12.');
  return { month, date, year, ...readName(parts.name, categories) };
}

/** What an event gets from its line. Without a year in the line it starts in `year`. February 29 starts in the last year that has it. */
export function toValues({ month, date, year: own, text, category }, year) {
  let first = own ?? year;
  while (!makeDay(first, month, date)) first -= 1;
  return { text, day: makeDay(first, month, date), time: null, minutes: null, repeat: REPEAT.YEAR, weekdays: null, category_id: category?.id ?? null, is_event: true };
}
/** The year when a date comes next, from `today` on. */
export const nextYear = ({ month, date }, today) => yearOf(today) + (makeDay(LEAP_YEAR, month, date).slice(5) < today.slice(5) ? 1 : 0);

const RULES = {
  show: showLine,
  read: readLine,
  matches: [(one) => [nameOf(one), showDate(one)], (one) => [nameOf(one)], (one) => [showDate(one)]],
  isSame: (before, entry) => showLine(before) === showLine(entry) && (entry.year === null || entry.year === before.year),
};
/** Compares the text with the events that are there, like compareLines. */
export const compare = (text, tasks, categories) => compareLines(text, entriesOf(tasks, categories), categories, RULES);
