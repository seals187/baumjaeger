// Die eine MapLibre-Karte, die Karte, Jagd und Pollen-Radar gemeinsam nutzen.
import { $, h, fill, fmt, deName, yearText, quartier, plainArt, toast, isMobile, SWISSIMAGE_URL, aerial, kataster, baumPass, caughtText } from './core.js';

/** Bäume, die in den letzten so vielen Jahren gepflanzt wurden, fehlen evtl. noch auf dem Luftbild. */
const YOUNG_YEARS = 3;

const STYLE = 'https://vectortiles.geo.admin.ch/styles/ch.swisstopo.lightbasemap.vt/style.json';
export const CENTER = [7.444, 46.948];
export const BOUNDS = [[7.25, 46.88], [7.58, 47.03]];
const GREEN = '#1E7A47', GOLD = '#D9A520', ORANGE = '#B8440F';
const TYPE_COLORS = ['match', ['get', 't'], 1, '#1B4A33', 2, '#2E8B57', 3, '#D9822B', '#8A8A8A'];
const NONE = ['==', ['id'], -1];

export let map;

export function initMap() {
  map = new maplibregl.Map({
    container: 'map', style: STYLE, center: CENTER, zoom: 15, minZoom: 11, maxZoom: 19.5,
    maxBounds: BOUNDS, attributionControl: false, dragRotate: false, pitchWithRotate: false,
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  return new Promise((res) => map.on('load', res));
}

// Meter -> Pixel-Radius bei Breite ~46.95° (verdoppelt sich pro Zoomstufe)
const metres = (m) => ['interpolate', ['exponential', 2], ['zoom'], 10, m / 104.6, 20, (m / 104.6) * 1024];

export function addLayers(geojson) {
  map.addSource('trees', { type: 'geojson', data: geojson });
  map.addSource('area', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addSource('swissimage', { type: 'raster', tiles: [SWISSIMAGE_URL], tileSize: 256, maxzoom: 20 });
  map.addLayer({ id: 'aerial', type: 'raster', source: 'swissimage', layout: { visibility: 'none' } });
  map.addLayer({ id: 'area-fill', type: 'fill', source: 'area', paint: { 'fill-color': '#E8A06E', 'fill-opacity': 0.22 } });
  map.addLayer({ id: 'area-line', type: 'line', source: 'area', paint: { 'line-color': '#E8A06E', 'line-width': 2, 'line-dasharray': [2, 2] } });
  map.addLayer({
    id: 'heat', type: 'heatmap', source: 'trees', maxzoom: 15,
    paint: {
      'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 11, 5, 14, 14],
      'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 11, 0.5, 14, 1.4],
      'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.75, 14.5, 0],
      'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(30,122,71,0)', 0.2, 'rgba(30,122,71,0.3)', 0.6, 'rgba(30,122,71,0.6)', 1, 'rgba(20,80,45,0.85)'],
    },
  });
  map.addLayer({
    id: 'halo', type: 'circle', source: 'trees', filter: NONE, minzoom: 13,
    paint: { 'circle-radius': metres(45), 'circle-color': '#E8A06E', 'circle-opacity': 0.28, 'circle-blur': 0.3 },
  });
  map.addLayer({
    id: 'trees', type: 'circle', source: 'trees', minzoom: 12.5,
    paint: {
      'circle-color': GREEN,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 2, 16, 5, 19, 10],
      'circle-stroke-color': '#fff',
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 13, 0, 15, 1],
      'circle-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0, 14, 0.95],
      'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0, 14, 1],
    },
  });
  map.addLayer({
    id: 'sel', type: 'circle', source: 'trees', filter: NONE,
    paint: { 'circle-color': GOLD, 'circle-stroke-color': '#fff', 'circle-stroke-width': 3, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 6, 16, 9, 19, 15] },
  });

  map.on('click', 'trees', (e) => { const f = e.features[0]; if (f) openPopup(f.id); });
  map.on('click', (e) => {
    if (map.getZoom() < 14 && !map.queryRenderedFeatures(e.point, { layers: ['trees'] }).length) map.easeTo({ center: e.lngLat, zoom: Math.min(map.getZoom() + 2, 16) });
  });
  map.on('mouseenter', 'trees', () => { map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', 'trees', () => { map.getCanvas().style.cursor = ''; });
}

/** Darstellung je Ansicht: filter = Kartenfilter (kartenfilter.js), typeColors = Typfarben (Nadel/Laub/Obst) statt Einheitsgrün, pollen = orange mit Halo. */
export function setMode({ filter: kf = null, typeColors = false, pollen = false, area = null } = {}) {
  pollenOn = pollen;
  applyStroke();
  const filter = kf?.expression ?? null;
  map.setFilter('trees', filter);
  map.setFilter('heat', filter);
  map.setFilter('halo', pollen ? filter : NONE);
  map.setPaintProperty('trees', 'circle-color', pollen ? ORANGE : typeColors ? TYPE_COLORS : GREEN);
  map.setPaintProperty('heat', 'heatmap-color', pollen
    ? ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(232,160,110,0)', 0.3, 'rgba(232,160,110,0.45)', 0.7, 'rgba(192,86,27,0.7)', 1, 'rgba(150,50,15,0.85)']
    : ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(30,122,71,0)', 0.2, 'rgba(30,122,71,0.3)', 0.6, 'rgba(30,122,71,0.6)', 1, 'rgba(20,80,45,0.85)']);
  map.setLayerZoomRange('heat', 0, pollen ? 14 : 15);
  map.getSource('area').setData({ type: 'FeatureCollection', features: area ? [circle(area.mitte, area.radius)] : [] });
}
function circle([lon, lat], r) {
  const pts = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    pts.push([lon + (r * Math.sin(a)) / (111320 * Math.cos((lat * Math.PI) / 180)), lat + (r * Math.cos(a)) / 110540]);
  }
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [pts] }, properties: {} };
}
export function select(id) { map.setFilter('sel', id == null ? NONE : ['==', ['id'], id]); }
export function resize() { map?.resize(); }

export function fitTo(feats, maxZoom = 17) {
  if (!feats.length) return;
  let [x0, y0, x1, y1] = [180, 90, -180, -90];
  for (const f of feats) {
    const [x, y] = f.geometry.coordinates;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  map.fitBounds([[x0, y0], [x1, y1]], { padding: isMobile() ? 50 : 80, maxZoom, duration: 800 });
}

// ---------- Popup (Infokarte auf der Karte) ----------
export function openPopup(id, { fly = false } = {}) {
  const f = kataster.get(id);
  if (!f) return;
  select(id);
  const p = f.properties;
  const box = $('#popup');
  const actions = h('div', { class: 'pop-actions' });
  const young = p.y && p.y >= new Date().getFullYear() - YOUNG_YEARS;
  fill(box,
    h('button', { type: 'button', class: 'close', 'aria-label': 'Infokarte schliessen', onclick: closePopup }, '×'),
    h('figure', { class: 'pop-aerial' },
      h('button', {
        type: 'button', title: 'Grösser auf der Karte', 'aria-label': 'Luftbild grösser auf der Karte zeigen',
        onclick: () => { setAerial(true); map.easeTo({ center: f.geometry.coordinates, zoom: 19, duration: 700 }); },
      }, aerial(f.geometry.coordinates, { label: `Luftbild um Baum Nr. ${p.n ?? ''}` })),
      h('figcaption', {}, h('span', {}, young ? 'Junger Baum, auf dem Luftbild evtl. noch nicht sichtbar' : 'Luftbild · antippen für grösser'), h('span', {}, '© swisstopo'))),
    h('p', { class: 'eyebrow' }, `${quartier(f)} · Nr. ${p.n ?? '–'}`),
    h('h2', { id: 'pop-title', tabindex: '-1' }, deName(p.g)),
    h('p', { class: 'latin' }, [p.g, plainArt(p.a)].filter(Boolean).join(' · ') || 'Gattung unbekannt'),
    h('div', { class: 'mini-stats' },
      h('div', {}, h('span', {}, 'Gepflanzt'), h('b', {}, yearText(p.y))),
      h('div', {}, h('span', {}, 'Gleiche Gattung in Bern'), h('b', {}, p.g ? fmt(kataster.count(p.g)) : '–'))),
    actions,
    p.g ? h('a', { class: 'more', href: `#/baum/${f.id}` }, `Mehr über ${deName(p.g).split('/')[0]} →`) : null,
  );
  renderCatch(actions, f);
  box.hidden = false;
  $('#pop-title').focus({ preventScroll: true });
  if (fly || isMobile()) map.easeTo({ center: f.geometry.coordinates, zoom: Math.max(map.getZoom(), 16.5), padding: isMobile() ? { bottom: box.offsetHeight } : { right: 0 }, duration: 500 });
}
export function closePopup() {
  $('#popup').hidden = true; select(null);
  if (isMobile()) map.easeTo({ padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: 300 });
}

/** Buttons «In den Pass» / «Für die Mission eintragen» / «Beweisfoto». */
export function renderCatch(el, f, { big = false } = {}) {
  const g = f.properties.g;
  if (!g) { fill(el, h('p', { class: 'muted' }, 'Ohne bekannte Gattung kann dieser Baum nicht in den Pass.')); return; }
  const what = baumPass.status(f);
  const cls = `btn primary${big ? ' big' : ''}`;
  if (what) {
    fill(el, h('button', {
      type: 'button', class: cls, onclick: async () => {
        await baumPass.erjagen({ tree: f });
        renderCatch(el, f, { big });
        el.querySelector('button')?.focus();
      },
    }, what === 'mission' ? '✓ Für die Mission eintragen' : '+ In den Pass eintragen'));
  } else {
    fill(el, h('p', { class: 'caught' }, caughtText(g)),
      h('button', { type: 'button', class: 'btn', onclick: () => document.dispatchEvent(new CustomEvent('bj:photo', { detail: g })) }, '📷 Beweisfoto'));
  }
}

// ---------- Luftbild-Umschalter, Standort ----------
// Weisser Rand: auf Luftbild und im Pollen-Radar kräftiger, damit die Punkte sich vom Untergrund abheben.
let aerialOn = false, pollenOn = false;
function applyStroke() {
  const strong = aerialOn || pollenOn;
  map.setPaintProperty('trees', 'circle-stroke-width', strong ? ['interpolate', ['linear'], ['zoom'], 13, 1, 16, 2] : ['interpolate', ['linear'], ['zoom'], 13, 0, 15, 1]);
  map.setPaintProperty('trees', 'circle-radius', pollenOn ? ['interpolate', ['linear'], ['zoom'], 13, 3, 16, 6, 19, 11] : ['interpolate', ['linear'], ['zoom'], 13, 2, 16, 5, 19, 10]);
}
export function setAerial(on) {
  map.setLayoutProperty('aerial', 'visibility', on ? 'visible' : 'none');
  aerialOn = on;
  applyStroke();
  const b = $('#btn-aerial');
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', on ? 'Karte anzeigen' : 'Luftbild anzeigen');
  $('span', b).textContent = on ? 'Karte' : 'Luftbild';
  try { localStorage.setItem('baumjaeger.aerial', on ? '1' : '0'); } catch { /* egal */ }
}

let meMarker;
export let myPos = null;
/** Standort einmalig abfragen (nur nach Klick). Resolves [lon, lat] oder null. */
export function locate({ fly = true } = {}) {
  return new Promise((resolve) => {
    if (!window.isSecureContext) { toast('Der Standort funktioniert nur über HTTPS'); return resolve(null); }
    if (!navigator.geolocation) { toast('Standort wird von diesem Browser nicht unterstützt'); return resolve(null); }
    navigator.geolocation.getCurrentPosition((pos) => {
      const ll = [pos.coords.longitude, pos.coords.latitude];
      const inBern = ll[0] > BOUNDS[0][0] && ll[0] < BOUNDS[1][0] && ll[1] > BOUNDS[0][1] && ll[1] < BOUNDS[1][1];
      if (!inBern) { toast('Du bist ausserhalb von Bern. Die Karte zeigt nur Bern.'); return resolve(null); }
      myPos = ll;
      if (!meMarker) meMarker = new maplibregl.Marker({ element: h('div', { class: 'me', 'aria-label': 'Dein Standort' }) });
      meMarker.setLngLat(ll).addTo(map);
      if (fly) map.flyTo({ center: ll, zoom: 17 });
      document.dispatchEvent(new CustomEvent('bj:position'));
      resolve(ll);
    }, (err) => {
      toast(err.code === 1 ? 'Standortzugriff wurde nicht erlaubt' : 'Standort konnte nicht bestimmt werden');
      resolve(null);
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  });
}
