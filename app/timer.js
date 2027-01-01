// The Pomodoro timer. What it is doing is kept in this browser, so it goes on after the page is opened again.
// today.js shows it.
import { kept } from './boxes.js';
import { today } from './dates.js';
import { toast } from './parts.js';
import { POMODORO, blockAt, breakAfter, isLongBreak } from './plan.js';
import * as data from './todo-data.js';

/** READY waits until you press Start. */
export const PHASE = { FOCUS: 'focus', BREAK: 'break', LONG_BREAK: 'long-break', READY: 'ready' };
const MINUTE = 60_000;
const GRACE = 2 * MINUTE; // when the bell is later than this, the computer was asleep or the page was closed

// What is kept: { phase, id, day, block, task, count, endsAt, whole, left }. `block` and `task` are ids or null, `count` is how many
// Pomodoros are finished since you started, `endsAt` and `whole` are milliseconds, and `left` has the milliseconds that are left while it is paused.
const saved = kept('todo:timer');
const savedOptions = kept('todo:timer-options');
export const PHONE = matchMedia('(max-width: 800px)');

/** The choices for this browser: { sound, notify }. */
export const options = () => ({ sound: true, notify: false, ...savedOptions.load() });
export const choose = (name, isOn) => savedOptions.save({ ...options(), [name]: isOn });

/** Minutes since midnight. */
export function minutesOf(time = Date.now()) {
  const date = new Date(time);
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
}
/** What the timer is doing, or null. */
export const state = () => { const now = saved.load(); return now?.phase ? now : null; };
export const blockOf = ({ block, day }) => (block ? data.todos().find(block, day) : null);
/** The time block that it is time for, or null. */
export const currentBlock = () => blockAt(data.todos().blocks(today()), minutesOf());
export const leftOf = ({ left, endsAt }) => left ?? Math.max(0, endsAt - Date.now());
/** How many Pomodoros a block has on a day. */
export const countOf = (block, day) => data.todos().pomodoros(day).filter((one) => one.block_id === block).length;

let changed;
let report;

/**
 * Starts a Pomodoro. `task` is the id of the to-do you work on. Without one that is open, it is the first open to-do of the block of now.
 * `count` is how many are finished since you started.
 */
export function begin(task = null, count = 0) {
  const day = today();
  const list = data.todos();
  const chosen = task && list.find(task, day);
  const isOpen = chosen?.isDone === false;
  const block = isOpen ? chosen.block : currentBlock()?.task.id ?? null;
  const first = list.on(day).find((item) => block && item.block === block && !item.isDone);
  const whole = POMODORO.FOCUS * MINUTE;
  saved.save({ phase: PHASE.FOCUS, id: crypto.randomUUID(), day, block, task: isOpen ? task : first?.task.id ?? null, count, whole, endsAt: Date.now() + whole, left: null });
}
/** Starts the next Pomodoro, after a break or in place of it. */
export const next = () => { const { task, count } = state(); begin(task, count); };
/** Says which to-do you are working on. */
export const workOn = (task) => saved.save({ ...state(), task });
export function pause() {
  const now = state();
  saved.save(now.left === null ? { ...now, left: leftOf(now) } : { ...now, left: null, endsAt: Date.now() + now.left });
}
export const stop = () => saved.save(null);

/** What happens when the time is up: a break comes after a Pomodoro, and after the break it waits for you. */
async function ring(now) {
  if (now.phase !== PHASE.FOCUS) {
    saved.save({ ...now, phase: PHASE.READY, day: today() });
    return say('The break is over', 'Press Start when you are ready.');
  }
  const count = now.count + 1;
  const isLong = isLongBreak(count);
  const whole = breakAfter(count) * MINUTE;
  saved.save({ ...now, phase: isLong ? PHASE.LONG_BREAK : PHASE.BREAK, count, whole, endsAt: now.endsAt + whole }); // not from the time it is now, so a second that is lost does not add up
  say(isLong ? 'Time for the long break' : 'Time for a break', `${breakAfter(count)} minutes`);
  return data.addPomodoro({ id: now.id, day: now.day, minutes: now.whole / MINUTE, block_id: now.block, task_id: now.task });
}

/** Runs once a second. Returns true when something changed. */
function check() {
  const now = state();
  if (!now) return false;
  if (now.phase === PHASE.READY || now.left !== null) {
    if (now.day === today()) return false;
    stop(); // it waited since yesterday
    return true;
  }
  const late = Date.now() - now.endsAt;
  if (late < 0) return false;
  if (late > GRACE) {
    stop();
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

/** Starts the clock. `show` runs every second and gets true when something changed. */
export function start({ show, problem }) {
  changed = () => show(true);
  report = problem;
  // Not when the mouse goes down: the screen is drawn again after this, and a button that is replaced before the mouse goes up is not pressed.
  document.addEventListener('click', () => { allowSound().catch(report); });
  document.addEventListener('keydown', () => { allowSound().catch(report); });
  new Worker('clock.js').onmessage = () => show(check());
}
