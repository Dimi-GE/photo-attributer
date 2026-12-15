// Keeps file-system handles between visits (IndexedDB; localStorage can't hold them).
// Used to remember the last export folder.
window.PA = window.PA || {};
PA.handleStore = (() => {
  const open = () => new Promise((res, rej) => {
    const r = indexedDB.open("photo-attributor", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("handles");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const run = (mode, fn) => open().then(db => new Promise((res, rej) => {
    const tx = db.transaction("handles", mode);
    const req = fn(tx.objectStore("handles"));
    tx.oncomplete = () => res(req && req.result);
    tx.onerror = () => rej(tx.error);
  }));
  return {
    get: key => run("readonly", s => s.get(key)).catch(() => undefined),
    set: (key, h) => run("readwrite", s => s.put(h, key)).catch(() => {}),
  };
})();
