// Names and limits of the to-dos. The database checks the same ones in supabase/schema.sql.

export const TABLE = { CATEGORIES: 'todo_categories', TASKS: 'todo_tasks', MARKS: 'todo_marks', POMODOROS: 'todo_pomodoros', KEYS: 'todo_keys' };

export const REPEAT = { DAY: 'day', WEEKDAY: 'weekday', WEEK: 'week', MONTH: 'month', YEAR: 'year' };
export const REPEAT_LABEL = { [REPEAT.DAY]: 'Every day', [REPEAT.WEEKDAY]: 'Monday to Friday', [REPEAT.WEEK]: 'Every week on…', [REPEAT.MONTH]: 'Every month', [REPEAT.YEAR]: 'Every year' };

/** What happened to a repeating to-do on one day. */
export const STATE = { OPEN: 'open', DONE: 'done', SKIPPED: 'skipped' };

/** The ready colors of categories. todo.css has a rule for each. A category can also have a color of your own, like "#3f7fbf". */
export const COLOR = { RED: 'red', PEACH: 'peach', BUTTER: 'butter', GREEN: 'green', SKY: 'sky', PINK: 'pink', COCOA: 'cocoa', GRAY: 'gray' };

export const MAX_LETTERS = { TEXT: 300, NOTE: 2000, CATEGORY: 30 };

/** The screens and parts of screens. An element with data-todo="week" shows the week. */
export const VIEW = { TODAY: 'today', WEEK: 'week', MONTH: 'month', SOMEDAY: 'someday', STATS: 'stats', THREE: 'three', LEFT: 'left' };

/** What the filter shows besides one category. */
export const FILTER = { ALL: '', NONE: 'none' };

/** How long a time the statistics are about. */
export const PERIOD = { WEEK: 'week', MONTH: 'month', YEAR: 'year', ALL: 'all' };
