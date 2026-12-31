// What comes before an app opens: the address of the database, and the sign-in. The diary and the to-do app share it.
// There is no "create account" on purpose: sign-ups are turned off in Supabase and people are added in its dashboard.
import { esc, field } from './parts.js';
import { HTTP, isOffline } from './supa.js';

const LINK_TYPES = ['invite', 'recovery'];
const SETUP = 'setup'; // the part of a link that has the address of the database

export const page = (inner) => { document.getElementById('main').innerHTML = `<div class="signin">${inner}<p id="say" role="alert"></p></div>`; };
const say = (text) => { document.getElementById('say').textContent = text; };

/** Shows a form and resolves when `work` has succeeded. The reason is shown when it fails. */
export const form = (inner, work) => new Promise((resolve) => {
  page(inner);
  document.querySelector('.signin form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = e.target.querySelector('button');
    button.disabled = true;
    say('');
    try { resolve(await work(new FormData(e.target))); } catch (err) { say(isOffline(err) ? 'You need internet for this.' : err.message); }
    button.disabled = false;
  });
});

// ---------- the address of the database ----------

const isConnection = (to) => /^https?:\/\/[^\s/]+\/?$/.test(to?.url ?? '') && Boolean(to.publishableKey);
/** A link that saves typing the address on another device. It has no secret: the sign-in is still needed. */
export const setupLink = (connection) => `${location.origin}${location.pathname}#${SETUP}=${encodeURIComponent(btoa(JSON.stringify(connection.load())))}`;

/** Reads what a link put after '#', and cleans the address. */
export function readHash() {
  const hash = new URLSearchParams(location.hash.slice(1));
  if (!['access_token', 'error_description', SETUP].some((name) => hash.has(name))) return null;
  history.replaceState(null, '', `${location.pathname}#/`);
  return hash;
}

/** The address in a link from Add a device, or null when there is none or the link was cut. */
function readSetup(params) {
  if (!params?.has(SETUP)) return null;
  try { const to = JSON.parse(atob(params.get(SETUP))); return isConnection(to) ? to : null; } catch { return null; }
}

/** Finds the address of the database, or asks for it. `connection` keeps it, `title` is the heading as HTML, and `what` is what the device does not know yet. */
export async function chooseConnection(connection, link, title, what) {
  if (window.SUPABASE_CONNECTION) connection.save(window.SUPABASE_CONNECTION);
  if (connection.load()) return; // a link never changes the address of a device that has one
  const sent = readSetup(link);
  if (sent) return connection.save(sent);
  await form(`<h1>${title}</h1><p>This device does not know ${what} yet. On a device you already use, choose <b>Settings → Add a device</b> and paste the link here. For the first device, fill in both fields: they are in Supabase under Project Settings.</p><form>
    ${field('Link, or Project URL', 'url', { type: 'url', required: true, attrs: 'placeholder="https://….supabase.co" autocomplete="off"' })}
    ${field('Publishable key', 'key', { attrs: 'placeholder="sb_publishable_…" autocomplete="off"', hint: 'Leave this empty when you paste a link' })}
    <button class="btn primary">Continue</button></form>`, (values) => {
    const address = values.get('url').trim();
    const to = readSetup(new URLSearchParams(address.split('#')[1])) ?? { url: address, publishableKey: values.get('key').trim() };
    if (!isConnection(to)) throw new Error('Paste the whole link, or fill in a Project URL like https://name.supabase.co and the key.');
    connection.save(to);
  });
}

// ---------- sign in ----------

const choosePassword = (db) => form(`<h1>Choose a password</h1><p>Signed in as ${esc(db.user.email)}.</p><form>
  ${field('Password', 'password', { type: 'password', required: true, attrs: 'minlength="8" autocomplete="new-password"', hint: 'At least 8 characters' })}
  <button class="btn primary">Save</button></form>`, (values) => db.setPassword(values.get('password')));

function askSignIn(db, title, notice) {
  const done = form(`<h1>${title}</h1><form>
    ${field('Email', 'email', { type: 'email', required: true, attrs: 'autocomplete="email"' })}
    ${field('Password', 'password', { type: 'password', required: true, attrs: 'autocomplete="current-password"' })}
    <button class="btn primary">Sign in</button></form><button class="link" id="forgot">Forgot password?</button>`, async (values) => {
    try {
      await db.signIn(values.get('email').trim(), values.get('password'));
    } catch (err) {
      throw err.status === HTTP.BAD_REQUEST ? new Error('Wrong email or password.') : err;
    }
  });
  say(notice);
  document.getElementById('forgot').addEventListener('click', async () => {
    const email = document.getElementById('f-email').value.trim();
    if (!email) return say('Type your email first.');
    try {
      await db.sendReset(email, location.origin + location.pathname);
      say(`If ${email} has an account, a link to choose a new password is on its way.`);
    } catch (err) {
      say(err.message);
    }
  });
  return done;
}

async function useEmailLink(db, link) {
  if (link?.has('error_description')) return `That link did not work: ${link.get('error_description')}`;
  if (!link?.has('access_token')) return '';
  try {
    await db.useLinkTokens(link);
  } catch (err) {
    return `That link did not work: ${err.message}`;
  }
  if (LINK_TYPES.includes(link.get('type'))) await choosePassword(db);
  return '';
}

/** Resolves once somebody is signed in. `link` is what readHash gave, and `title` is the heading as HTML. */
export async function signIn(db, link, title) {
  const notice = await useEmailLink(db, link);
  if (!db.user) await askSignIn(db, title, notice);
}
