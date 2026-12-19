// Beweisfotos und Album: nur lokal im Browser (IndexedDB). Kein Upload.

const DB = 'baumjaeger', STORE = 'photos', ALBUM = 'album';
let dbPromise;

function open() {
  dbPromise ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      if (!db.objectStoreNames.contains(ALBUM)) db.createObjectStore(ALBUM, { keyPath: 'id', autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  return dbPromise;
}

async function run(mode, fn, store = STORE) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const photoStore = {
  get: (k) => run('readonly', (s) => s.get(k)),
  put: (k, blob) => run('readwrite', (s) => s.put(blob, k)),
  del: (k) => run('readwrite', (s) => s.delete(k)),
  keys: () => run('readonly', (s) => s.getAllKeys()),
  clear: () => run('readwrite', (s) => s.clear()),
};

/** Album: erkannte Bäume, deren Gattung nicht im Berner Kataster vorkommt. */
export const albumStore = {
  add: (entry) => run('readwrite', (s) => s.add(entry), ALBUM),
  all: () => run('readonly', (s) => s.getAll(), ALBUM),
  del: (id) => run('readwrite', (s) => s.delete(id), ALBUM),
  clear: () => run('readwrite', (s) => s.clear(), ALBUM),
};

/**
 * Verkleinert ein Bild auf max. `max` px (längere Seite) und zeichnet es über ein Canvas neu.
 * Dadurch gehen alle Metadaten (EXIF, GPS) verloren.
 */
export async function shrinkImage(file, max = 1200, quality = 0.82) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { bmp = await createImageBitmap(file); }
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild konnte nicht umgewandelt werden'))), 'image/jpeg', quality);
  });
}
