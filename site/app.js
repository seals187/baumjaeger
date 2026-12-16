// Baumjäger – alle Stadtbäume von Bern auf der swisstopo-Karte.
// Kein Framework, kein Build. MapLibre GL JS liegt unter vendor/ und ist als globales `maplibregl` geladen.
import { photoStore, shrinkImage } from './photos.js';

const STYLE = 'https://vectortiles.geo.admin.ch/styles/ch.swisstopo.lightbasemap.vt/style.json';
const SWISSIMAGE = 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg';
const CENTER = [7.444, 46.948];
const BOUNDS = [[7.25, 46.88], [7.58, 47.03]];
const RARE_LIMIT = 30;
const PLACEHOLDER_YEAR = 1890; // Platzhalter der Stadt für «alt, Pflanzjahr unbekannt»
const PASS_KEY = 'baumjaeger.pass.v1';
const AERIAL_KEY = 'baumjaeger.aerial';
const TYPES = {
  1: { label: 'Nadelbaum', plural: 'Nadelbäume', color: '#1B4A33' },
  2: { label: 'Laubbaum', plural: 'Laubbäume', color: '#2E7D4F' },
  3: { label: 'Obstbaum', plural: 'Obstbäume', color: '#D9822B' },
  0: { label: 'unbekannt', plural: 'Unbekannt', color: '#8A8A8A' },
};
const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const MONTH_NAMES = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

const nf = new Intl.NumberFormat('de-CH');
const fmt = (n) => nf.format(n);
const fmtDate = (d, time) => new Intl.DateTimeFormat('de-CH', time ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }).format(new Date(d));
const $ = (s) => document.querySelector(s);
const isMobile = () => matchMedia('(max-width: 799.98px)').matches;

/** Kleiner DOM-Helfer: h('p', {class: 'x', onclick}, 'Text', child) – setzt Text nie als HTML. */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') Object.assign(el.style, v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}
/** Inhalt ersetzen; null/false werden ignoriert (replaceChildren würde sie als Text "null" einfügen). */
const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false));
const svg = (path, cls = '') => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 32 32'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls);
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', path); s.append(u);
  return s;
};

// ---------- Zustand ----------
const S = {
  trees: [], byId: new Map(), count: new Map(), genera: [], rare: [], names: {}, photos: {}, pollen: null, meta: null,
  type: 'all', genus: null, art: null, search: null, pollenGenus: null, selected: null, tab: 'map', aerial: false,
};

const deName = (g) => (g ? S.names[g] || g : 'Unbekannte Gattung');
const genusLabel = (g) => (g ? (S.names[g] ? `${S.names[g]} (${g})` : g) : 'unbekannt');
const yearText = (y) => (!y ? 'unbekannt' : y === PLACEHOLDER_YEAR ? 'vor 1900 (geschätzt)' : String(y));

// ---------- Baum-Pass (localStorage) ----------
function loadPass() {
  try { return JSON.parse(localStorage.getItem(PASS_KEY)) || {}; } catch { return {}; }
}
function savePass(p) {
  try { localStorage.setItem(PASS_KEY, JSON.stringify(p)); return true; } catch { toast('Speichern nicht möglich (privater Modus?)'); return false; }
}
let pass = loadPass();

// ---------- Hilfen ----------
let toastTimer;
function toast(msg) {
  let t = $('.toast');
  if (!t) { t = h('div', { class: 'toast', role: 'status' }); document.body.append(t); }
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
}
function status(msg) { $('#status').textContent = msg || ''; }
const fold = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ---------- Karte ----------
let map;
function initMap() {
  map = new maplibregl.Map({
    container: 'map', style: STYLE, center: CENTER, zoom: 15, minZoom: 11, maxZoom: 19.5,
    maxBounds: BOUNDS, attributionControl: false, dragRotate: false, pitchWithRotate: false,
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  return new Promise((res) => map.on('load', res));
}

const colorExpr = ['match', ['get', 't'], 1, TYPES[1].color, 2, TYPES[2].color, 3, TYPES[3].color, TYPES[0].color];

function addLayers(geojson) {
  map.addSource('trees', { type: 'geojson', data: geojson });
  map.addSource('swissimage', { type: 'raster', tiles: [SWISSIMAGE], tileSize: 256, maxzoom: 20, attribution: '© swisstopo' });
  map.addLayer({ id: 'aerial', type: 'raster', source: 'swissimage', layout: { visibility: 'none' } });
  map.addLayer({
    id: 'trees-heat', type: 'heatmap', source: 'trees', maxzoom: 15,
    paint: {
      'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 11, 5, 14, 14],
      'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 11, 0.5, 14, 1.4],
      'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.8, 14.5, 0],
      'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'],
        0, 'rgba(46,125,79,0)', 0.15, 'rgba(46,125,79,0.25)', 0.45, 'rgba(46,125,79,0.55)', 0.8, 'rgba(27,74,51,0.8)', 1, 'rgba(15,46,31,0.9)'],
    },
  });
  map.addLayer({
    id: 'pollen-heat', type: 'heatmap', source: 'trees', layout: { visibility: 'none' },
    paint: {
      'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 11, 10, 15, 30, 18, 60],
      'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 11, 0.8, 16, 1.5],
      'heatmap-opacity': 0.75,
      'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'],
        0, 'rgba(255,230,120,0)', 0.2, 'rgba(255,214,90,0.5)', 0.5, 'rgba(242,153,46,0.7)', 0.8, 'rgba(214,69,40,0.8)', 1, 'rgba(160,20,30,0.9)'],
    },
  });
  map.addLayer({
    id: 'trees', type: 'circle', source: 'trees', minzoom: 12.5,
    paint: {
      'circle-color': colorExpr,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 2, 16, 5, 19, 11],
      'circle-stroke-color': '#fff',
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 13, 0, 15, 1],
      'circle-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0, 14, 0.9],
      'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0, 14, 1],
    },
  });
  map.addLayer({
    id: 'trees-sel', type: 'circle', source: 'trees', filter: ['==', ['id'], -1],
    paint: {
      'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#FFC21A', 'circle-stroke-width': 4,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 7, 16, 10, 19, 17],
    },
  });

  map.on('click', 'trees', (e) => { const f = e.features[0]; if (f) openInfo(f.id); });
  map.on('click', (e) => {
    if (map.getZoom() < 14 && !map.queryRenderedFeatures(e.point, { layers: ['trees'] }).length) {
      map.easeTo({ center: e.lngLat, zoom: Math.min(map.getZoom() + 2, 16) });
    }
  });
  map.on('mouseenter', 'trees', () => { map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', 'trees', () => { map.getCanvas().style.cursor = ''; });
}

// ---------- Filter ----------
function treeFilter() {
  if (S.pollenGenus) return ['==', ['get', 'g'], S.pollenGenus];
  const parts = [];
  if (S.type === 'rare') parts.push(['in', ['get', 'g'], ['literal', S.rare]]);
  else if (S.type !== 'all') parts.push(['==', ['get', 't'], Number(S.type)]);
  if (S.genus) parts.push(['==', ['get', 'g'], S.genus]);
  if (S.art) parts.push(['==', ['get', 'a'], S.art]);
  return parts.length ? ['all', ...parts] : null;
}
function matches(f) {
  const p = f.properties;
  if (S.pollenGenus) return p.g === S.pollenGenus;
  if (S.type === 'rare' && !S.rare.includes(p.g)) return false;
  if (S.type !== 'all' && S.type !== 'rare' && p.t !== Number(S.type)) return false;
  if (S.genus && p.g !== S.genus) return false;
  if (S.art && p.a !== S.art) return false;
  return true;
}
function applyFilter() {
  const f = treeFilter();
  for (const id of ['trees', 'trees-heat']) map.setFilter(id, f);
  const pollen = !!S.pollenGenus;
  map.setFilter('pollen-heat', pollen ? f : ['==', ['id'], -1]);
  map.setLayoutProperty('pollen-heat', 'visibility', pollen ? 'visible' : 'none');
  map.setLayoutProperty('trees-heat', 'visibility', pollen ? 'none' : 'visible');
  for (const b of document.querySelectorAll('.chips [data-type]')) b.setAttribute('aria-pressed', String(b.dataset.type === String(S.type)));
  const af = $('#active-filter');
  af.replaceChildren();
  const label = S.art || (S.genus && genusLabel(S.genus));
  if (label) {
    af.append(h('button', { type: 'button', class: 'chip active', 'aria-label': `Filter ${label} entfernen`, onclick: () => setSelection(null) }, `${label} ✕`));
  }
}
function setType(t) {
  S.type = t;
  applyFilter();
  if (t !== 'all') status(`${fmt(S.trees.filter(matches).length)} Bäume`);
  else status('');
}
/** Gattung oder Art auswählen (aus Suche, Statistik oder Obstliste) und hinzoomen. */
function setSelection(sel, { fit = true } = {}) {
  S.genus = sel?.g || null; S.art = sel?.a || null;
  if (sel && S.type !== 'all' && S.type !== '3') S.type = 'all';
  applyFilter();
  if (!sel) { status(''); return; }
  const hits = S.trees.filter(matches);
  status(`${fmt(hits.length)} Bäume: ${sel.a || genusLabel(sel.g)}`);
  if (fit && hits.length) fitTo(hits);
}
function fitTo(feats) {
  let [x0, y0, x1, y1] = [180, 90, -180, -90];
  for (const f of feats) {
    const [x, y] = f.geometry.coordinates;
    if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
  }
  const pad = isMobile() ? { top: 60, bottom: 40, left: 30, right: 30 } : 70;
  map.fitBounds([[x0, y0], [x1, y1]], { padding: pad, maxZoom: 17, duration: 900 });
}

// ---------- Suche ----------
let options = [];
function buildSearchIndex() {
  const arten = new Map();
  for (const f of S.trees) {
    const { a, g } = f.properties;
    if (a && !/^sorte nicht bekannt$/i.test(a)) {
      const o = arten.get(a) || { a, g, n: 0 }; o.n++; arten.set(a, o);
    }
  }
  options = [
    ...S.genera.map(([g, n]) => ({ g, n, label: deName(g), sub: g, key: fold(`${deName(g)} ${g}`) })),
    ...[...arten.values()].map((o) => ({ ...o, label: o.a, sub: deName(o.g), key: fold(o.a) })),
  ];
}
function setupSearch() {
  const input = $('#q'), list = $('#suggest');
  let current = [], idx = -1;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); idx = -1; };
  const choose = (o) => {
    close(); input.value = o.label; input.blur();
    setTab('map');
    setSelection(o.a ? { a: o.a } : { g: o.g });
  };
  const render = () => {
    list.replaceChildren(...current.map((o, i) => h('li', {
      id: `opt-${i}`, role: 'option', 'aria-selected': String(i === idx),
      onmousedown: (e) => { e.preventDefault(); choose(o); },
    }, h('span', {}, o.label, ' ', h('small', {}, o.sub)), h('small', {}, fmt(o.n)))));
    if (idx >= 0) input.setAttribute('aria-activedescendant', `opt-${idx}`);
  };
  input.addEventListener('input', () => {
    const q = fold(input.value.trim());
    if (q.length < 2) { close(); if (!input.value) setSelection(null); return; }
    current = options.filter((o) => o.key.includes(q))
      .sort((x, y) => (y.key.startsWith(q) - x.key.startsWith(q)) || (!!x.a - !!y.a) || (y.n - x.n)).slice(0, 8);
    idx = -1;
    if (!current.length) { list.replaceChildren(h('li', { role: 'option', 'aria-disabled': 'true' }, 'Kein Baum gefunden')); current = []; }
    else render();
    list.hidden = false; input.setAttribute('aria-expanded', 'true');
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!current.length) return;
      e.preventDefault();
      idx = (idx + (e.key === 'ArrowDown' ? 1 : -1) + current.length) % current.length; render();
    } else if (e.key === 'Enter') {
      e.preventDefault(); if (current.length) choose(current[Math.max(idx, 0)]);
    } else if (e.key === 'Escape') { close(); }
  });
  input.addEventListener('blur', () => setTimeout(close, 150));
  input.form.addEventListener('submit', (e) => e.preventDefault());
}

// ---------- Infokarte ----------
function photoFigure(g, { lazy = true } = {}) {
  const p = S.photos[g];
  if (!p) {
    return h('figure', { class: 'photo' }, h('div', { class: 'placeholder' }, svg('#tree'), h('span', {}, 'Noch kein Foto')));
  }
  const credit = h('figcaption', {}, 'Foto: ',
    h('a', { href: p.source, target: '_blank', rel: 'noopener' }, p.author), ', ',
    p.licenseUrl ? h('a', { href: p.licenseUrl, target: '_blank', rel: 'noopener' }, p.license) : p.license,
    ', Wikimedia Commons');
  return h('figure', { class: 'photo' },
    h('img', { src: p.file, alt: `So sieht ${deName(g)} aus`, loading: lazy ? 'lazy' : null, decoding: 'async', width: p.w, height: p.h }),
    credit);
}

function aerialSnippet(lon, lat) {
  const z = 19, n = 2 ** z;
  const x = ((lon + 180) / 360) * n;
  const r = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  const tx = Math.floor(x), ty = Math.floor(y);
  const box = h('div', { class: 'aerial', role: 'img', 'aria-label': 'Luftbild-Ausschnitt um den Baum' });
  const place = () => {
    const W = box.clientWidth || 300, H = box.clientHeight || 150;
    box.replaceChildren();
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const src = SWISSIMAGE.replace('{z}', z).replace('{x}', tx + dx).replace('{y}', ty + dy);
      box.append(h('img', { src, alt: '', decoding: 'async', style: {
        left: `${Math.round(W / 2 + (tx + dx - x) * 256)}px`, top: `${Math.round(H / 2 + (ty + dy - y) * 256)}px` } }));
    }
  };
  requestAnimationFrame(place);
  return box;
}

async function openInfo(id) {
  const f = S.byId.get(id);
  if (!f) return;
  S.selected = id;
  map.setFilter('trees-sel', ['==', ['id'], id]);
  const p = f.properties;
  const [lon, lat] = f.geometry.coordinates;
  const plainArt = p.a && !/sorte nicht bekannt/i.test(p.a) ? p.a : null;
  const title = plainArt || deName(p.g);
  const box = $('#info');
  const passArea = h('div', { class: 'passarea' });
  fill(box,
    h('button', { type: 'button', class: 'close', 'aria-label': 'Infokarte schliessen', onclick: closeInfo }, '×'),
    p.g ? photoFigure(p.g) : null,
    h('div', { class: 'body' },
      h('h2', { id: 'info-title', tabindex: '-1' }, title),
      h('p', { class: 'muted' }, `Gattung: ${genusLabel(p.g)}`),
      p.a && p.a !== title ? h('p', { class: 'muted' }, p.a) : null,
      h('dl', {},
        h('dt', {}, 'Typ'), h('dd', {}, h('i', { class: `dot t${p.t}` }), TYPES[p.t]?.label || 'unbekannt'),
        h('dt', {}, 'Pflanzjahr'), h('dd', {}, yearText(p.y)),
        h('dt', {}, 'Baumnummer'), h('dd', {}, p.n ?? '–'),
        p.g ? [h('dt', {}, 'Gleiche Gattung in Bern'), h('dd', {}, fmt(S.count.get(p.g) || 0))] : null,
      ),
      passArea,
      aerialSnippet(lon, lat),
      h('p', { class: 'muted' }, 'Luftbild: © swisstopo (SWISSIMAGE)'),
    ),
  );
  renderPassArea(passArea, f);
  box.hidden = false;
  document.body.classList.remove('sheet');
  $('#info-title').focus({ preventScroll: true });
  box.scrollTop = 0;
  const pad = isMobile() ? { bottom: box.offsetHeight * 0.8 } : { right: 380 };
  if (!map.getBounds().contains([lon, lat]) || isMobile()) map.easeTo({ center: [lon, lat], padding: pad, duration: 500 });
}

function renderPassArea(el, f) {
  const g = f.properties.g;
  el.replaceChildren();
  if (!g) { el.append(h('p', { class: 'muted' }, 'Bäume ohne bekannte Gattung können nicht in den Pass.')); return; }
  const entry = pass[g];
  if (entry) {
    el.append(h('p', { class: 'caught' }, `✓ ${deName(g)} erjagt am ${fmtDate(entry.d)}`));
    el.append(h('div', { class: 'btnrow' }, h('button', { type: 'button', class: 'btn', onclick: () => pickPhoto(g) }, '📷 Beweisfoto')));
  } else {
    el.append(h('div', { class: 'btnrow' }, h('button', {
      type: 'button', class: 'btn primary', onclick: () => {
        pass[g] = { id: f.id, n: f.properties.n, d: Date.now() };
        if (!savePass(pass)) { delete pass[g]; return; }
        toast(`🎉 ${deName(g)} erjagt! ${Object.keys(pass).length} von ${S.genera.length}`);
        renderPassArea(el, f); renderPass(); renderStats();
        el.querySelector('button')?.focus();
      },
    }, 'In den Pass eintragen')));
  }
}
function closeInfo() {
  $('#info').hidden = true; S.selected = null;
  map.setFilter('trees-sel', ['==', ['id'], -1]);
  map.easeTo({ padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: 300 });
}

// ---------- Beweisfotos ----------
let photoTarget = null;
function pickPhoto(g) { photoTarget = g; const i = $('#photo-input'); i.value = ''; i.click(); }
async function onPhotoChosen() {
  const file = $('#photo-input').files[0];
  const g = photoTarget; photoTarget = null;
  if (!file || !g) return;
  try {
    status('Foto wird verkleinert …');
    const blob = await shrinkImage(file, 1200);
    await photoStore.put(g, blob);
    status(''); toast('📷 Beweisfoto gespeichert');
    renderPass();
  } catch (e) {
    console.error(e); status(''); toast('Foto konnte nicht gespeichert werden');
  }
}

// ---------- Panels ----------
function renderStats() {
  const total = S.trees.length;
  $('#h-map').textContent = `Bern hat ${fmt(total)} Stadtbäume`;
  const byType = [0, 0, 0, 0];
  for (const f of S.trees) byType[f.properties.t]++;
  const top = S.genera.slice(0, 12);
  const max = top[0]?.[1] || 1;
  const caught = Object.keys(pass).length;
  fill($('#stats'),
    h('ul', { class: 'legend' }, [2, 1, 3, 0].map((t) => h('li', {}, h('i', { class: `dot t${t}` }), `${TYPES[t].plural}: ${fmt(byType[t])}`))),
    h('p', {}, `${S.genera.length} Baumgattungen, davon ${S.rare.length} seltene (weniger als ${RARE_LIMIT} Bäume).`),
    h('p', {}, h('button', { type: 'button', class: 'btn small', onclick: () => setTab('pass') },
      caught ? `Du hast ${caught} von ${S.genera.length} Gattungen erjagt →` : 'Starte deinen Baum-Pass →')),
    h('h3', {}, 'Häufigste Gattungen'),
    h('ul', { class: 'bars' }, top.map(([g, n]) => h('li', {}, h('button', {
      type: 'button', onclick: () => { setSelection({ g }); if (isMobile()) document.body.classList.remove('sheet'); },
    }, h('span', {}, deName(g), ' ', h('em', {}, g)), h('span', {}, fmt(n)),
    h('span', { class: 'bar', style: { width: `${(n / max) * 100}%` } }))))),
    h('p', { class: 'muted' }, S.meta ? `Datenstand: ${fmtDate(S.meta.updated, true)}` : 'Datenstand unbekannt'),
    h('p', { class: 'muted' }, 'Ein Pflanzjahr 1890 ist bei der Stadt ein Platzhalter für sehr alte Bäume. Wir zeigen es als «vor 1900 (geschätzt)».'),
  );
}

let objectUrls = [];
async function renderPass() {
  const el = $('#pass');
  const caught = Object.entries(pass).sort((a, b) => b[1].d - a[1].d);
  const N = S.genera.length;
  let own = new Set();
  try { own = new Set(await photoStore.keys()); } catch { /* IndexedDB nicht verfügbar */ }
  objectUrls.forEach(URL.revokeObjectURL); objectUrls = [];
  const cards = await Promise.all(caught.map(async ([g, e]) => {
    let fig;
    if (own.has(g)) {
      const blob = await photoStore.get(g).catch(() => null);
      if (blob) {
        const url = URL.createObjectURL(blob); objectUrls.push(url);
        fig = h('figure', { class: 'photo' }, h('img', { src: url, alt: `Dein Beweisfoto: ${deName(g)}` }), h('figcaption', {}, 'Dein Foto'));
      }
    }
    fig ||= photoFigure(g);
    const tree = S.byId.get(e.id);
    return h('li', {}, fig, h('div', { class: 'meta' },
      h('b', {}, deName(g)), h('span', { class: 'muted' }, `${g} · ${fmtDate(e.d)}`),
      h('div', { class: 'btnrow' },
        tree ? h('button', { type: 'button', class: 'btn small', onclick: () => { setTab('map'); map.flyTo({ center: tree.geometry.coordinates, zoom: 18 }); openInfo(tree.id); } }, 'Zeigen') : null,
        h('button', { type: 'button', class: 'btn small', onclick: () => pickPhoto(g), 'aria-label': `Beweisfoto für ${deName(g)} ${own.has(g) ? 'ersetzen' : 'aufnehmen'}` }, own.has(g) ? 'Foto ersetzen' : '📷 Foto'),
        own.has(g) ? h('button', { type: 'button', class: 'btn small danger', 'aria-label': `Beweisfoto ${deName(g)} löschen`, onclick: async () => {
          await photoStore.del(g); toast('Foto gelöscht'); renderPass();
        } }, 'Foto löschen') : null)));
  }));
  const todo = S.genera.filter(([g]) => !pass[g]);
  fill(el,
    h('p', {}, h('strong', {}, `Du hast ${caught.length} von ${N} Baumgattungen erjagt`)),
    h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': N, 'aria-valuenow': caught.length, 'aria-label': 'Fortschritt Baum-Pass' },
      h('div', { style: { width: `${(caught.length / N) * 100}%` } })),
    caught.length ? null : h('p', {}, 'Tippe auf der Karte auf einen Baum und trage ihn in deinen Pass ein. Jede Gattung zählt einmal. Schaffst du alle?'),
    h('p', { class: 'muted' }, 'Deine Fotos bleiben nur auf diesem Gerät. Der Pass wird nur in diesem Browser gespeichert.'),
    caught.length ? h('ul', { class: 'cards' }, cards) : null,
    todo.length ? h('details', {}, h('summary', {}, `Noch zu erjagen (${todo.length})`),
      h('ul', { class: 'todo' }, todo.map(([g, n]) => h('li', {}, h('button', { type: 'button', onclick: () => { setTab('map'); setSelection({ g }); } }, `${deName(g)} · ${fmt(n)}`))))) : h('p', {}, '🏆 Du hast alle Gattungen erjagt!'),
    caught.length ? h('p', {}, h('button', { type: 'button', class: 'btn small danger', onclick: async () => {
      if (!confirm('Baum-Pass und alle Beweisfotos wirklich löschen?')) return;
      pass = {}; savePass(pass); await photoStore.clear().catch(() => {}); renderPass(); renderStats();
    } }, 'Pass zurücksetzen')) : null,
  );
}

function renderPollen() {
  const el = $('#pollen');
  const list = S.pollen?.genera || [];
  const month = new Date().getMonth() + 1;
  fill(el,
    h('div', { class: 'btnrow', role: 'group', 'aria-label': 'Pollen-Gattung wählen' }, list.map(({ g }) => h('button', {
      type: 'button', class: 'btn small', 'aria-pressed': String(S.pollenGenus === g),
      onclick: () => { setPollen(g); },
    }, `${deName(g)} · ${fmt(S.count.get(g) || 0)}`))),
    h('table', { class: 'cal' },
      h('caption', { class: 'muted' }, 'Blütezeit (Richtwerte, keine Messdaten)'),
      h('thead', {}, h('tr', {}, h('th', {}, h('span', { class: 'sr' }, 'Gattung')),
        MONTHS.map((m, i) => h('th', { scope: 'col', class: i + 1 === month ? 'now' : null, title: MONTH_NAMES[i] }, h('abbr', { title: MONTH_NAMES[i] }, m))))),
      h('tbody', {}, list.map(({ g, bluete, haupt }) => h('tr', {}, h('th', { scope: 'row' }, deName(g)),
        MONTHS.map((_, i) => {
          const m = i + 1, k = haupt.includes(m) ? 'h' : bluete.includes(m) ? 'b' : '';
          return h('td', { class: k || null }, h('span', { title: `${MONTH_NAMES[i]}: ${k === 'h' ? 'Hauptblüte' : k === 'b' ? 'Blüte möglich' : 'keine Blüte'}` }), k ? h('span', { class: 'sr' }, k === 'h' ? 'Hauptblüte' : 'Blüte') : null);
        }))))),
    h('p', { class: 'muted' }, h('span', { class: 'dot', style: { background: '#f2c94c' } }), 'Blüte möglich ', h('span', { class: 'dot', style: { background: '#c0392b' } }), 'Hauptblüte'),
    h('p', { class: 'muted' }, S.pollen?._hinweis || ''),
    h('p', { class: 'muted' }, 'Aktuelle Pollenprognosen: MeteoSchweiz.'),
  );
}
function setPollen(g) {
  S.pollenGenus = g;
  if (g) {
    applyFilter(); renderPollen();
    status(`${fmt(S.count.get(g) || 0)} Bäume: ${deName(g)}`);
    if (isMobile()) map.easeTo({ zoom: Math.min(map.getZoom(), 13.5) });
  } else { applyFilter(); status(''); }
}
function defaultPollen() {
  const list = S.pollen?.genera || [];
  const m = new Date().getMonth() + 1;
  for (let k = 0; k < 12; k++) {
    const mm = ((m - 1 + k) % 12) + 1;
    const hit = list.find((p) => p.bluete.includes(mm));
    if (hit) return hit.g;
  }
  return list[0]?.g;
}

function renderObst() {
  const fruit = S.trees.filter((f) => f.properties.t === 3);
  const byG = new Map(), byA = new Map();
  for (const f of fruit) {
    const { g, a } = f.properties;
    if (g) byG.set(g, (byG.get(g) || 0) + 1);
    if (a && !/sorte nicht bekannt/i.test(a)) byA.set(a, (byA.get(a) || 0) + 1);
  }
  const btn = (label, n, sel) => h('li', {}, h('button', { type: 'button', onclick: () => { setSelection(sel); if (isMobile()) document.body.classList.remove('sheet'); } },
    h('span', {}, label), h('span', {}, fmt(n))));
  fill($('#obst'),
    h('p', {}, `${fmt(fruit.length)} städtische Obstbäume. Welche Sorte wächst bei dir um die Ecke?`),
    h('p', { class: 'warn' }, 'Städtische Bäume: Bitte nur pflücken, wo es ausdrücklich erlaubt ist.'),
    h('h3', {}, 'Obstarten'),
    h('ul', { class: 'bars' }, [...byG].sort((a, b) => b[1] - a[1]).map(([g, n]) => btn(deName(g), n, { g }))),
    h('h3', {}, 'Beliebte Sorten'),
    h('ul', { class: 'bars' }, [...byA].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([a, n]) => btn(a, n, { a }))),
  );
}

// ---------- Tabs ----------
function setTab(tab, { toggle = false } = {}) {
  const prev = S.tab;
  if (toggle && tab === prev && isMobile()) { document.body.classList.toggle('sheet'); return; }
  S.tab = tab;
  document.body.dataset.tab = tab;
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
  for (const s of document.querySelectorAll('[data-panel]')) s.hidden = s.dataset.panel !== tab;
  document.body.classList.toggle('sheet', tab !== 'map' || (toggle && tab === prev));
  if (prev === 'pollen' && tab !== 'pollen') setPollen(null);
  if (prev === 'obst' && tab !== 'obst' && S.type === '3') setType('all');
  if (tab === 'pollen') { setSelection(null); setPollen(S.pollenGenus || defaultPollen()); }
  if (tab === 'obst') { setSelection(null); setType('3'); }
  if (tab === 'pass') renderPass();
  if (!$('#info').hidden && isMobile() && tab !== 'map') closeInfo();
}

// ---------- Luftbild / Standort ----------
function setAerial(on) {
  S.aerial = on;
  map.setLayoutProperty('aerial', 'visibility', on ? 'visible' : 'none');
  map.setPaintProperty('trees', 'circle-stroke-width', on ? ['interpolate', ['linear'], ['zoom'], 13, 1, 16, 2] : ['interpolate', ['linear'], ['zoom'], 13, 0, 15, 1]);
  const b = $('#btn-aerial');
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', on ? 'Karte anzeigen' : 'Luftbild anzeigen');
  b.querySelector('span').textContent = on ? 'Karte' : 'Luftbild';
  try { localStorage.setItem(AERIAL_KEY, on ? '1' : '0'); } catch { /* egal */ }
}
let meMarker;
function locate() {
  if (!window.isSecureContext) { toast('Der Standort funktioniert nur über HTTPS'); return; }
  if (!navigator.geolocation) { toast('Standort wird von diesem Browser nicht unterstützt'); return; }
  status('Standort wird gesucht …');
  navigator.geolocation.getCurrentPosition((pos) => {
    status('');
    const ll = [pos.coords.longitude, pos.coords.latitude];
    const inBern = ll[0] > BOUNDS[0][0] && ll[0] < BOUNDS[1][0] && ll[1] > BOUNDS[0][1] && ll[1] < BOUNDS[1][1];
    if (!inBern) { toast('Du bist ausserhalb von Bern. Die Karte zeigt nur Bern.'); return; }
    if (!meMarker) meMarker = new maplibregl.Marker({ element: h('div', { class: 'me', 'aria-label': 'Dein Standort' }) });
    meMarker.setLngLat(ll).addTo(map);
    map.flyTo({ center: ll, zoom: 17 });
  }, (err) => {
    status('');
    toast(err.code === 1 ? 'Standortzugriff wurde nicht erlaubt' : 'Standort konnte nicht bestimmt werden');
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
}

// ---------- Start ----------
async function getJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

async function main() {
  status('Bäume werden geladen …');
  const mapReady = initMap();
  const [trees, names, photos, pollen, meta] = await Promise.all([
    getJSON('data/trees.geojson').catch(() => null),
    getJSON('data/names.json').catch(() => ({})),
    getJSON('data/photos.json').catch(() => ({})),
    getJSON('data/pollen.json').catch(() => null),
    getJSON('data/meta.json').catch(() => null),
  ]);
  Object.assign(S, { names, photos, pollen, meta });
  if (!trees) { status('Die Baumdaten werden gerade geholt. Bitte in einer Minute neu laden.'); return; }
  S.trees = trees.features;
  for (const f of S.trees) {
    S.byId.set(f.id, f);
    const g = f.properties.g;
    if (g) S.count.set(g, (S.count.get(g) || 0) + 1);
  }
  S.genera = [...S.count].sort((a, b) => b[1] - a[1]);
  S.rare = S.genera.filter(([, n]) => n < RARE_LIMIT).map(([g]) => g);

  buildSearchIndex(); setupSearch();
  renderStats(); renderObst(); renderPollen(); renderPass();

  for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => setTab(b.dataset.tab, { toggle: true }));
  for (const b of document.querySelectorAll('.chips [data-type]')) b.addEventListener('click', () => setType(b.dataset.type));
  $('#btn-locate').addEventListener('click', locate);
  $('#photo-input').addEventListener('change', onPhotoChosen);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#info').hidden) closeInfo(); });

  await mapReady;
  addLayers(trees);
  $('#btn-aerial').addEventListener('click', () => setAerial(!S.aerial));
  let aerial = false;
  try { aerial = localStorage.getItem(AERIAL_KEY) === '1'; } catch { /* egal */ }
  if (aerial) setAerial(true);
  applyFilter();
  status('');
  window.baumjaeger = { map, state: S }; // für Tests und Neugierige
  document.body.dataset.ready = '1';
}

main().catch((e) => { console.error(e); status('Da ist etwas schiefgelaufen. Bitte Seite neu laden.'); });
