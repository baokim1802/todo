// Works out the Pomodoros of a time block, and what moves when the day runs late. Nothing here is saved or shown.
// All times are minutes since midnight.
import { MIDNIGHT } from './todo-list.js';

/** The lengths in minutes. After SET Pomodoros comes the long break. */
export const POMODORO = { FOCUS: 25, BREAK: 5, LONG_BREAK: 15, SET: 4 };
const SPARE = 1; // a Pomodoro may end this many minutes after its block, so one that starts a few seconds late still fits
const SHORTEST = 15; // a block is not made shorter than this

export const isLongBreak = (count) => count % POMODORO.SET === 0;
export const breakAfter = (count) => (isLongBreak(count) ? POMODORO.LONG_BREAK : POMODORO.BREAK);

/** How many Pomodoros fit from now to the end. `count` are finished already, and `isBreakFirst` means that a break comes now. */
export function fits(now, end, count, isBreakFirst) {
  let more = 0;
  let time = now + (isBreakFirst ? breakAfter(count) : 0);
  while (time + POMODORO.FOCUS <= end + SPARE) {
    more++;
    time += POMODORO.FOCUS + breakAfter(count + more);
  }
  return more;
}

/** The block at a time. Of two at the same time it is the one that is not done, and then the one that started later. */
export const blockAt = (blocks, now) => blocks.filter((one) => one.start <= now && now < one.end).sort((a, b) => a.isDone - b.isDone || b.start - a.start || a.end - b.end)[0] ?? null;

/**
 * Makes a block longer and moves the later ones that are not done. A free time between two blocks takes up the delay, and
 * a fixed block stays: the block before it gets shorter.
 * Returns { moves: [{ item, start, end }], wall }. `wall` is the fixed block that stopped it, or null.
 * `moves` is null when there is no room left.
 */
export function shift(blocks, current, by) {
  const moves = [{ item: current, start: current.start, end: current.end + by }];
  // What starts together with this block runs beside it and stays.
  const later = blocks.filter((one) => !one.isDone && one.start > current.start);
  let [before, after] = [current.end, current.end + by]; // where the blocks up to here ended, and where they end now
  let push = by;
  let wall = null;
  for (const item of later) {
    if (item.start >= after) break;
    if (item.task.is_fixed) {
      if (item.start < before) continue; // it runs beside another block
      wall = item;
      break;
    }
    if (item.start >= before) push = after - item.start;
    moves.push({ item, start: item.start + push, end: item.end + push });
    before = Math.max(before, item.end);
    after = Math.max(after, item.end + push);
  }
  const limit = wall?.start ?? MIDNIGHT;
  for (const move of moves) {
    const { item } = move;
    if (item.end > limit) continue; // it went on after the fixed block already
    move.end = Math.min(move.end, limit);
    if (move.end - move.start < Math.min(SHORTEST, item.end - item.start)) return { moves: null, wall };
  }
  return { moves, wall };
}
