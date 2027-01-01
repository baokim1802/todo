// Works out which to-dos are on which day. Nothing here is saved or shown.
import { addDays, daysInMonth, makeDay, monthKey, monthOf, sinceMonday, weekdayOf, yearOf } from './dates.js';
import { CHALLENGE, GOAL, REPEAT, STATE } from './todo-rules.js';

const WORK_DAYS = 5;
const WEEK_DAYS = 7;
const MONTHS = 12;
const DAY_MS = 86_400_000;
const HOUR = 60;
/** The end of a day, in minutes. */
export const MIDNIGHT = 24 * HOUR;
/** "15:30" -> 930 */
export const toMinutes = (time) => { const [hours, minutes] = time.split(':').map(Number); return hours * HOUR + minutes; };
/** 930 -> "15:30" */
export const toTime = (minutes) => [Math.floor(minutes / HOUR), minutes % HOUR].map((n) => String(n).padStart(2, '0')).join(':');
/** An event, like a birthday for the whole day, or the dentist at a time. It has no box to tick. */
export const isEvent = (task) => Boolean(task.is_event);
/** A time block has a length. It can be 0, for a moment like "Wake up". */
export const isBlock = (task) => !isEvent(task) && Number.isInteger(task.minutes);
export const isAllDay = (event) => event.start === null;
/** A challenge, like 31 days of yoga, repeats from its first day to its last one. Each day when it comes has a number. */
export const isChallenge = (task) => Boolean(task.is_challenge);

/** "2027-01-15" -> 15 */
export const dateOf = (day) => Number(day.slice(8));

/** The weekdays of something that comes every week, from 0 for Sunday. Without its own ones it is the weekday of its first day. */
export const weekdaysOf = (task) => task.weekdays ?? [weekdayOf(task.day)];
/** The dates of something that comes every month, from 1 to 31. Without its own ones it is the date of its first day. */
export const datesOf = (task) => task.dates ?? [dateOf(task.day)];
/** True on one of these dates of a month. In a shorter month the 31st becomes the last day. */
const isOnDate = (dates, day) => dates.some((date) => dateOf(day) === Math.min(date, daysInMonth(yearOf(day), monthOf(day))));

const FITS = {
  [REPEAT.DAY]: () => true,
  [REPEAT.WEEKDAY]: (task, day) => sinceMonday(day) < WORK_DAYS,
  [REPEAT.WEEK]: (task, day) => weekdaysOf(task).includes(weekdayOf(day)),
  [REPEAT.MONTH]: (task, day) => isOnDate(datesOf(task), day),
  [REPEAT.YEAR]: (task, day) => monthOf(day) === monthOf(task.day) && isOnDate([dateOf(task.day)], day),
};
/** 2 for something that comes every 2 months, and 1 for every month. */
export const everyOf = (task) => task.every ?? 1;
const daysBetween = (first, day) => (Date.parse(day) - Date.parse(first)) / DAY_MS;
const mondayOf = (day) => addDays(day, -sinceMonday(day));
/** The first day of the week or month that a goal is for. */
export const goalStart = (goal, day) => (goal === GOAL.WEEK ? mondayOf(day) : `${monthKey(day)}-01`);
// How many days, weeks, months or years are between the first day and another one.
const STEPS = {
  [REPEAT.DAY]: daysBetween,
  [REPEAT.WEEK]: (first, day) => daysBetween(mondayOf(first), mondayOf(day)) / WEEK_DAYS,
  [REPEAT.MONTH]: (first, day) => (yearOf(day) - yearOf(first)) * MONTHS + monthOf(day) - monthOf(first),
  [REPEAT.YEAR]: (first, day) => yearOf(day) - yearOf(first),
};
const isItsTurn = (task, day) => everyOf(task) === 1 || STEPS[task.repeat](task.day, day) % everyOf(task) === 0;
/** True when a repeating to-do comes on this day. */
export const comesOn = (task, day) => day >= task.day && (!task.until || day <= task.until) && FITS[task.repeat](task, day) && isItsTurn(task, day);
/** The day of a to-do. For one that repeats it is the first day, from its day on, when it really comes. */
export function firstDayOf(task) {
  let { day } = task;
  const each = { ...task, every: null }; // every 2 weeks on Tuesday starts on the next Tuesday, and counts from there
  while (task.repeat && !comesOn(each, day)) day = addDays(day, 1);
  return day;
}
/** All days of a challenge, the first one first. */
function challengeDays(task) {
  const days = [];
  for (let { day } = task; day <= task.until; day = addDays(day, 1)) if (comesOn(task, day)) days.push(day);
  return days;
}
/** How many days a challenge has. */
export const lengthOf = (challenge) => challengeDays(challenge).length;
/** The last day of a challenge with so many days: { day, repeat, every, weekdays, dates }. Null when it would take too long. */
export function lastDayOf(challenge, count) {
  const end = addDays(challenge.day, CHALLENGE.MAX_SPAN);
  let left = count;
  for (let { day } = challenge; day <= end; day = addDays(day, 1)) if (comesOn(challenge, day) && --left === 0) return day;
  return null;
}
/** The first date from a year on, or for something that repeats the last one before it, when February 29 is not in that year. */
export function dayIn({ repeat, month, date }, year) {
  let own = year;
  while (!makeDay(own, month, date)) own += repeat ? -1 : 1;
  return makeDay(own, month, date);
}
/** A yearly event on the date of `day` that began in `year`. */
export const yearlyFrom = (day, year) => dayIn({ repeat: REPEAT.YEAR, month: monthOf(day), date: dateOf(day) }, year);
// The days of the week or the dates that two to-dos have to share.
const DAYS_KEY = { [REPEAT.WEEK]: weekdaysOf, [REPEAT.MONTH]: datesOf };
const daysKey = (task) => DAYS_KEY[task.repeat]?.(task).toSorted().join();
/** True when two to-dos repeat in the same way. */
export const isSameRepeat = (a, b) => a.repeat === b.repeat && everyOf(a) === everyOf(b) && daysKey(a) === daysKey(b);

export const markKey = (id, day) => `${id}:${day}`;
export const byPosition = (a, b) => a.position - b.position || a.id.localeCompare(b.id);

/**
 * Sorts the to-dos by day. `tasks`, `marks`, `categories` and `pomodoros` are the rows of the database.
 * An item is one to-do on one day: { task, day, isDone, category, block }. `day` is null in the Inbox and for a goal without a day, and `block` is the id of its block or null.
 * One of a challenge also has `number`, which is 5 on its fifth day.
 * An item of a time block is { task, day, isDone, category, start, end, own }. `start` and `end` are minutes since midnight,
 * and `own` is the time that is saved for this day: { time, minutes }.
 * An item of an event is { task, day, isDone, category, start, end }. `start` and `end` are null for the whole day.
 */
export function createList(tasks, marks, categories, pomodoros = []) {
  const known = new Map(categories.filter((one) => !one.is_deleted).map((one) => [one.id, one]));
  const markOf = new Map(marks.map((mark) => [markKey(mark.task_id, mark.day), mark]));
  const stateOf = (task, day) => markOf.get(markKey(task.id, day))?.state;
  const here = tasks.filter((task) => !task.is_deleted).sort(byPosition);
  const repeating = here.filter((task) => task.repeat);
  const single = here.filter((task) => !task.repeat);
  const byDay = Map.groupBy(single, (task) => task.day);

  const byId = new Map(here.map((task) => [task.id, task]));
  const pomodorosByDay = Map.groupBy(pomodoros, (one) => one.day);

  const daysOfChallenge = new Map(); // the id of a challenge -> its days, worked out once
  function numberOf(task, day) {
    if (!daysOfChallenge.has(task.id)) daysOfChallenge.set(task.id, challengeDays(task));
    return daysOfChallenge.get(task.id).indexOf(day) + 1;
  }
  const categoryOf = (task) => known.get(task?.category_id) ?? null;

  const isOn = (task, day) => (task.repeat ? comesOn(task, day) && stateOf(task, day) !== STATE.SKIPPED : task.day === day);
  /** The block of a to-do. A block that is not on this day any more does not count. */
  function blockOf(task, day) {
    const block = byId.get(task.block_id);
    return block && isBlock(block) && isOn(block, day) ? block.id : null;
  }
  function timesOf(task, day) {
    const { time, minutes } = task.repeat ? markOf.get(markKey(task.id, day)) ?? {} : task;
    const start = toMinutes(time ?? task.time);
    return { start, end: start + (minutes ?? task.minutes), own: { time: time ?? null, minutes: minutes ?? null } };
  }
  function eventTimes({ time, minutes }) {
    const start = time ? toMinutes(time) : null;
    return { start, end: time ? start + minutes : null };
  }
  function ownPart(task, day) {
    if (isEvent(task)) return eventTimes(task);
    if (isBlock(task)) return timesOf(task, day);
    return { block: blockOf(task, day), ...(isChallenge(task) ? { number: numberOf(task, day) } : {}) };
  }
  const toItem = (task, day) => ({
    task, day, isDone: task.repeat ? stateOf(task, day) === STATE.DONE : Boolean(task.done_on), category: categoryOf(task), ...ownPart(task, day),
  });
  const withoutDay = () => (byDay.get(null) ?? []).map((task) => toItem(task, null));
  const allOn = (day) => [...(byDay.get(day) ?? []), ...repeating.filter((task) => isOn(task, day))];

  return {
    categories: [...known.values()].sort(byPosition),
    /** Every to-do, block and event, once. */
    all: here,
    /** The to-dos of a day, without its time blocks and events. */
    on: (day) => allOn(day).filter((task) => !isBlock(task) && !isEvent(task)).sort(byPosition).map((task) => toItem(task, day)),
    /** The time blocks of a day, the earliest first. */
    blocks: (day) => allOn(day).filter(isBlock).map((task) => toItem(task, day)).sort((a, b) => a.start - b.start || a.end - b.end || byPosition(a.task, b.task)),
    /** The events of a day: first those for the whole day, then the others in the order of their time. */
    events: (day) => allOn(day).filter(isEvent).map((task) => toItem(task, day)).sort((a, b) => isAllDay(b) - isAllDay(a) || a.start - b.start || byPosition(a.task, b.task)),
    /** The Pomodoros that were finished on a day. Their category is the one of their block, or else the one of their to-do. */
    pomodoros: (day) => (pomodorosByDay.get(day) ?? []).map((one) => ({ ...one, category: categoryOf(byId.get(one.block_id)) ?? categoryOf(byId.get(one.task_id)) })),
    /** Everything without a day: the Inbox, and the goals that have none. */
    withoutDay,
    inbox: () => withoutDay().filter(({ task }) => !task.goal),
    /** The goals of a week or month. `from` is its first day. */
    goals: (goal, from) => single.filter((task) => task.goal === goal && task.goal_from === from).map((task) => toItem(task, task.day)),
    /** The goals of all weeks or months before this one that are not done. */
    goalsBefore: (goal, from) => single.filter((task) => task.goal === goal && task.goal_from < from && !task.done_on).map((task) => toItem(task, task.day)),
    /** The single to-dos from before a day that are not done, oldest first. Goals are not in it, because they stay in their week or month. */
    leftBefore: (day) => single.filter((task) => task.day && task.day < day && !task.done_on && !task.goal && !isBlock(task) && !isEvent(task)).sort((a, b) => a.day.localeCompare(b.day) || byPosition(a, b)).map((task) => toItem(task, task.day)),
    /** The challenges, the first one to start first: { task, category, days }. `days` has an item for each day. */
    challenges: () => here.filter(isChallenge).sort((a, b) => a.day.localeCompare(b.day) || byPosition(a, b)).map((task) => ({ task, category: categoryOf(task), days: challengeDays(task).map((day) => toItem(task, day)) })),
    /** One to-do on one day, or null when it is not there any more. */
    find(id, day) {
      const task = byId.get(id);
      return task && isOn(task, day) ? toItem(task, day) : null;
    },
    /** The name of a to-do or block, or an empty text when it was deleted. */
    nameOf: (id) => byId.get(id)?.text ?? '',
    /** The first day that has a to-do or a time block, or null. A birthday can start many years before. */
    firstDay: () => here.filter((task) => !isEvent(task)).map((task) => task.day ?? task.done_on).filter(Boolean).sort()[0] ?? null,
  };
}
