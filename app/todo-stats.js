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

const count = (items) => ({ planned: items.length, done: items.filter((item) => item.isDone).length });
const groups = (items, keyOf) => [...Map.groupBy(items, keyOf)].map(([key, own]) => ({ key, ...count(own) }));
const byPlanned = (a, b) => b.planned - a.planned;

/**
 * The numbers of a period. Days that are still to come count in the bars, but not in the totals.
 * A to-do without a day counts on the day you did it.
 */
export function statsOf(list, period, day, today, isShown = () => true) {
  const someday = Map.groupBy(list.someday().filter((item) => item.isDone && isShown(item)), (item) => item.task.done_on);
  const itemsOn = (one) => [...list.on(one).filter(isShown), ...(someday.get(one) ?? [])];
  const past = [];
  const blocks = [];
  const pomodoros = [];
  let fullDays = 0;
  const bars = partsOf(period, day, list.firstDay()).map(({ key, from, to }) => {
    const items = daysFrom(from, to).flatMap((one) => {
      const own = itemsOn(one);
      if (one <= today) {
        past.push(...own.map((item) => ({ ...item, on: one })));
        blocks.push(...list.blocks(one).filter(isShown));
        pomodoros.push(...list.pomodoros(one));
        if (own.length && own.every((item) => item.isDone)) fullDays++;
      }
      return own;
    });
    return { key, ...count(items) };
  });
  const weekdays = groups(past.filter((item) => item.isDone), (item) => weekdayOf(item.on)).sort((a, b) => b.done - a.done);
  return {
    ...count(past), bars, fullDays,
    /** The weekday with the most done, as a number from 0 for Sunday, or null. */
    bestWeekday: weekdays[0]?.key ?? null,
    categories: groups(past, (item) => item.category).sort(byPlanned),
    repeating: groups(past.filter((item) => item.task.repeat), (item) => item.task).sort(byPlanned),
    /** The time blocks. They do not count in the numbers above. */
    blocks: groups(blocks, (item) => item.task).sort(byPlanned),
    /** How many Pomodoros there were in each block, and their minutes: { key, count, minutes }. `key` is the id of the block, or null. */
    pomodoros: [...Map.groupBy(pomodoros, (one) => one.block_id)].map(([key, own]) => ({ key, count: own.length, minutes: own.reduce((sum, one) => sum + one.minutes, 0) })).sort((a, b) => b.minutes - a.minutes),
  };
}

/** How many days in a row have something done. Today counts once something is done, and does not break the row before that. */
export function daysInARow(list, today) {
  const done = new Set(list.someday().filter((item) => item.isDone).map((item) => item.task.done_on));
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
