// Days are text like "2012-02-19", so they sort by themselves and never move with the time zone.

const DAY_MS = 86_400_000;
const FULL_DAY = /^\d{4}-\d{2}-\d{2}$/;

const two = (n) => String(n).padStart(2, '0');
const asDate = (day) => new Date(`${day}T00:00:00Z`);

/** Puts a day together. Returns null when it does not exist, such as February 30. */
export function makeDay(year, month, day) {
  const text = `${year}-${two(month)}-${two(day)}`;
  const date = asDate(text);
  return FULL_DAY.test(text) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text) ? text : null;
}

export const isDay = (text) => FULL_DAY.test(text ?? '') && makeDay(...text.split('-').map(Number)) === text;
export const yearOf = (day) => Number(day.slice(0, 4));
export const monthOf = (day) => Number(day.slice(5, 7));
/** "2012-02-19" -> "2012-02" */
export const monthKey = (day) => day.slice(0, 7);
/** "2012-02-19" -> "02-19" */
export const yearDay = (day) => day.slice(5);
export const weekdayOf = (day) => asDate(day).getUTCDay();
const WEEK_DAYS = 7;
/** How many days ago the week started. A week starts on Monday. */
export const sinceMonday = (day) => (weekdayOf(day) + WEEK_DAYS - 1) % WEEK_DAYS;
/** The days of the week that a day is in, from Monday to Sunday. */
export const weekOf = (day) => Array.from({ length: WEEK_DAYS }, (_, i) => addDays(day, i - sinceMonday(day)));
export const addDays = (day, count) => new Date(asDate(day).getTime() + count * DAY_MS).toISOString().slice(0, 10);
export const daysInMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

const SECOND_HALF = 7; // July
/** The new year that is closest to a day: December 2026 and January 2027 both belong to 2027. */
export const newYearOf = (day) => yearOf(day) + (Number(day.slice(5, 7)) >= SECOND_HALF ? 1 : 0);
/** The day it is now where you are. */
export function today() {
  const now = new Date();
  return makeDay(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** Goes some months on or back: ("2012-01", -1) -> "2011-12" */
export function addMonths(key, count) {
  const [year, month] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + count, 1)).toISOString().slice(0, 7);
}

export const showDay = (day, options = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(asDate(day));
export const SHORT_DAY = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
export const monthName = (month, style = 'long') => showDay(`2000-${two(month)}-01`, { month: style });
