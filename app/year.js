// The Year screen: twelve small months with a dot for each event. Pointing at a day shows the names, and pressing it opens its events.
import { daysInMonth, monthKey, monthName, showDay, sinceMonday, today, weekOf, yearOf } from './dates.js';
import { closeSheet, esc, openSheet } from './parts.js';
import * as data from './todo-data.js';
import { VIEW } from './todo-rules.js';
import { draw, look } from './todo-ui.js';
import { eventsOn, filterField, fullName, planLines, planMarks, roundDot, step } from './todo-views.js';

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

let chosen = null; // the year you chose, or null for this year
const shownYear = () => chosen ?? yearOf(today());

const daysOf = (key) => Array.from({ length: daysInMonth(...key.split('-').map(Number)) }, (_, i) => `${key}-${String(i + 1).padStart(2, '0')}`);

function dayCell(day, events) {
  const names = events.map(fullName).join(', ');
  return `<button class="${day === today() ? 'today' : ''}" data-todo-do="year-day" data-day="${day}" aria-label="${showDay(day)}${names ? `: ${names}` : ''}"><b>${Number(day.slice(8))}</b>${planMarks(events)}${names ? `<span class="day-names">${events.map(({ task, category }) => `<span>${roundDot(category)}${esc(task.text)}</span>`).join('')}</span>` : ''}</button>`;
}

function yearView(at) {
  const year = shownYear();
  const letters = weekOf(today()).map((day) => `<small>${showDay(day, { weekday: 'narrow' })}</small>`).join('');
  const categories = new Map(); // the categories of the events in this year: id -> category. Those without one are at null
  const month = (number) => {
    const key = `${year}-${String(number).padStart(2, '0')}`;
    const days = daysOf(key);
    const cells = days.map((day) => {
      const events = eventsOn(day, at);
      for (const { category } of events) categories.set(category?.id ?? null, category);
      return dayCell(day, events);
    });
    return `<section class="small-month ${key === monthKey(today()) ? 'now' : ''}"><h2><button data-todo-do="open-month" data-month="${key}">${monthName(number)}</button></h2><div class="small-days">${letters}${'<i></i>'.repeat(sinceMonday(days[0]))}${cells.join('')}</div></section>`;
  };
  const months = MONTHS.map(month).join('');
  const names = [...data.todos().categories, null].filter((one) => categories.has(one?.id ?? null)).map((one) => `<li>${roundDot(one)}${one ? esc(one.name) : 'No category'}</li>`).join('');
  return `<div class="page year-page"><div class="top"><h1>${year}</h1>${filterField(at)}${chosen === null ? '' : '<button class="btn" data-todo-do="this-year">This year</button>'}${step('back', 'step-year', 'The year before')}${step('next', 'step-year', 'The year after')}</div>
    <div class="year-grid"><div class="months">${months}</div>${names ? `<aside class="note color-names"><h3>What the dots mean</h3><ul>${names}</ul></aside>` : ''}</div></div>`;
}

function showYear(year) {
  chosen = year === yearOf(today()) ? null : year;
  draw();
}
/** The events of one day in a pop-up, where each can be opened, and the ways to the other screens of this day. */
function yearDay(at, { day }) {
  const go = (view, name) => `<button class="btn" data-todo-do="go-to" data-view="${view}" data-day="${day}">${name}</button>`;
  return `${planLines(eventsOn(day, at), at) || '<p>No events on this day.</p>'}
    <button class="link" data-todo-do="new-event" data-day="${day}">New event</button>
    <footer>${go(VIEW.TODAY, 'Open the day')}${go(VIEW.WEEK, 'Week')}${go(VIEW.MONTH, 'Month')}</footer>`;
}
function openDay(day) {
  openSheet(showDay(day), `<div data-todo="${VIEW.YEAR_DAY}" data-day="${day}"></div>`);
  draw();
}
/** Opens another screen at a day. Today always starts at today, so the day is chosen after the screen has changed. */
function goTo(view, choice) {
  window.addEventListener('hashchange', () => { look(choice); draw(); }, { once: true });
  location.hash = `#/${view === VIEW.TODAY ? '' : view}`;
}

const actions = {
  'step-year': ({ dataset }) => showYear(shownYear() + Number(dataset.step)),
  'this-year': () => showYear(yearOf(today())),
  'open-month': ({ dataset }) => goTo(VIEW.MONTH, { month: dataset.month }),
  'year-day': ({ dataset }) => openDay(dataset.day),
  'go-to'({ dataset }) { closeSheet(); goTo(dataset.view, { day: dataset.day, month: monthKey(dataset.day) }); },
};

/** What the Year screen adds to the to-dos. */
export const more = { views: { [VIEW.YEAR]: yearView, [VIEW.YEAR_DAY]: yearDay }, actions };
