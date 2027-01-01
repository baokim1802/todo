// The key for an iPhone shortcut, in Settings. With it a shortcut adds to-dos without a sign-in.
// The database keeps only the hash of the key, so the key is shown once, when it is made.
import { SETTINGS, ask, esc, openSheet } from './parts.js';
import { TABLE } from './todo-rules.js';

const KEY_BYTES = 32;
const FUNCTION = 'todo_add'; // the function in supabase/schema.sql
const toHex = (bytes) => [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
const makeKey = () => toHex(crypto.getRandomValues(new Uint8Array(KEY_BYTES)));
const hashOf = async (key) => toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))));
const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

const copyRow = (name, value) => `<div class="copy"><small>${name}</small><code>${esc(value)}</code><button class="btn" data-do="copy" data-copy="${esc(value)}">Copy</button></div>`;

/** What to do on the iPhone. `key` is there only right after it was made. */
const steps = ({ url, publishableKey }, key) => `<ol class="steps">
  <li>In the app Shortcuts make a new shortcut. Add the action <b>Ask for Input</b>, or <b>Dictate Text</b> to say it.</li>
  <li>Add the action <b>Get Contents of URL</b> with this address:${copyRow('URL', `${url.replace(/\/+$/, '')}/rest/v1/rpc/${FUNCTION}`)}</li>
  <li>Open its arrow. Choose the method <b>POST</b>, and add one header:${copyRow('Key', 'apikey')}${copyRow('Text', publishableKey)}</li>
  <li>Choose <b>JSON</b> as the request body, and add two text fields. The first one is your key:${copyRow('Key', 'key')}${key ? copyRow('Text', key) : '<p><small>Its text is the key you copied when you made it.</small></p>'}
    The second one has the name <b>text</b>, and its text is what you typed or said in the first step.</li></ol>
  <p>Each line becomes one to-do for today. More text fields are possible: <b>day</b> (today, tomorrow, someday for the Inbox, or a date like 2026-12-31), <b>time</b> (like 09:30) and <b>category</b> (its name).</p>`;

/** Opens the pop-up. `made` is the key that was made just now. */
export async function shortcutSheet(db, connection, made = null) {
  const [saved] = await db.select(TABLE.KEYS, `user_id=eq.${db.user.id}&order=user_id`);
  // "Today" follows the place where you use the app.
  if (saved && saved.time_zone !== timeZone()) await db.update(TABLE.KEYS, `user_id=eq.${db.user.id}`, { time_zone: timeZone() });
  const about = made ? '<p class="notice">Copy the key now: it is shown only this once. With it a shortcut can add to-dos, and nothing else.</p>'
    : saved ? '<p>You have a key. It cannot be shown again, so if you lost it, make a new one.</p>'
      : '<p>Add to-dos from your iPhone without opening the app, for example with “Hey Siri”. The shortcut needs a key, which can only add to-dos.</p>';
  openSheet('iPhone shortcut', `${about}${saved ? steps(connection, made) : ''}
    <footer>${saved ? '<button class="btn" data-do="remove-key">Remove the key</button>' : ''}<button class="btn ${saved ? '' : 'primary'}" data-do="new-key">${saved ? 'New key' : 'Make a key'}</button></footer>`, SETTINGS);
}

/** Makes a key and shows it. The key from before stops working. */
export async function newKey(db, connection) {
  const mine = `user_id=eq.${db.user.id}`;
  const isThere = (await db.select(TABLE.KEYS, `${mine}&order=user_id`)).length > 0;
  if (isThere && !await ask('Make a new key? The one in your shortcut stops working.', 'New key')) return;
  const key = makeKey();
  const row = { hash: await hashOf(key), time_zone: timeZone() };
  await (isThere ? db.update(TABLE.KEYS, mine, row) : db.insert(TABLE.KEYS, row));
  await shortcutSheet(db, connection, key);
}

export async function removeKey(db, connection) {
  if (!await ask('Remove the key? Your shortcut stops working.', 'Remove')) return;
  await db.remove(TABLE.KEYS, `user_id=eq.${db.user.id}`);
  await shortcutSheet(db, connection);
}
