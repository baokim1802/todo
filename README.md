# 🍎 To-do

A to-do list for the web and iPhone, in your own [Supabase](https://supabase.com) project. The diary, a project of its own, shows the same list:
what you add or tick in one of them is in the other one too.

- **Today:** your day in time blocks, a Pomodoro timer, and the to-dos that have no time (below)
- **Week:** the to-dos and time blocks of a week. On a computer the seven days, Monday first, with a note below each day. On a phone one day, with the week on top and a field at the bottom to add something fast
- **Calendar:** the to-dos and time blocks of a month. Press a day to see its list beside the month
- **Someday:** for things without a day
- **Stats:** how much of what you planned is done, for a week, a month, a year or all years, with your days in a row, your best weekday, your categories and what repeats
- **One to-do:** press the box to tick it, and it becomes the snack of your theme. Press the words to change them, or to add a day, a time, a category, a note, or how often it repeats
- **Moving:** drag a to-do up, down, or to another day. On a phone hold it for a moment first
- **Repeating:** every day, Monday to Friday, every week on the weekdays you choose (like Tuesday, Wednesday and Friday), every month or year. Other weekdays count from the day you opened. On the 31st, a shorter month uses its last day. Deleting asks if you mean only this day or also all later ones. A new day moves only this one
- **Left from before:** what you did not finish shows again, with a button that moves all of it to today. To-dos that repeat are not in it
- **Categories:** make your own, each with any color you like, and show only one of them with the list at the top. In **Settings → Categories** press one to change its name or color, or to delete it. The form shows your colors, and a **+** for any other color. Press the chosen color again to change it, or **Remove colors** to take some out of the row; categories that have such a color keep it until you change them. Each device remembers the colors you picked there before, until you sign out
- **Without internet** everything works too. The changes wait on the device and are sent later. When two devices change different things of one to-do, both are kept; when they change the same thing, the last one that is sent wins
- **iPhone shortcut:** add to-dos by typing or speaking, without opening the app (below)
- **Themes and fonts:** the same ones as in the diary. Each device keeps its own choice

It has no reminders: an iPhone gets notifications only from a server, and this app has none. The bell of the timer rings only while the page is open.

## Time blocks and the timer

- **A time block** is a part of the day for one thing, like "Study, 3:30 to 5:00 PM". It has a box to tick, and it can repeat like a to-do. Without an end it is a moment, like "Wake up". Its color is the color of its category. A block ends by midnight
- **To-dos** go into a block (drag them, or press the words and choose the block) or stay in **Any time**. When a block is over, the app asks where its open to-dos go
- **Pomodoros:** in a block with the timer it runs 25 minutes of work and 5 of break, with a long break of 15 after four. Only as many as fit before the end of the block, one small drink (a daisy in Roses) for each. After the last one the block is ticked
- **Start by itself:** the block and every next Pomodoro start alone, while Today is open. Without it, each one waits for Start. Each device keeps its own choice: it is on for a computer and off for a phone, so only one of them counts
- **Bell and Notification:** the bell needs one press on the page first, because browsers do not allow sound before that. A notification shows when you are in another window
- **15 min late** makes the block of now longer and moves what comes after it, only today. A free time takes up the delay. A block with a **fixed time** never moves, and the one before it gets shorter
- **Another time on one day:** open a block that repeats and choose "Change the time only on this day"
- When the page is closed or the computer sleeps at the end of a Pomodoro, the timer stops and that one is not counted
- Blocks are in Today, Week, Calendar and Stats. **To-dos only** hides them in Week and Calendar, and each device keeps its own choice. The diary shows only the to-dos, also those that are in a block

**Your to-dos are not locked.** They are normal text in your database. Other people cannot reach them without your sign-in, but someone who gets into
your Supabase account can read them, and so can someone who uses your unlocked phone or computer.

## Set it up

You need Node 26 or newer (`nvm use`). There is nothing to install.

### 1. Database

1. Use the Supabase project of the diary, so both show the same list. Every name here starts with `todo`. After an update of the app that changes this file, run it again **before** you publish.
2. **SQL Editor → New query**: paste all of [`supabase/schema.sql`](supabase/schema.sql) and run it.
3. **Authentication → Sign In / Providers**: "Allow new users to sign up" must be **off**.
4. **Authentication → URL Configuration → Redirect URLs**: add `https://<you>.github.io/<repo>/`. The links in emails need it, such as **Forgot password?**. Signing in works without it.

### 2. Website

1. Push to GitHub, and set **Settings → Pages → Source** to **GitHub Actions**.
2. **Actions → Publish the website → Run workflow**. It is published only when you press this, not on every push.
3. Open the website. Fill in the Project URL and the publishable key of your database, and sign in with the same email as in the diary.

To use it without the website, run `npm start` and open http://localhost:4346. With a copy of the diary's `supabase.config.json` in this folder it does not ask for the address of the database.

### 3. iPhone

1. Open the site in Safari → **Share → Add to Home Screen**, and open it from there.
2. On the computer choose **Settings → Add a device**, send yourself the link, and paste it on the iPhone. Then sign in.

### 4. iPhone shortcut (optional)

Choose **Settings → iPhone shortcut → Make a key** in the app on the iPhone. It shows the steps, with a Copy button for each value. The key is shown once.
The database keeps only its hash. With the key somebody can add to-dos, but not read, change or delete any. **New key** or **Remove the key** stops the old one.

The shortcut sends one request, and any other program can do the same:

```
curl -X POST https://<project>.supabase.co/rest/v1/rpc/todo_add \
  -H "apikey: <publishable key>" -H "Content-Type: application/json" \
  -d '{"key": "<your key>", "text": "Buy milk\nCall the dentist", "day": "tomorrow"}'
```

| Field | What it is |
|---|---|
| `key` | Your key. Required |
| `text` | What to do. Each line becomes one to-do, at most 100. A `-`, `*` or `•` in front is left out. Required |
| `day` | `today`, `tomorrow`, `someday`, or a date like `2026-12-31`. Without it: today |
| `time` | Like `09:30` |
| `category` | The name of one of your categories |

The answer is like `{"added": 2, "day": "2026-12-31", "message": "2 to-dos added for tomorrow."}`. When something is wrong nothing is added, and `message` says why.
"Today" is worked out for the time zone of the device where you last opened **Settings → iPhone shortcut**.

## Commands

| Command | What it does |
|---|---|
| `npm start` | Build the site and open it at http://localhost:4346 |
| `npm run dev` | The whole app with a local test database in Docker. Nothing reaches your real to-dos |
| `npm test` | Tests of the days, the blocks, the Pomodoros, the statistics, the database (needs Docker) and the shared files |
| `npm run share` | Copy the files that this app and the diary share, in both directions |
| `npm run build` | Build the site into `dist/` |

## Files that the diary shares

Both apps are built alone on GitHub, so each one has its own copy of the shared files. Each file has one home. Change it only there, run `npm run share`, and
check in both projects. A test finds copies that are different. The diary has to be in the folder next to this one, `../diary`.

- **At home here:** `app/todo*` and `supabase/schema.sql` (in the diary it is `supabase/todo.sql`)
- **At home in the diary:** the look (`base.css`, `themes.css`, `fonts.css`, the pictures and fonts), `parts.js`, `dates.js`, `boxes.js`, `looks.js`, `first.js`, `supa.js`, `sign-in.js`, `sw.js`, `scripts/build.js`, `tests/local-supabase.js` and the publishing workflow

## Layout

```
app/
  todo-ui.js          shows the to-dos, and does what their buttons, pop-ups and dragging do
  todo-views.js       the screens as HTML; todo.css is their design
  todo-data.js        the to-dos on this device, the changes, and keeping in step with the database
  todo-list.js        which to-dos are on which day
  todo-stats.js       the numbers of the statistics
  todo-rules.js       names and limits
  app.js, app.css     only for this app: the sign-in, the top bar and Settings
  shortcut.js         only for this app: the key for an iPhone shortcut
  today.js, today.css only for this app: the Today screen
  timer.js, clock.js  only for this app: the Pomodoro timer, and its clock that also ticks in a hidden tab
  plan.js             only for this app: how many Pomodoros fit, and what moves when you are late
supabase/schema.sql   tables, privacy rules and the function for the shortcut; safe to run again
scripts/share.js      copies the shared files
scripts/make-icons.js draws the app icon (app/icon-*.png). It uses the drawings of the diary
tests/                tests
```
