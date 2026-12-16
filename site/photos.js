// Beweisfotos: nur lokal im Browser (IndexedDB). Kein Upload.

const DB = 'baumjaeger', STORE = 'photos';
let dbPromise;

function open() {
  dbPromise ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  return dbPromise;
}

async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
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

/**
 * Verkleinert ein Bild auf max. `max` px (längere Seite) und zeichnet es über ein Canvas neu.
 * Dadurch gehen alle Metadaten (EXIF, GPS) verloren.
 */
export async function shrinkImage(file, max = 1200) {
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
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild konnte nicht umgewandelt werden'))), 'image/jpeg', 0.82);
  });
}
