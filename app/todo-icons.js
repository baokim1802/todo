// The icons of the categories, and the icon and color that a category gets by its name.

/** The names of the icons, as the database keeps them. They are also what a screen reader says. */
export const ICON = {
  CALENDAR: 'calendar', CAKE: 'cake', HEART: 'heart', HEALTH: 'health', HOUSE: 'house', PEOPLE: 'people', BRIEFCASE: 'briefcase', BOOK: 'book', DUMBBELL: 'dumbbell', STAR: 'star',
  SUN: 'sun', PLANE: 'plane', COIN: 'coin', BAG: 'bag', CUP: 'cup', GIFT: 'gift', PAW: 'paw', MUSIC: 'music', LEAF: 'leaf', CAR: 'car',
};

/** The lines of each icon, in a square of 16. */
export const ICON_PATH = {
  [ICON.CALENDAR]: 'M2.500 4h11v9.500h-11zM2.500 7h11M5.500 2v3.500M10.500 2v3.500',
  [ICON.CAKE]: 'M3 13.500v-5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v5zM1.500 13.500h13M3 10.500h10M5.500 7.500v-3M10.500 7.500v-3M5.500 2.500v-.300M10.500 2.500v-.300',
  [ICON.HEART]: 'M8 13.500C3.500 10.500 2 8.300 2 6a3.200 3.200 0 0 1 6-1.500A3.200 3.200 0 0 1 14 6c0 2.300-1.500 4.500-6 7.500z',
  [ICON.HEALTH]: 'M6 2.500h4V6h3.500v4H10v3.500H6V10H2.500V6H6z',
  [ICON.HOUSE]: 'M2.500 7.500 8 2.500l5.500 5v6h-11zM6.500 13.500v-4h3v4',
  [ICON.PEOPLE]: 'M9 4.500a1.800 1.800 0 1 0 3.600 0a1.800 1.800 0 1 0-3.600 0M9.500 13h5c0-3-1.300-4.700-3.700-4.700M3.500 5.500a2 2 0 1 0 4 0a2 2 0 1 0-4 0M1.500 13c0-3 1.500-4.500 4-4.500s4 1.500 4 4.500z',
  [ICON.BRIEFCASE]: 'M2 5.500h12v8H2zM5.500 5.500V3h5v2.500M2 9h12',
  [ICON.BOOK]: 'M8 4C6.500 2.800 4.500 2.500 2 2.800v9.700c2.500-.3 4.500 0 6 1.200 1.500-1.200 3.500-1.500 6-1.200V2.800C11.500 2.500 9.500 2.800 8 4zM8 4v9.700',
  [ICON.DUMBBELL]: 'M3.500 4h2v8h-2zM10.500 4h2v8h-2zM5.500 8h5M1.500 6.500v3M14.500 6.500v3',
  [ICON.STAR]: 'm8 2 1.800 3.800 4.200.5-3.100 2.900.8 4.100L8 11.300l-3.700 2 .8-4.100L2 6.300l4.200-.5z',
  [ICON.SUN]: 'M5 8a3 3 0 1 0 6 0a3 3 0 1 0-6 0M8 1.500V3M8 13v1.500M1.500 8H3M13 8h1.500M3.400 3.400l1 1M11.600 11.600l1 1M3.400 12.600l1-1M11.600 4.400l1-1',
  [ICON.PLANE]: 'M14 2 1.500 7l4.500 2.500L8.500 14zM14 2 6 9.500',
  [ICON.COIN]: 'M2 8a6 6 0 1 0 12 0a6 6 0 1 0-12 0M10 5.700C9.500 5 8.800 4.800 8 4.800c-1.200 0-2 .6-2 1.500 0 2.200 4 1.200 4 3.400 0 .9-.8 1.500-2 1.500-.8 0-1.500-.3-2-1M8 3.700v8.600',
  [ICON.BAG]: 'M3 5.500h10l.7 8H2.300zM5.500 7.500V5a2.500 2.500 0 0 1 5 0v2.500',
  [ICON.CUP]: 'M3 5.500h8v5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM11 6.500h1.500a1.500 1.500 0 0 1 0 4H11M5.500 3.500V2M8.500 3.500V2',
  [ICON.GIFT]: 'M2.500 8h11v5.500h-11zM2 5h12v3H2zM8 5v8.500M8 5C5 5 4 4 4.500 2.800S7.500 2.500 8 5c.5-2.500 3-3.400 3.500-2.200S11 5 8 5',
  [ICON.PAW]: 'M8 8c-2 0-3.800 2-3.800 3.800 0 1.200 1 1.700 2 1.500 1.200-.3 2.400-.3 3.600 0 1 .2 2-.3 2-1.500C11.800 10 10 8 8 8zM1.800 7.200a1.100 1.400 0 1 0 2.200 0a1.100 1.400 0 1 0-2.200 0M4.800 4.200a1.100 1.400 0 1 0 2.200 0a1.100 1.400 0 1 0-2.200 0M9 4.200a1.100 1.400 0 1 0 2.200 0a1.100 1.400 0 1 0-2.200 0M12 7.200a1.100 1.400 0 1 0 2.200 0a1.100 1.400 0 1 0-2.200 0',
  [ICON.MUSIC]: 'M2.500 12a1.800 1.800 0 1 0 3.600 0a1.800 1.800 0 1 0-3.600 0M9.400 10.500a1.800 1.800 0 1 0 3.600 0a1.800 1.800 0 1 0-3.600 0M6.100 12V4M6.100 4 13 2.500M13 2.500v8',
  [ICON.LEAF]: 'M4 12C2.500 6.500 6 3 13.500 2.500 13.500 10 9.500 13.500 4 12zM2.500 13.500 9 7',
  [ICON.CAR]: 'M2 11.500v-3l1.500-.8L5 4.500h6l1.500 3.200 1.500.8v3zM4 11.500V13M12 11.500V13M3.500 7.700h9',
};

/** What popular names get. All names here are in small letters. */
const LOOKS = [
  { names: ['birthday', 'birthdays'], icon: ICON.CAKE, color: '#f9b8cf' },
  { names: ['anniversary', 'anniversaries', 'wedding', 'love'], icon: ICON.HEART, color: '#f0a3a0' },
  { names: ['health', 'doctor', 'dentist', 'medical'], icon: ICON.HEALTH, color: '#8fd0b5' },
  { names: ['family', 'friends'], icon: ICON.PEOPLE, color: '#f6c48a' },
  { names: ['home', 'house', 'chores'], icon: ICON.HOUSE, color: '#d9b48f' },
  { names: ['work', 'job', 'office'], icon: ICON.BRIEFCASE, color: '#8fb4dd' },
  { names: ['study', 'school', 'class', 'reading'], icon: ICON.BOOK, color: '#b3a1e0' },
  { names: ['workout', 'exercise', 'fitness', 'gym', 'sport'], icon: ICON.DUMBBELL, color: '#a5cf8d' },
  { names: ['personal', 'me'], icon: ICON.STAR, color: '#d3aee2' },
  { names: ['routine', 'morning'], icon: ICON.SUN, color: '#f5d67b' },
  { names: ['travel', 'trip', 'vacation'], icon: ICON.PLANE, color: '#8ccfe3' },
  { names: ['money', 'bills', 'finance', 'budget'], icon: ICON.COIN, color: '#c3d08a' },
  { names: ['shopping', 'groceries', 'errands'], icon: ICON.BAG, color: '#f2b27a' },
  { names: ['food', 'cooking', 'coffee'], icon: ICON.CUP, color: '#cfa98c' },
  { names: ['holiday', 'holidays', 'party', 'christmas'], icon: ICON.GIFT, color: '#e79a8d' },
  { names: ['pet', 'pets', 'dog', 'cat'], icon: ICON.PAW, color: '#c9b39b' },
  { names: ['music'], icon: ICON.MUSIC, color: '#a3b5ec' },
  { names: ['garden', 'plants'], icon: ICON.LEAF, color: '#9ccc8a' },
  { names: ['car'], icon: ICON.CAR, color: '#a9b7c2' },
];
const lookOf = (name) => LOOKS.find(({ names }) => names.includes(name.trim().toLowerCase()));

/** The color that a new category gets by its name, or null when the name is not a popular one. */
export const ownColor = (name) => lookOf(name)?.color ?? null;
/** The icon of a category: the one you chose, or else the one of its name. Other names, and no category, have the calendar. */
export const iconOf = (category) => [category?.icon, lookOf(category?.name ?? '')?.icon].find((icon) => ICON_PATH[icon]) ?? ICON.CALENDAR;
