// The themes, colors and fonts, and their part of Settings. The diary and the to-do app share it.
// first.js reads the same names before the first paint. When both apps are in one browser they share the choice.

/** The themes. The pictures of a theme start with its name. */
export const LOOK = { ROSE: 'rose', CAPYBARA: 'capybara', RACCOON: 'raccoon', RED_PANDA: 'red-panda' };
/** The fonts for titles, buttons and what you write. fonts.css has a rule for each. */
const FONT = { GARAMOND: 'garamond', LORA: 'lora', PLAYFAIR: 'playfair', NUNITO: 'nunito', QUICKSAND: 'quicksand', PATRICK_HAND: 'patrick-hand', MALI: 'mali', DANCING_SCRIPT: 'dancing-script' };

const THEME_KEY = 'diary:theme';
const THEMES = [['', 'Like my device'], ['light', 'Day'], ['dark', 'Evening']];
const LOOK_KEY = 'diary:look';
const LOOKS = [[LOOK.ROSE, 'Roses', 'rose-mini.webp'], [LOOK.CAPYBARA, 'Capy', 'capybara-face.svg'], [LOOK.RACCOON, 'Roony', 'raccoon-face.svg'], [LOOK.RED_PANDA, 'Red', 'red-panda-face.svg']];
const FONT_KEY = 'diary:font';
const FONTS = [[FONT.GARAMOND, 'Garamond'], [FONT.LORA, 'Lora'], [FONT.PLAYFAIR, 'Playfair'], [FONT.NUNITO, 'Nunito'], [FONT.QUICKSAND, 'Quicksand'], [FONT.PATRICK_HAND, 'Patrick'], [FONT.MALI, 'Mali'], [FONT.DANCING_SCRIPT, 'Dancing']];
// The pictures in the corner: <theme>-scene-<name>.svg
const SCENES = {
  [LOOK.ROSE]: ['prince', 'watching', 'moon', 'reading', 'glass', 'vase', 'planet', 'letter'],
  [LOOK.CAPYBARA]: ['garden', 'apple', 'stack', 'boba', 'hotpot', 'bbq', 'diary', 'strawberry', 'reading', 'moon', 'letter'],
  [LOOK.RACCOON]: ['garden', 'pear', 'nap', 'sweets', 'boba', 'hotpot', 'bbq', 'diary', 'moon', 'letter'],
  [LOOK.RED_PANDA]: ['garden', 'peach', 'nap', 'bamboo', 'boba', 'hotpot', 'bbq', 'diary', 'moon', 'letter'],
};

const chosen = (key, options, usual) => { const saved = localStorage.getItem(key); return Object.values(options).includes(saved) ? saved : usual; };
const chosenLook = () => chosen(LOOK_KEY, LOOK, LOOK.ROSE);
const chosenFont = () => chosen(FONT_KEY, FONT, FONT.GARAMOND);

/** Puts one of the pictures of the theme in the corner. */
export function showScene() {
  const look = chosenLook();
  const names = SCENES[look];
  document.documentElement.style.setProperty('--scene', `url(${look}-scene-${names[Math.floor(Math.random() * names.length)]}.svg)`);
}

/** One line of Settings: a name, and buttons beside it. */
export const settingsPart = (name, inner) => `<section><h3>${name}</h3><div class="row">${inner}</div></section>`;

/** The part of Settings for the theme, the colors and the font. */
export const lookSettings = () => `<section><h3>Theme</h3><div class="row looks">${LOOKS.map(([id, name, picture]) => `<label class="chip"><input type="radio" name="look" value="${id}" ${id === chosenLook() ? 'checked' : ''}><img src="${picture}" alt="">${name}</label>`).join('')}</div></section>
  ${settingsPart('Colors', THEMES.map(([id, name]) => `<label class="chip"><input type="radio" name="theme" value="${id}" ${id === (localStorage.getItem(THEME_KEY) ?? '') ? 'checked' : ''}>${name}</label>`).join(''))}
  <section><h3>Font</h3><div class="row fonts">${FONTS.map(([id, name]) => `<label class="chip ${id}"><input type="radio" name="font" value="${id}" ${id === chosenFont() ? 'checked' : ''}>${name}</label>`).join('')}</div></section>`;

const KEYS = { look: LOOK_KEY, theme: THEME_KEY, font: FONT_KEY };
/** Saves and shows a choice from lookSettings. Returns false when the field was another one. */
export function chooseLook({ name, value }) {
  if (!Object.hasOwn(KEYS, name)) return false;
  localStorage.setItem(KEYS[name], value);
  window.applyLook();
  showScene();
  return true;
}
