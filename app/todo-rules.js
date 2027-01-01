// Names and limits of the to-dos. The database checks the same ones in supabase/schema.sql.

export const TABLE = { CATEGORIES: 'todo_categories', TASKS: 'todo_tasks', MARKS: 'todo_marks', POMODOROS: 'todo_pomodoros', KEYS: 'todo_keys' };

export const REPEAT = { DAY: 'day', WEEKDAY: 'weekday', WEEK: 'week', MONTH: 'month', YEAR: 'year' };
export const REPEAT_LABEL = { [REPEAT.DAY]: 'Every day', [REPEAT.WEEKDAY]: 'Monday to Friday', [REPEAT.WEEK]: 'Every week on…', [REPEAT.MONTH]: 'Every month on…', [REPEAT.YEAR]: 'Every year' };

/** What can come every 2, 3 or more times, like every 2 months: the word for the form. */
export const UNITS = { [REPEAT.DAY]: 'days', [REPEAT.WEEK]: 'weeks', [REPEAT.MONTH]: 'months', [REPEAT.YEAR]: 'years' };
export const MAX_EVERY = 99;
/** The last date that a month can have. */
export const MAX_DATE = 31;
/** The years that a yearly event can begin in, like the year of birth. */
export const YEARS = { FIRST: 1900, LAST: 2099 };

/** A goal is a to-do for a whole week or month. It can have a day as well. */
export const GOAL = { WEEK: 'week', MONTH: 'month' };
/** The columns of a to-do that is not a goal. */
export const NO_GOAL = { goal: null, goal_from: null };

/** What happened to a repeating to-do on one day. */
export const STATE = { OPEN: 'open', DONE: 'done', SKIPPED: 'skipped' };

/** The colors of categories from before you could choose any color. The database still has their names. */
const OLD_COLOR = { red: '#e2584d', peach: '#f29a5c', butter: '#f0c43c', green: '#74a856', sky: '#58a6cf', pink: '#ec86a8', cocoa: '#9a6a48', gray: '#8d9298' };
/** The color of a category as the browser needs it, like "#3f7fbf". */
export const colorOf = (category) => OLD_COLOR[category.color] ?? category.color;

/** True for Birthday and Anniversary, the categories that everybody has. They cannot be changed or deleted. */
export const isFixed = (category) => Boolean(category.fixed);

/**
 * A challenge is a to-do that comes a fixed number of times. Each time is one of its days, also when it does not come every day. MAX_SPAN is how many days the last one can be after the first one, about 10 years.
 * With a playlist each day has its own video. Usually the first video is an introduction, so day 1 has the second one.
 */
export const CHALLENGE = { USUAL_DAYS: 30, MAX_DAYS: 366, MAX_SPAN: 3660, USUAL_VIDEO: 2, MAX_VIDEO: 5000 };
/** How a challenge can repeat. Every year would take too long. */
export const CHALLENGE_REPEATS = [REPEAT.DAY, REPEAT.WEEKDAY, REPEAT.WEEK, REPEAT.MONTH];

export const MAX_LETTERS = { TEXT: 300, NOTE: 2000, CATEGORY: 30, LINK: 500 };

/** The screens and parts of screens. An element with data-todo="week" shows the week. */
export const VIEW = { TODAY: 'today', WEEK: 'week', MONTH: 'month', YEAR: 'year', YEAR_DAY: 'year-day', INBOX: 'inbox', STATS: 'stats', CHALLENGES: 'challenges', CHALLENGE: 'challenge', THREE: 'three', LEFT: 'left' };

/** What the filter shows besides one category. */
export const FILTER = { ALL: '', NONE: 'none' };

/** How long a time the statistics are about. */
export const PERIOD = { WEEK: 'week', MONTH: 'month', YEAR: 'year', ALL: 'all' };
