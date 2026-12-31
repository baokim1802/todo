// Runs the whole app on this computer with a local database: nothing is sent to your Supabase project.
// Everything is gone when you stop it.
//   npm run dev
import { PORT, build, serve } from '../scripts/build.js';
import { PEOPLE, PUBLISHABLE_KEY, startSupabase } from './local-supabase.js';

const supa = await startSupabase();
build({ url: supa.url, publishableKey: PUBLISHABLE_KEY });
await serve();
console.log(`🍎 http://localhost:${PORT}   sign in with ${PEOPLE[0].email} / ${PEOPLE[0].password}`);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { supa.stop(); process.exit(); });
