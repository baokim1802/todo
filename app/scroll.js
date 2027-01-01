// Scrolls Week, Month and Year to what is now.
import { today } from './dates.js';
import { blockAt } from './plan.js';
import { PHONE, minutesOf } from './timer.js';
import { itemOf } from './todo-ui.js';

/**
 * The line of the block or event of now. Between two of them it is the next one, and at the end of the day the last one.
 * In Month on a phone there is none, because the list is below the month and the month would go out of sight.
 */
function lineOfNow() {
  const lines = [...document.querySelectorAll(`.day-plan [data-day="${today()}"]`)].filter((el) => !(PHONE.matches && el.closest('.month-page')));
  const planned = lines.map((el) => ({ ...itemOf(el), el })).filter(({ start }) => start !== null);
  const time = minutesOf();
  return (blockAt(planned, time) ?? planned.find(({ start }) => start > time) ?? planned.at(-1))?.el;
}

/** Brings what is now to the middle: a line of Week or Month, or the month of now in Year. */
export function scrollToNow() {
  const el = lineOfNow() ?? document.querySelector('.small-month.now');
  if (!el) return;
  const list = PHONE.matches ? null : el.closest('[data-keep]'); // on a computer only the list moves, and the title stays
  const box = list ?? document.querySelector('#main');
  const [line, around] = [el, box].map((one) => one.getBoundingClientRect());
  box.scrollTop += (line.top + line.bottom - around.top - around.bottom) / 2;
}

const OPENS_TODAY = ['to-today', 'this-year', 'step-week', 'pick'].map((name) => `[data-todo-do="${name}"]`).join();
/** Scrolls also after a button that can bring today on the screen. todo-ui.js has drawn the screen before this runs. */
export function start() {
  document.addEventListener('click', ({ target }) => {
    const button = target.closest(OPENS_TODAY);
    if (button && (button.dataset.day ?? today()) === today()) scrollToNow();
  });
}
