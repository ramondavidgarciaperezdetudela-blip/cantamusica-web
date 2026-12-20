// Almacenamiento local: playlists en localStorage, audio descargado en IndexedDB
const KEY = 'cm_playlists_v1';
export const store = {
  load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } },
  save(pl) { localStorage.setItem(KEY, JSON.stringify(pl)); },
};

function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('cantamusica', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('audio');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction('audio', mode);
    const req = fn(t.objectStore('audio'));
    t.oncomplete = () => res(req?.result);
    t.onerror = () => rej(t.error);
  });
}
export const audioDB = {
  put: (id, blob) => tx('readwrite', s => s.put(blob, id)),
  get: id => tx('readonly', s => s.get(id)),
  del: id => tx('readwrite', s => s.delete(id)),
  keys: () => tx('readonly', s => s.getAllKeys()),
};
