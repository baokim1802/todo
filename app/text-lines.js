// What the weekly schedule and the birthdays as text have in common: one line for each block or event. Nothing here is saved or shown.
import { MAX_LETTERS } from './todo-rules.js';

export const squeeze = (text) => text.normalize('NFC').trim().replace(/\s+/g, ' ');
/** The name of a line for comparing, without a difference between large and small letters. */
export const nameOf = (entry) => squeeze(entry.text).toLowerCase();
/** Puts the parts of a line together, with the category at the end. Empty parts are left out. */
export const joinLine = (parts, category) => squeeze([...parts, category ? `#${category.name}` : ''].filter(Boolean).join(' '));
export const categoryOf = (task, categories) => categories.find((one) => one.id === task.category_id) ?? null;

/** The category with this name. One that is not there yet is added to `categories`, without an id. */
function findCategory(tag, categories) {
  const name = tag.trim();
  if (name.length > MAX_LETTERS.CATEGORY) throw new Error(`The name of a category can have at most ${MAX_LETTERS.CATEGORY} letters.`);
  const known = categories.find((one) => squeeze(one.name).toLowerCase() === name.toLowerCase());
  if (!known) categories.push({ name });
  return known ?? categories.at(-1);
}
/** Reads the end of a line, like "Meeting #Work": { text, category }. */
export function readName(words, categories) {
  const [, text, tag] = /^(.*?)(?:(?:^| )#([^#]+))?$/.exec(words);
  if (!text) throw new Error('The name is missing.');
  if (text.length > MAX_LETTERS.TEXT) throw new Error(`A name can have at most ${MAX_LETTERS.TEXT} letters.`);
  return { text, category: tag ? findCategory(tag, categories) : null };
}

/**
 * Compares a text with the entries that are there, `old`: { added, changed, removed, newCategories }.
 * `added` has entries, `changed` has { before, entry }, and `removed` has the old entries that no line is about.
 * `newCategories` are those that only the text has. They need an id before they are used.
 * `show` makes the line of an entry, and `read` reads one. `matches` are how a line finds its old entry, the closest first,
 * and `isSame` says if nothing is different. A mistake in a line is an error with its number.
 */
export function compareLines(text, old, categories, { show, read, matches, isSame }) {
  const known = [...categories];
  let left = old;
  let lines = [];
  text.split('\n').forEach((raw, i) => {
    const line = squeeze(raw);
    if (!line) return;
    // A line that nobody changed is never read, so any name in it is right.
    const same = left.find((one) => show(one) === line);
    if (same) { left = left.filter((one) => one !== same); return; }
    try { lines.push(read(line, known)); } catch (err) { throw new Error(`Line ${i + 1}: ${err.message}`); }
  });
  const changed = [];
  for (const match of matches) {
    lines = lines.filter((entry) => {
      const before = left.find((one) => JSON.stringify(match(one)) === JSON.stringify(match(entry)));
      if (!before) return true;
      left = left.filter((one) => one !== before);
      if (!isSame(before, entry)) changed.push({ before, entry });
      return false;
    });
  }
  return { added: lines, changed, removed: left, newCategories: known.slice(categories.length) };
}
