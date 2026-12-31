// What an app keeps in the browser: single values, and boxes with many rows.

/** One value under a name. Nothing is kept for an empty one. */
export const kept = (name) => ({
  load: () => JSON.parse(localStorage.getItem(name) ?? 'null'),
  save: (value) => (value ? localStorage.setItem(name, JSON.stringify(value)) : localStorage.removeItem(name)),
});

const READ = 'readonly';
const WRITE = 'readwrite';

/** Opens the boxes of one app. `boxes` has their names. */
export function openBoxes(name, version, boxes) {
  let opened;
  const open = () => (opened ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(name, version);
    request.onupgradeneeded = () => boxes.forEach((box) => request.result.createObjectStore(box));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { opened = null; reject(request.error); };
  }));

  /** Runs `work` on one box and waits until it is really saved. */
  async function use(box, mode, work) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const change = db.transaction(box, mode);
      const request = work(change.objectStore(box));
      change.oncomplete = () => resolve(request?.result);
      change.onerror = change.onabort = () => reject(change.error);
    });
  }

  return {
    get: (box, id) => use(box, READ, (s) => s.get(id)),
    all: (box) => use(box, READ, (s) => s.getAll()),
    ids: (box) => use(box, READ, (s) => s.getAllKeys()),
    put: (box, id, value) => use(box, WRITE, (s) => s.put(value, id)),
    remove: (box, id) => use(box, WRITE, (s) => s.delete(id)),
    /** Saves some rows and deletes others in one step. */
    change: (box, rows, gone) => use(box, WRITE, (s) => { rows.forEach((row) => s.put(row, row.id)); gone.forEach((id) => s.delete(id)); }),
    clear: () => Promise.all(boxes.map((box) => use(box, WRITE, (s) => s.clear()))),
  };
}
