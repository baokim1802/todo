// Works out which to-dos are on which day. Nothing here is saved or shown.
import { daysInMonth, monthOf, sinceMonday, weekdayOf, yearOf } from './dates.js';
import { REPEAT, STATE } from './todo-rules.js';

const WORK_DAYS = 5;
const dateOf = (day) => Number(day.slice(8));

/** True on the same date of a month. In a shorter month the 31st becomes the last day. */
const isSameDate = (first, day) => dateOf(day) === Math.min(dateOf(first), daysInMonth(yearOf(day), monthOf(day)));

const FITS = {
  [REPEAT.DAY]: () => true,
  [REPEAT.WEEKDAY]: (first, day) => sinceMonday(day) < WORK_DAYS,
  [REPEAT.WEEK]: (first, day) => weekdayOf(day) === weekdayOf(first),
  [REPEAT.MONTH]: isSameDate,
  [REPEAT.YEAR]: (first, day) => monthOf(day) === monthOf(first) && isSameDate(first, day),
};
/** True when a repeating to-do comes on this day. */
export const comesOn = (task, day) => day >= task.day && (!task.until || day <= task.until) && FITS[task.repeat](task.day, day);

export const markKey = (id, day) => `${id}:${day}`;
export const byPosition = (a, b) => a.position - b.position || a.id.localeCompare(b.id);

/**
 * Sorts the to-dos by day. `tasks`, `marks` and `categories` are the rows of the database.
 * An item is one to-do on one day: { task, day, isDone, category }. `day` is null for someday.
 */
export function createList(tasks, marks, categories) {
  const known = new Map(categories.filter((one) => !one.is_deleted).map((one) => [one.id, one]));
  const states = new Map(marks.map((mark) => [markKey(mark.task_id, mark.day), mark.state]));
  const here = tasks.filter((task) => !task.is_deleted).sort(byPosition);
  const repeating = here.filter((task) => task.repeat);
  const single = here.filter((task) => !task.repeat);
  const byDay = Map.groupBy(single, (task) => task.day);

  const toItem = (task, day) => ({ task, day, isDone: task.repeat ? states.get(markKey(task.id, day)) === STATE.DONE : Boolean(task.done_on), category: known.get(task.category_id) ?? null });
  const isOn = (task, day) => comesOn(task, day) && states.get(markKey(task.id, day)) !== STATE.SKIPPED;

  return {
    categories: [...known.values()].sort(byPosition),
    repeating,
    on: (day) => [...(byDay.get(day) ?? []), ...repeating.filter((task) => isOn(task, day))].sort(byPosition).map((task) => toItem(task, day)),
    someday: () => (byDay.get(null) ?? []).map((task) => toItem(task, null)),
    /** The single to-dos from before a day that are not done, oldest first. */
    leftBefore: (day) => single.filter((task) => task.day && task.day < day && !task.done_on).sort((a, b) => a.day.localeCompare(b.day) || byPosition(a, b)).map((task) => toItem(task, task.day)),
    /** One to-do on one day, or null when it is not there any more. */
    find(id, day) {
      const task = here.find((one) => one.id === id);
      if (!task) return null;
      return (task.repeat ? isOn(task, day) : task.day === day) ? toItem(task, day) : null;
    },
    /** The first day that has a to-do, or null. */
    firstDay: () => here.map((task) => task.day ?? task.done_on).filter(Boolean).sort()[0] ?? null,
  };
}
