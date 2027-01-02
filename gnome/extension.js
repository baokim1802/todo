// Shows what the To-do app says about now in the top bar of GNOME: the birthdays and anniversaries of today before the clock,
// and the current time block with the Pomodoro timer after it. The app writes them into the title of its window, with a GAP between them:
// "🍅 18:42 Study", or "📌 Study" without a timer, and then "🎂 Anna" and "❤️ Mom and Dad".
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';

const APP = 'my-todo.desktop';
const GAP = '\u2003'; // the same one as in app/today.js
const SIGN = /^\p{Extended_Pictographic}/u; // without a sign in front, the title starts with the name of the app
const CAPYBARA_SIGN = /^(🍅|📌) /u; // the capybara stands there in its place. A break and a paused timer keep their own sign
const CAPYBARA = { FILE: 'capybara-asleep.svg', SIZE: 32, UP: -2 }; // the picture has more room above the capybara than below it
const DAY_FILES = { '🎂': 'birthday.svg', '❤️': 'anniversary.svg' };
const DAY_ICON_SIZE = 16;
const MIDDLE_ALIGNED = 0.5;
const CENTER = 'center';
const BEFORE_CLOCK = 0;
const AFTER_CLOCK = 2; // the days and the clock come first

export default class TodoExtension extends Extension {
  enable() {
    this.days = this.addItem('days', BEFORE_CLOCK);
    this.now = this.addItem('now', AFTER_CLOCK);
    this.capybara = this.icon(CAPYBARA.FILE, CAPYBARA.SIZE);
    this.capybara.translation_y = CAPYBARA.UP;
    this.label = this.text('todo-text');
    this.now.box.add_child(this.capybara);
    this.now.box.add_child(this.label);

    this.windows = [];
    this.system = Shell.AppSystem.get_default();
    this.system.connectObject('installed-changed', () => this.findApp(), this);
    this.findApp();
  }

  /** Adds a hidden place to the top bar: { button, box }. A press on it opens the app. */
  addItem(name, place) {
    const button = new PanelMenu.Button(MIDDLE_ALIGNED, this.metadata.name, true); // true: it has no menu
    const box = new St.BoxLayout({ style_class: `todo-${name}` });
    button.add_child(box);
    button.connect('button-press-event', () => { this.app.activate(); return Clutter.EVENT_STOP; });
    button.hide();
    Main.panel.addToStatusArea(`${this.uuid}-${name}`, button, place, CENTER);
    return { button, box };
  }
  icon(file, size) {
    return new St.Icon({ gicon: Gio.icon_new_for_string(`${this.path}/${file}`), icon_size: size });
  }
  text(styleClass, text = '') {
    const label = new St.Label({ text, y_align: Clutter.ActorAlign.CENTER, style_class: styleClass });
    label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    return label;
  }

  /** The app can be added to the app menu after this started. */
  findApp() {
    const app = this.system.lookup_app(APP);
    if (app === this.app) return;
    this.app?.disconnectObject(this);
    this.app = app;
    this.app?.connectObject('windows-changed', () => this.followWindows(), this);
    this.followWindows();
  }

  followWindows() {
    this.windows.forEach((window) => window.disconnectObject(this));
    this.windows = this.app?.get_windows() ?? [];
    this.windows.forEach((window) => window.connectObject('notify::title', () => this.show(), this));
    this.show();
  }

  show() {
    const title = this.windows.map((window) => window.title ?? '').find((text) => SIGN.test(text) || text.includes(GAP)) ?? '';
    const [now, ...days] = title.split(GAP);
    this.showNow(now);
    this.showDays(days);
  }
  showNow(now) {
    this.now.button.visible = SIGN.test(now);
    this.capybara.visible = CAPYBARA_SIGN.test(now);
    this.label.text = now.replace(CAPYBARA_SIGN, '');
  }
  /** The title changes every second, and the days almost never. */
  showDays(days) {
    const shown = days.join(GAP);
    if (shown === this.shownDays) return;
    this.shownDays = shown;
    this.days.box.destroy_all_children();
    for (const day of days) {
      const [sign] = day.split(' ', 1);
      const item = new St.BoxLayout({ style_class: 'todo-day' });
      item.add_child(this.icon(DAY_FILES[sign], DAY_ICON_SIZE));
      item.add_child(this.text('todo-day-text', day.slice(sign.length + 1)));
      this.days.box.add_child(item);
    }
    this.days.button.visible = days.length > 0;
  }

  disable() {
    this.system.disconnectObject(this);
    this.app?.disconnectObject(this);
    this.windows.forEach((window) => window.disconnectObject(this));
    this.days.button.destroy();
    this.now.button.destroy();
    this.days = this.now = this.capybara = this.label = this.app = this.system = this.windows = this.shownDays = null;
  }
}
