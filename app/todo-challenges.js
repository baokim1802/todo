// The Challenges screen as HTML: a card with a stamp for each day of a challenge. todo-ui.js puts it on the page and does what its buttons say.
import { addDays, showDay, today, yearOf } from './dates.js';
import { empty, esc, plural } from './parts.js';
import * as data from './todo-data.js';
import { isYoutube, linkOn, playlistOf, playlistPage } from './todo-links.js';
import { toMinutes } from './todo-list.js';
import { VIEW } from './todo-rules.js';
import { challengeNumbers } from './todo-stats.js';
import { badge, icon, showTime, tickBox, tint } from './todo-views.js';

const MANY = 62; // a challenge with more days has smaller stamps
const WEB_ADDRESS = /https?:\/\/[^\s<]+/g;

const isOver = ({ task }, now) => task.until < now;
const shortDay = (day) => showDay(day, { month: 'short', day: 'numeric', ...(yearOf(day) === yearOf(today()) ? {} : { year: 'numeric' }) });
const dates = ({ day, until }) => `${shortDay(day)} – ${shortDay(until)}`;
const outside = (href, label, cls) => `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
/** The note, where web addresses are links. */
const noteText = (note) => esc(note).replace(WEB_ADDRESS, (address) => `<a href="${address}" target="_blank" rel="noopener noreferrer">${address}</a>`);

/** One day of a challenge. Its box can be ticked until the end of the challenge, but not before the day comes. */
function stamp(item, at, now) {
  const { day, number, isDone } = item;
  const isLater = day > now && !isDone;
  const cls = [day === now ? 'today' : '', isLater ? 'later' : '', day < now && !isDone ? 'missed' : ''].filter(Boolean).join(' ');
  const label = `Day ${number}, ${showDay(day, { weekday: 'long', month: 'long', day: 'numeric' })}`;
  return `<li class="${cls}" data-id="${item.task.id}" data-day="${day}" title="${label}">${isLater ? '' : tickBox(item, at, label)}<b>${number}</b></li>`;
}

/** The animal beside the stamps, and what it says: { mood, words, about }. */
function buddyOf({ days }, numbers, now) {
  const item = days.find(({ day }) => day === now);
  const next = days.find(({ day }) => day > now);
  const all = days.length;
  if (numbers.done === all) return { mood: 'party', words: 'You did it!', about: plural(all, 'day') };
  if (!item && next) return { mood: 'asleep', words: next.day === addDays(now, 1) ? 'Tomorrow' : shortDay(next.day), about: `Day ${next.number}` };
  if (!item) return { mood: 'awake', words: `${numbers.done} of ${all}`, about: 'days done' };
  return item.isDone ? { mood: 'party', words: 'Yay, done!', about: `Day ${item.number} of ${all}` } : { mood: 'awake', words: `Day ${item.number}`, about: `of ${all}` };
}

function card(one, at, now) {
  const { task, category, days } = one;
  const numbers = challengeNumbers(one, now);
  const { mood, words, about } = buddyOf(one, numbers, now);
  const item = days.find(({ day }) => day === now);
  const verb = task.link && isYoutube(task.link) ? 'Watch' : 'Open';
  const list = task.link && playlistOf(task.link);
  const main = !task.link ? '' : item ? outside(linkOn(task, item.number), `${verb} day ${item.number}`, `btn ${item.isDone ? '' : 'primary'}`) : list ? '' : outside(task.link, verb, 'btn');
  const buttons = `${main}${item && !item.isDone ? `<button class="btn" data-todo-do="toggle">Done</button>` : ''}`;
  const number = (count, name) => `<li><b>${count}</b> ${name}</li>`;
  return `<section class="challenge ${tint(category)}">
    <div class="buddy ${mood}"><i></i><strong>${words}</strong><small>${about}</small></div>
    <div class="challenge-body"><header>${category ? badge(category) : ''}<h2><button data-todo-do="edit-challenge" data-challenge="${task.id}" data-key="challenge:${task.id}">${esc(task.text)}</button></h2><small>${dates(task)}${task.time ? ` · ${showTime(toMinutes(task.time))}` : ''}</small>${list ? outside(playlistPage(list.id), 'All videos', 'link') : ''}</header>
      <div class="row" data-id="${task.id}" data-day="${now}">${buttons}<ul class="numbers">${number(numbers.done, 'done')}${number(numbers.inARow, 'in a row')}${number(numbers.best, 'best row')}${number(numbers.left, 'to go')}</ul></div>${task.note ? `<p class="challenge-note">${noteText(task.note)}</p>` : ''}
      <ol class="stamps ${days.length > MANY ? 'many' : ''}">${days.map((day) => stamp(day, at, now)).join('')}</ol></div></section>`;
}

/** A challenge that is over, as one line that opens its card. */
function overLine(one) {
  const { done } = challengeNumbers(one, today());
  const isFull = done === one.days.length;
  return `<li><button data-todo-do="open-challenge" data-challenge="${one.task.id}"><i class="${isFull ? 'full' : ''}"></i><b>${esc(one.task.text)}</b><small>${done} of ${one.days.length}</small><small>${dates(one.task)}</small></button></li>`;
}

function challenges(at) {
  const now = today();
  const all = data.todos().challenges();
  const running = all.filter((one) => !isOver(one, now));
  const over = all.filter((one) => isOver(one, now)).reverse();
  return `<div class="page challenges-page"><div class="top"><h1>Challenges</h1><button class="btn primary" data-todo-do="edit-challenge">New challenge</button></div>
    ${running.length ? `<div class="challenges ${running.length > 1 ? 'two' : ''} ${running.length > 2 ? 'more' : ''}">${running.map((one) => card(one, at, now)).join('')}</div>` : over.length ? '' : empty('No challenge yet')}
    ${over.length ? `<section class="card over"><h2>Finished</h2><ul>${over.map(overLine).join('')}</ul></section>` : ''}</div>`;
}

/** The card of one challenge in a pop-up. It is empty when the challenge was deleted on another device. */
function challenge(at, { challenge: id }) {
  const one = data.todos().challenges().find(({ task }) => task.id === id);
  return one ? card(one, at, today()) : '';
}
/** What these screens add to the ones of todo-views.js. */
export const views = { [VIEW.CHALLENGES]: challenges, [VIEW.CHALLENGE]: challenge };
