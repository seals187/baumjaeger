// Gemeinsame Bausteine: DOM-Helfer, Texte, Inhaltsdaten und die beiden geladenen Modelle (Kataster, Baum-Pass).
import { createKataster, dist, PLACEHOLDER_YEAR } from './kataster.js';
import { createPass } from './pass.js';

export { dist, inArea, PLACEHOLDER_YEAR, RARE_LIMIT } from './kataster.js';
export const TYPES = { 1: 'Nadelbaum', 2: 'Laubbaum', 3: 'Obstbaum', 0: 'unbekannt' };
export const CONIFERS = new Set(['Abies', 'Calocedrus', 'Cedrus', 'Chamaecyparis', 'Cryptomeria', 'Juniperus', 'Larix', 'Metasequoia', 'Picea', 'Pinus', 'Pseudolarix', 'Pseudotsuga', 'Sciadopitys', 'Sequoia', 'Sequoiadendron', 'Taxodium', 'Taxus', 'Thuja', 'Thujopsis', 'Tsuga', 'Xanthocyparis']);

// ---------- DOM ----------
export const $ = (s, root = document) => root.querySelector(s);
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') Object.assign(el.style, v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}
/** Inhalt ersetzen; null/false werden ignoriert. */
export const fill = (el, ...kids) => { el.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false)); return el; };
export const link = (href, text, props = {}) => h('a', { href, ...props }, text);
export const ext = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);

const nf = new Intl.NumberFormat('de-CH');
export const fmt = (n) => nf.format(n);
export const fmtDate = (d) => new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium' }).format(new Date(d));
export const fmtDateTime = (d) => new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(d));
export const fold = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const isMobile = () => matchMedia('(max-width: 899.98px)').matches;
export const slug = (g) => g.toLowerCase();

let toastTimer;
export function toast(msg) {
  let t = $('.toast');
  if (!t) { t = h('div', { class: 'toast', role: 'status' }); document.body.append(t); }
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
}

// ---------- Richtung ----------
const DIRS = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
function octant([x1, y1], [x2, y2]) {
  const dx = (x2 - x1) * Math.cos((y1 * Math.PI) / 180), dy = y2 - y1;
  const deg = (Math.atan2(dx, dy) * 180) / Math.PI;
  return ((Math.round(deg / 45) % 8) + 8) % 8;
}
export const arrow = (from, to) => ARROWS[octant(from, to)];
export const direction = (from, to) => DIRS[octant(from, to)];
/** «ca. 120 m», auf 10 m gerundet, mindestens 10 m. */
export const metersText = (d) => `ca. ${fmt(Math.max(10, Math.round(d / 10) * 10))} m`;

// ---------- Inhaltsdaten (aus site/data) ----------
export const S = { names: {}, photos: {}, pollen: null, meta: null, steck: {}, merk: {}, leafPhotos: {}, stories: null };
export const deName = (g) => (g ? S.names[g] || g : 'Unbekannte Gattung');
export const genusLabel = (g) => (g ? (S.names[g] && S.names[g] !== g ? `${S.names[g]} (${g})` : g) : 'unbekannt');
export const yearText = (y) => (!y ? 'unbekannt' : y === PLACEHOLDER_YEAR ? 'vor 1900 (geschätzt)' : String(y));
export const quartierName = (q) => (q != null && S.meta?.quartiere?.[q]) || 'Bern';
export const quartier = (f) => quartierName(f?.properties.q);
export const plainArt = (a) => (a && !/sorte nicht bekannt/i.test(a) ? a : null);

// ---------- Kataster und Baum-Pass ----------
/** Der Baumkataster (kataster.js). Leer, bis setup() gelaufen ist. */
export let kataster = createKataster();
/** Der Baum-Pass (pass.js). Erst nach setup() da. */
export let baumPass = null;

function load(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; } }
function save(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch { toast('Speichern nicht möglich (privater Modus?)'); return false; }
}
/** localStorage als Speicher für den Baum-Pass. */
export const browserStorage = { load, save };

/** Kataster und Baum-Pass aus den geladenen Daten bauen. photos: Beweisfoto-Speicher (photos.js). */
export function setup({ trees, missions, photos }) {
  kataster = createKataster(trees.features);
  baumPass = createPass({ kataster, missions, storage: browserStorage, photos });
}
export const genusFromSlug = (s) => kataster.genera.find(([g]) => slug(g) === s)?.[0];

/** Berechnete Auffälligkeiten im Kataster für eine Gattung. */
export function kuriositaeten(g) {
  const list = kataster.of(g), out = [];
  const st = S.steck[g] || {};
  if (st.kurios) out.push(st.kurios);
  const conifer = CONIFERS.has(g);
  const wrong = list.filter((f) => (conifer ? f.properties.t !== 1 : f.properties.t === 1)).length;
  if (wrong && g !== 'Ginkgo') out.push(`${fmt(wrong)} ${wrong === 1 ? 'Baum ist' : 'Bäume sind'} als ${conifer ? 'Laub- oder Obstbaum' : 'Nadelbaum'} eingetragen, obwohl ${deName(g)} ${conifer ? 'ein Nadelbaum' : 'kein Nadelbaum'} ist.`);
  const ph = list.filter((f) => f.properties.y === PLACEHOLDER_YEAR).length;
  if (ph) out.push(`${fmt(ph)} ${ph === 1 ? 'Baum hat' : 'Bäume haben'} das Pflanzjahr 1890. Das ist vermutlich ein Platzhalter für «alt, Pflanzjahr unbekannt».`);
  if (st.minJahr) {
    const early = list.filter((f) => f.properties.y && f.properties.y < st.minJahr && f.properties.y !== PLACEHOLDER_YEAR);
    if (early.length) out.push(`${fmt(early.length)} ${early.length === 1 ? 'Baum hat' : 'Bäume haben'} ein Pflanzjahr vor ${st.minJahr} (z. B. ${early[0].properties.y}) – damals war die Art in Europa noch gar nicht bekannt. Hier stimmt im Kataster wohl etwas nicht.`);
  }
  return out;
}

/** Tipp für ein Missionsziel: in welchem Teil des Gebiets die Bäume stehen. */
export function hint(m, g) {
  const c = kataster.centroid(g, m);
  if (!c) return '';
  return `Tipp: ${dist(c, m.mitte) < m.radius * 0.3 ? 'mitten im Gebiet' : `im ${direction(m.mitte, c)}`}`;
}

/** «✓ Linde erjagt am 19.12.2026» */
export const caughtText = (g) => `✓ ${deName(g)} erjagt am ${new Date(baumPass.entry(g).d).toLocaleDateString('de-CH')}`;

// ---------- Abzeichen ----------
export function badgeRow(list = baumPass.badges(), { labels = true } = {}) {
  return h('ul', { class: 'badges' }, list.map((b) => h('li', { class: b.got ? '' : 'locked' },
    h('span', { class: `medal ${b.got ? b.kind : ''}`, 'aria-hidden': 'true' }, b.got ? b.short : '?'),
    labels ? h('span', { class: 'blabel' }, b.label, b.got ? null : h('span', { class: 'sr' }, ', noch nicht erreicht')) : h('span', { class: 'sr' }, b.got ? b.label : `${b.label}, noch nicht erreicht`))));
}

// ---------- Bilder ----------
export function photoFigure(g, { cls = '', caption = true } = {}) {
  const p = S.photos[g];
  if (!p) return h('figure', { class: `photo ${cls}` }, h('div', { class: 'placeholder' }, treeIcon(), h('span', {}, 'Noch kein Foto')));
  return h('figure', { class: `photo ${cls}` },
    h('img', { src: p.v ? `${p.file}?v=${p.v}` : p.file, alt: `So sieht ${deName(g)} aus`, loading: 'lazy', decoding: 'async', width: p.w, height: p.h }),
    caption ? h('figcaption', {}, 'Foto: ', ext(p.source, p.author), ', ', p.licenseUrl ? ext(p.licenseUrl, p.license) : p.license, ', Wikimedia Commons') : null);
}
export function treeIcon() {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 32 32'); s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#tree'); s.append(u);
  return s;
}

const SWISSIMAGE = 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg';
export const SWISSIMAGE_URL = SWISSIMAGE;
/** Luftbild-Ausschnitt aus SWISSIMAGE-Kacheln, Baum in der Mitte (füllt den Container). */
export function aerial([lon, lat], { z = 19, label = 'Luftbild um den Baum' } = {}) {
  const n = 2 ** z, x = ((lon + 180) / 360) * n;
  const r = (lat * Math.PI) / 180, y = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  const box = h('div', { class: 'aerial', role: 'img', 'aria-label': label });
  const place = () => {
    const W = box.clientWidth || 320, H = box.clientHeight || 200;
    const nx = Math.ceil(W / 512) + 1, ny = Math.ceil(H / 512) + 1;
    const tx = Math.floor(x), ty = Math.floor(y), imgs = [];
    for (let dx = -nx; dx <= nx; dx++) for (let dy = -ny; dy <= ny; dy++) {
      const left = Math.round(W / 2 + (tx + dx - x) * 256), top = Math.round(H / 2 + (ty + dy - y) * 256);
      if (left > W || top > H || left < -256 || top < -256) continue;
      imgs.push(h('img', { src: SWISSIMAGE.replace('{z}', z).replace('{x}', tx + dx).replace('{y}', ty + dy), alt: '', decoding: 'async', style: { left: `${left}px`, top: `${top}px` } }));
    }
    fill(box, imgs, h('span', { class: 'ring' }));
  };
  requestAnimationFrame(place);
  return box;
}

// ---------- Hell / Dunkel (theme.js setzt data-theme, hier nur die Bedienung) ----------
export const THEMES = [['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']];
const THEME_ICONS = {
  auto: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2v16a8 8 0 0 1 0-16Z',
  light: 'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm-1-6h2v3h-2V1Zm0 19h2v3h-2v-3ZM1 11h3v2H1v-2Zm19 0h3v2h-3v-2ZM4.2 2.8l2.1 2.1-1.4 1.4-2.1-2.1 1.4-1.4Zm13.4 13.4 2.1 2.1-1.4 1.4-2.1-2.1 1.4-1.4ZM2.8 19.8l2.1-2.1 1.4 1.4-2.1 2.1-1.4-1.4ZM16.2 6.3l2.1-2.1 1.4 1.4-2.1 2.1-1.4-1.4Z',
  dark: 'M21 14.5A9 9 0 0 1 9.5 3a9 9 0 1 0 11.5 11.5Z',
};
export const themePref = () => window.bjTheme?.get() || 'auto';
export const setTheme = (v) => window.bjTheme?.set(v);
export function themeIcon(p = themePref()) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', THEME_ICONS[p] || THEME_ICONS.auto); svg.append(path);
  return svg;
}
export const themeLabel = (p = themePref()) => (THEMES.find(([k]) => k === p) || THEMES[0])[1];
