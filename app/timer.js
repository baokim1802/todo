// The Pomodoro timer. What it is doing is kept in this browser, so it goes on after the page is opened again.
// today.js shows it.
import { kept } from './boxes.js';
import { today } from './dates.js';
import { toast } from './parts.js';
import { POMODORO, blockAt, breakAfter, fits, isLongBreak } from './plan.js';
import * as data from './todo-data.js';

/** READY waits until you press Start. */
export const PHASE = { FOCUS: 'focus', BREAK: 'break', LONG_BREAK: 'long-break', READY: 'ready' };
const MINUTE = 60_000;
const GRACE = 2 * MINUTE; // when the bell is later than this, the computer was asleep or the page was closed

// What is kept: { phase, id, day, block, task, until, endsAt, whole, left }, or { stopped } with the block that must not start by itself again.
// `block` and `task` are ids or null, `until` is the end when there is no block, `endsAt` and `whole` are milliseconds,
// and `left` has the milliseconds that are left while it is paused.
const saved = kept('todo:timer');
const savedOptions = kept('todo:timer-options');
const PHONE = matchMedia('(max-width: 800px)');

/** The choices for this browser: { auto, sound, notify }. A phone does not start by itself, so only one device counts. */
export const options = () => ({ auto: !PHONE.matches, sound: true, notify: false, ...savedOptions.load() });
export const choose = (name, isOn) => savedOptions.save({ ...options(), [name]: isOn });

/** Minutes since midnight. */
export function minutesOf(time = Date.now()) {
  const date = new Date(time);
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
}
/** What the timer is doing, or null. */
export const state = () => { const now = saved.load(); return now?.phase ? now : null; };
export const blockOf = ({ block, day }) => (block ? data.todos().find(block, day) : null);
export const leftOf = ({ left, endsAt }) => left ?? Math.max(0, endsAt - Date.now());
export const endOf = (now) => blockOf(now)?.end ?? now.until;
/** How many Pomodoros a block has on a day. */
export const countOf = (block, day) => data.todos().pomodoros(day).filter((one) => one.block_id === block).length;

const keyOf = ({ block, day }) => `${block}:${day}`;
const halt = (now) => saved.save({ stopped: keyOf(now) });

let changed;
let isTodayShown;
let report;

/** Starts a Pomodoro: { block, day, task, until }. */
export function begin({ block, day, task, until = null }, from = Date.now()) {
  const list = data.todos();
  const isOpen = task && list.find(task, day)?.isDone === false;
  const next = isOpen ? task : list.on(day).find((item) => block && item.block === block && !item.isDone)?.task.id ?? null;
  const whole = POMODORO.FOCUS * MINUTE;
  saved.save({ phase: PHASE.FOCUS, id: crypto.randomUUID(), day, block, task: next, until, whole, endsAt: from + whole, left: null });
}
/** Says which to-do you are working on. */
export const workOn = (task) => saved.save({ ...state(), task });
export function pause() {
  const now = state();
  saved.save(now.left === null ? { ...now, left: leftOf(now) } : { ...now, left: null, endsAt: Date.now() + now.left });
}
export const stop = () => { const now = state(); if (now) halt(now); };

/** The end of a block: it is ticked, because all of its Pomodoros are over. */
function finish(now) {
  halt(now);
  const block = blockOf(now);
  return block && !block.isDone ? data.tick(block, true) : undefined;
}
const hasRoom = (now, from, isBreakFirst) => now.day === today() && fits(minutesOf(from), endOf(now), countOf(now.block, now.day), isBreakFirst) > 0;

/** What happens when the time is up. */
async function ring(now) {
  const from = now.endsAt; // not the time it is now, so a second that is lost does not add up
  const name = blockOf(now)?.task.text ?? 'Your focus time';
  if (now.phase === PHASE.FOCUS) {
    const keeping = data.addPomodoro({ id: now.id, day: now.day, minutes: now.whole / MINUTE, block_id: now.block, task_id: now.task });
    if (hasRoom(now, from, true)) {
      const count = countOf(now.block, now.day);
      const whole = breakAfter(count) * MINUTE;
      saved.save({ ...now, phase: isLongBreak(count) ? PHASE.LONG_BREAK : PHASE.BREAK, whole, endsAt: from + whole });
      say(isLongBreak(count) ? 'Time for the long break' : 'Time for a break', `${breakAfter(count)} minutes`);
      return keeping;
    }
    say(`${name} is finished`, 'Well done!');
    return Promise.all([keeping, finish(now)]);
  }
  if (!hasRoom(now, from, false)) { say('The break is over', `${name} is finished.`); return finish(now); }
  if (options().auto) { begin(now, from); say('The break is over', 'The next Pomodoro starts.'); } else {
    saved.save({ ...now, phase: PHASE.READY });
    say('The break is over', 'Press Start when you are ready.');
  }
}

/** Starts the block of this time by itself, while the Today screen is open. */
function startBlock() {
  if (!options().auto || !isTodayShown()) return false;
  const day = today();
  const block = blockAt(data.todos().blocks(day).filter((one) => one.task.has_timer && !one.isDone), minutesOf());
  if (!block || saved.load()?.stopped === keyOf({ block: block.task.id, day }) || !fits(minutesOf(), block.end, countOf(block.task.id, day), false)) return false;
  begin({ block: block.task.id, day });
  return true;
}

/** Runs once a second. Returns true when something changed. */
function check() {
  const now = state();
  if (!now) return startBlock();
  // The block, or the to-do of a Pomodoro without a block, was ticked or deleted.
  const about = now.block ?? now.task;
  if (about && data.todos().find(about, now.day)?.isDone !== false) { halt(now); return true; }
  if (now.phase === PHASE.READY || now.left !== null) {
    if (now.day === today() && minutesOf() < endOf(now)) return false;
    halt(now);
    return true;
  }
  const late = Date.now() - now.endsAt;
  if (late < 0) return false;
  if (late > GRACE) {
    saved.save(null);
    toast('The timer stopped, because this page was closed or the computer was asleep.');
    return true;
  }
  ring(now).then(changed).catch(report);
  return true;
}

// ---------- the bell ----------

const NOTES = [659, 784, 1047]; // e, g and c
const NOTE_SECONDS = 0.22;
const FADE_SECONDS = 1.1;
const LOUD = 0.25;
let audio = null;
/** A browser allows sound only after you pressed something on the page. */
export const canRing = () => audio?.state === 'running';
async function allowSound() {
  if (canRing()) return;
  audio ??= new AudioContext();
  await audio.resume();
  changed();
}
function bell() {
  if (!canRing()) return;
  NOTES.forEach((note, i) => {
    const [tone, volume] = [audio.createOscillator(), audio.createGain()];
    const from = audio.currentTime + i * NOTE_SECONDS;
    tone.frequency.value = note;
    volume.gain.setValueAtTime(LOUD, from);
    volume.gain.exponentialRampToValueAtTime(0.001, from + FADE_SECONDS);
    tone.connect(volume).connect(audio.destination);
    tone.start(from);
    tone.stop(from + FADE_SECONDS);
  });
}
export const canNotify = () => 'Notification' in window && !PHONE.matches;
/** Asks the browser to allow notifications. Returns false when it does not. */
export const askToNotify = async () => await Notification.requestPermission() === 'granted';

function say(title, body) {
  const { sound, notify } = options();
  if (sound) bell();
  if (notify && canNotify() && Notification.permission === 'granted' && !document.hasFocus()) {
    const note = new Notification(title, { body, icon: 'icon-192.png', tag: 'timer' });
    note.onclick = () => { window.focus(); note.close(); };
  } else toast(title);
}

/** Starts the clock. `show` runs every second and gets true when something changed, and `isOpen` says if the Today screen is on the page. */
export function start({ show, isOpen, problem }) {
  changed = () => show(true);
  isTodayShown = isOpen;
  report = problem;
  // Not when the mouse goes down: the screen is drawn again after this, and a button that is replaced before the mouse goes up is not pressed.
  document.addEventListener('click', () => { allowSound().catch(report); });
  document.addEventListener('keydown', () => { allowSound().catch(report); });
  new Worker('clock.js').onmessage = () => show(check());
}
