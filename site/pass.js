// Der Baum-Pass: erjagte Gattungen, Missionen, Beweisfotos und Abzeichen. Die eine Stelle, an der Erjagen passiert.
// Kein DOM: Speicher und Fotos kommen von aussen (Browser: localStorage und IndexedDB, Tests: im Speicher).
import { inArea } from './kataster.js';

const PASS_KEY = 'baumjaeger.pass.v1';
const JAGD_KEY = 'baumjaeger.jagd.v1';
const FRUIT = ['Malus', 'Pyrus', 'Prunus', 'Cydonia'];
/** Erkennung: Steht ein Baum der Gattung so nah (in Metern), wird genau dieser Baum eingetragen. */
export const NEAR_M = 50;

/** Speicher im Arbeitsspeicher (Tests). Im Browser: localStorage-Adapter in core.js. */
export function memoryStorage(init = {}) {
  const m = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    load: (k, fallback) => (m.has(k) ? JSON.parse(m.get(k)) : fallback),
    save: (k, v) => { m.set(k, JSON.stringify(v)); return true; },
  };
}
/** Beweisfotos im Arbeitsspeicher (Tests). Im Browser: photoStore aus photos.js. */
export function memoryPhotos() {
  const m = new Map();
  return {
    get: async (g) => m.get(g) ?? null,
    put: async (g, blob) => { m.set(g, blob); },
    del: async (g) => { m.delete(g); },
    keys: async () => [...m.keys()],
    clear: async () => { m.clear(); },
  };
}

/**
 * kataster: aus kataster.js · missions: Liste aus missions.json
 * storage: { load(key, fallback), save(key, value) } · photos: { get, put, del, keys, clear } (async)
 */
export function createPass({ kataster, missions = [], storage, photos, now = Date.now }) {
  let pass = storage.load(PASS_KEY, {});
  let jagd = storage.load(JAGD_KEY, { aktiv: null, m: {} });
  const listeners = new Set();
  const savePass = () => storage.save(PASS_KEY, pass);
  const saveJagd = () => storage.save(JAGD_KEY, jagd);
  const emit = (change) => { for (const fn of listeners) fn(change); };

  const count = () => Object.keys(pass).length;
  const mission = (id) => missions.find((m) => m.id === id) || null;
  const targets = (m) => [...m.ziele, m.geheim];
  const stateOf = (m) => jagd.m[m.id];
  const isFound = (m, g) => !!stateOf(m)?.found[g];
  const unlocked = (m) => !m.ab || count() >= m.ab;
  const active = () => { const m = mission(jagd.aktiv); return m && unlocked(m) ? m : null; };
  const foundCount = (m) => targets(m).filter((g) => isFound(m, g)).length;
  /** Die aktive Mission, wenn dieser Baum dort ein noch offenes Ziel ist. */
  const missionFor = (tree) => {
    const m = active(), g = tree.properties.g;
    return m && inArea(m, tree) && targets(m).includes(g) && !isFound(m, g) ? m : null;
  };

  const api = {
    /**
     * Erjagen. Mit tree: genau dieser Baum. Mit gattung (z. B. aus einer Erkennung): Steht ein Baum der Gattung
     * höchstens NEAR_M um pos, wird dieser eingetragen, sonst die Gattung ohne Baum, wenn sie im Kataster vorkommt.
     * photo: Beweisfoto, das dazu gespeichert wird.
     * Gibt { gattung, tree, neu, mission, done } zurück: neu = Gattung neu im Pass, mission = Ziel dieser Mission
     * gefunden, done = Mission damit geschafft. Meldet jede Wirkung einmal an onChange.
     */
    async erjagen({ tree = null, gattung = null, pos = null, photo = null } = {}) {
      if (!tree && gattung && pos) tree = kataster.nearest(pos, { gattung, within: NEAR_M })?.tree || null;
      const g = tree ? tree.properties.g : gattung;
      const res = { gattung: g || null, tree, neu: false, mission: null, done: false };
      if (!g || (!tree && !kataster.has(g))) return res;
      if (!pass[g]) {
        pass[g] = { id: tree?.id ?? null, n: tree?.properties.n ?? null, d: now() };
        res.neu = true;
        savePass();
      }
      const m = tree && missionFor(tree);
      if (m) {
        const st = (jagd.m[m.id] ||= { found: {}, neu: [] });
        st.found[g] = { id: tree.id, d: now() };
        if (res.neu) st.neu.push(g);
        res.mission = m;
        if (foundCount(m) === targets(m).length) { st.done = now(); res.done = true; }
        saveJagd();
      }
      if (photo) await photos.put(g, photo).catch(() => {});
      if (res.neu || res.mission || photo) emit({ type: 'erjagt', ...res });
      return res;
    },

    /** Was würde Erjagen bei diesem Baum bewirken? 'mission', 'pass' oder null (nichts mehr). */
    status(tree) {
      const g = tree.properties.g;
      if (!g) return null;
      if (missionFor(tree)) return 'mission';
      return pass[g] ? null : 'pass';
    },

    /** Pass-Eintrag einer Gattung: { id, n, d } (id/n null, wenn ohne bestimmten Baum erjagt) oder null. */
    entry: (g) => pass[g] || null,
    has: (g) => !!pass[g],
    count,
    /** [[Gattung, Eintrag], …], neueste zuerst. */
    entries: () => Object.entries(pass).sort((a, b) => b[1].d - a[1].d),

    // ---------- Missionen ----------
    missions,
    mission,
    targets,
    active,
    unlocked,
    isDone: (m) => !!stateOf(m)?.done,
    isFound,
    foundCount,
    /** Neu erjagte Gattungen während dieser Mission. */
    newIn: (m) => stateOf(m)?.neu || [],
    /** Mission starten; eine geschaffte Mission beginnt von vorn. */
    start(id) {
      jagd.aktiv = id;
      const st = (jagd.m[id] ||= { found: {}, neu: [] });
      if (st.done) { st.found = {}; st.neu = []; delete st.done; }
      saveJagd();
      emit({ type: 'mission' });
    },
    /** Keine Mission mehr aktiv. */
    stop() { jagd.aktiv = null; saveJagd(); emit({ type: 'mission' }); },

    // ---------- Beweisfotos ----------
    photo: (g) => photos.get(g),
    photoKeys: () => photos.keys(),
    async savePhoto(g, blob) { await photos.put(g, blob); emit({ type: 'foto', gattung: g }); },
    async deletePhoto(g) { await photos.del(g); emit({ type: 'foto', gattung: g }); },

    // ---------- Abzeichen (nie gespeichert, immer aus dem Pass abgelesen) ----------
    badges() {
      const n = count();
      const out = missions.map((m) => ({ key: m.id, label: m.abzeichen, short: '★', kind: 'gold', got: api.isDone(m) }));
      for (const k of [10, 25, 50]) out.push({ key: `g${k}`, label: `${k} Gattungen`, short: String(k), kind: 'mint', got: n >= k });
      out.push({ key: 'obst', label: 'Obst-Finder', short: 'Obst', kind: 'orange', got: FRUIT.every((g) => pass[g]) });
      out.push({ key: 'mammut', label: 'Mammut-Jäger', short: 'M', kind: 'gold', got: !!pass.Sequoiadendron });
      return out;
    },

    /** Pass, Missionen und Beweisfotos löschen. */
    async reset() {
      pass = {}; jagd = { aktiv: null, m: {} };
      savePass(); saveJagd();
      await photos.clear().catch(() => {});
      emit({ type: 'reset' });
    },

    /** fn({ type: 'erjagt' | 'mission' | 'foto' | 'reset', … }) bei jeder Änderung. Gibt eine Abmeldefunktion zurück. */
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  return api;
}
