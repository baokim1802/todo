// The lengths of the Pomodoros and their breaks, and which time block is now. Nothing here is saved or shown.

/** The lengths in minutes. After SET Pomodoros comes the long break. */
export const POMODORO = { FOCUS: 25, BREAK: 5, LONG_BREAK: 15, SET: 4 };

export const isLongBreak = (count) => count % POMODORO.SET === 0;
/** How long the break is after so many Pomodoros. */
export const breakAfter = (count) => (isLongBreak(count) ? POMODORO.LONG_BREAK : POMODORO.BREAK);

/** The block at a time, in minutes since midnight. Of two at the same time it is the one that is not done, and then the one that started later. */
export const blockAt = (blocks, now) => blocks.filter((one) => one.start <= now && now < one.end).sort((a, b) => a.isDone - b.isDone || b.start - a.start || a.end - b.end)[0] ?? null;
