// Counts what was planned and what was done. Nothing here is saved or shown.
import { addDays, addMonths, daysInMonth, monthKey, weekOf, weekdayOf, yearOf } from './dates.js';
import { PERIOD } from './todo-rules.js';

const MONTHS = 12;
const two = (n) => String(n).padStart(2, '0');
const lastOf = (month) => `${month}-${daysInMonth(...month.split('-').map(Number))}`;
const monthsOf = (year) => Array.from({ length: MONTHS }, (_, i) => `${year}-${two(i + 1)}`);
/** All days from one to another. */
function daysFrom(from, to) {
  const days = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

/** The parts of a period, one for each bar: { key, from, to }. `key` is a day, a month or a year. */
export function partsOf(period, day, firstDay) {
  const ofDay = (one) => ({ key: one, from: one, to: one });
  if (period === PERIOD.WEEK) return weekOf(day).map(ofDay);
  if (period === PERIOD.MONTH) return daysFrom(`${monthKey(day)}-01`, lastOf(monthKey(day))).map(ofDay);
  if (period === PERIOD.YEAR) return monthsOf(yearOf(day)).map((month) => ({ key: month, from: `${month}-01`, to: lastOf(month) }));
  const from = yearOf(firstDay ?? day);
  return Array.from({ length: Math.max(1, yearOf(day) - from + 1) }, (_, i) => ({ key: String(from + i), from: `${from + i}-01-01`, to: `${from + i}-12-31` }));
}

/** The day that stands for the period before (-1) or after (1). */
export function stepPeriod(period, day, step) {
  if (period === PERIOD.WEEK) return addDays(day, 7 * step);
  return `${addMonths(monthKey(day), period === PERIOD.MONTH ? step : MONTHS * step)}-01`;
}

/**
 * The period before, to compare with: { day, until, isRunning }. While a period still runs, only the same part of the one before counts,
 * like Monday to Wednesday, and `until` is the last day of it. Null for all years and for a period that is still to come.
 */
export function periodBefore(period, day, today) {
  if (period === PERIOD.ALL) return null;
  const parts = partsOf(period, day);
  if (today < parts[0].from) return null;
  const before = stepPeriod(period, day, -1);
  if (today >= parts.at(-1).to) return { day: before, until: partsOf(period, before).at(-1).to, isRunning: false };
  const same = stepPeriod(period, today, -1);
  if (period === PERIOD.WEEK) return { day: before, until: same, isRunning: true };
  const last = lastOf(monthKey(same)); // the month before can be shorter
  const sameDay = `${monthKey(same)}${today.slice(7)}`;
  return { day: before, until: sameDay < last ? sameDay : last, isRunning: true };
}

const minutesOf = (pomodoros) => pomodoros.reduce((sum, one) => sum + one.minutes, 0);
const count = (items) => ({ planned: items.length, done: items.filter((item) => item.isDone).length });
const groups = (items, keyOf) => [...Map.groupBy(items, keyOf)].map(([key, own]) => ({ key, ...count(own) }));
const byPlanned = (a, b) => b.planned - a.planned;
/** Counts to-dos or blocks with the same name as one, like a meeting that has another time on Friday. The ones you did most often are first. `key` is the name. */
const byName = (items) => groups(items, (item) => item.task.text).sort((a, b) => b.done / b.planned - a.done / a.planned || byPlanned(a, b));

/**
 * The numbers of a period. Days that are still to come count in the bars, but not in the totals.
 * A to-do without a day counts on the day you did it.
 */
export function statsOf(list, period, day, today, isShown = () => true) {
  const undated = Map.groupBy(list.withoutDay().filter((item) => item.isDone && isShown(item)), (item) => item.task.done_on);
  const itemsOn = (one) => [...list.on(one).filter(isShown), ...(undated.get(one) ?? [])];
  const past = [];
  const blocks = [];
  const pomodoros = [];
  const days = [];
  let fullDays = 0;
  const bars = partsOf(period, day, list.firstDay()).map(({ key, from, to }) => {
    const focus = [];
    const items = daysFrom(from, to).flatMap((one) => {
      const own = itemsOn(one);
      const ownFocus = list.pomodoros(one).filter(isShown);
      focus.push(...ownFocus);
      days.push({ day: one, done: count(own).done, minutes: minutesOf(ownFocus) });
      if (one <= today) {
        past.push(...own.map((item) => ({ ...item, on: one })));
        blocks.push(...list.blocks(one).filter(isShown));
        pomodoros.push(...ownFocus);
        if (own.length && own.every((item) => item.isDone)) fullDays++;
      }
      return own;
    });
    return { key, ...count(items), minutes: minutesOf(focus) };
  });
  const weekdays = groups(past.filter((item) => item.isDone), (item) => weekdayOf(item.on)).sort((a, b) => b.done - a.done);
  return {
    ...count(past), bars, fullDays,
    /** Every day of the period: { day, done, minutes }. `minutes` is the time of its Pomodoros. */
    days,
    /** All Pomodoros together: { count, minutes } */
    focus: { count: pomodoros.length, minutes: minutesOf(pomodoros) },
    /** The weekday with the most done, as a number from 0 for Sunday, or null. */
    bestWeekday: weekdays[0]?.key ?? null,
    categories: groups(past, (item) => item.category).sort(byPlanned),
    repeating: byName(past.filter((item) => item.task.repeat)),
    /** The time blocks. They do not count in the numbers above. */
    blocks: byName(blocks),
    /** How many Pomodoros there were in each block, and their minutes: { key, count, minutes }. `key` is the id of the block, or null. */
    pomodoros: [...Map.groupBy(pomodoros, (one) => one.block_id)].map(([key, own]) => ({ key, count: own.length, minutes: minutesOf(own) })).sort((a, b) => b.minutes - a.minutes),
  };
}

/** How many days in a row have something done. Today counts once something is done, and does not break the row before that. */
export function daysInARow(list, today) {
  const done = new Set(list.withoutDay().filter((item) => item.isDone).map((item) => item.task.done_on));
  const hasDone = (day) => done.has(day) || list.on(day).some((item) => item.isDone);
  let row = hasDone(today) ? 1 : 0;
  for (let day = addDays(today, -1); hasDone(day); day = addDays(day, -1)) row++;
  return row;
}

/** How many times in a row a repeating to-do or block was done. Today does not break the row before it is over. */
export function timesInARow(list, task, today) {
  let row = 0;
  for (let day = today; day >= task.day; day = addDays(day, -1)) {
    const item = list.find(task.id, day);
    if (item?.isDone) row++;
    else if (item && day !== today) break;
  }
  return row;
}

/** The numbers of a challenge: { done, inARow, best, left }. `best` is the longest row, and `left` is how many days are still to come, with today until it is done. */
export function challengeNumbers({ days }, today) {
  let [row, best, inARow] = [0, 0, 0];
  for (const { day, isDone } of days) {
    row = isDone ? row + 1 : 0;
    best = Math.max(best, row);
    if (day < today || (day === today && isDone)) inARow = row; // today does not break the row before it is over
  }
  return { done: count(days).done, inARow, best, left: days.filter(({ day, isDone }) => day >= today && !isDone).length };
}
