// Baumjäger – alle Stadtbäume von Bern auf der swisstopo-Karte. Kein Framework, kein Build.
// MapLibre GL JS liegt unter vendor/ und ist als globales `maplibregl` geladen.
import {
  $, h, fill, fmt, S, deName, setup, toast, genusFromSlug, isMobile, badgeRow, kataster, baumPass,
  THEMES, themePref, setTheme, themeIcon, themeLabel,
} from './core.js';
import { initMap, addLayers, map, openPopup, closePopup, setAerial, locate, resize } from './map.js';
import { renderKarte, renderJagd, enterJagd, renderPollen, onMapMove } from './views.js';
import { renderSteckbrief, renderBaumarten, renderPass, renderGeschichten, renderArtikel, renderArbeitsblatt, renderMehr, renderUeber } from './pages.js';
import { photoStore, shrinkImage } from './photos.js';
import { initIdentify, renderIdentify } from './identify.js';

let mapReady;
const SECTION = { karte: 'karte', jagd: 'jagd', pollen: 'pollen', baumarten: 'baumarten', baum: 'baumarten', geschichten: 'geschichten', arbeitsblatt: 'geschichten', pass: 'pass', mehr: 'mehr', ueber: 'mehr', erkennen: 'erkennen' };
const TAB = { karte: 'karte', jagd: 'jagd', pass: 'pass', erkennen: 'karte' };

function updateThemeButton() {
  const b = $('#btn-theme'), p = themePref();
  fill(b, themeIcon(p));
  b.setAttribute('aria-label', `Darstellung: ${themeLabel(p)} (wechseln)`);
  b.title = `Darstellung: ${themeLabel(p)}`;
}
function cycleTheme() {
  const keys = THEMES.map(([k]) => k);
  setTheme(keys[(keys.indexOf(themePref()) + 1) % keys.length]);
}

function updateHeader() {
  $('#passcount').textContent = `${baumPass.count()}/${kataster.genera.length}`;
}

/** Ansicht umschalten: 'karte' | 'jagd' | 'pollen' (mit Karte) oder 'page' (Dokumentseite). */
function show(view, section) {
  const prev = document.body.dataset.view;
  document.body.dataset.view = view;
  document.body.classList.remove('sheet');
  for (const a of document.querySelectorAll('.mainnav a')) a.toggleAttribute('aria-current', a.dataset.s === section);
  const tab = TAB[section] || 'mehr';
  for (const a of document.querySelectorAll('.tabbar a')) a.toggleAttribute('aria-current', a.dataset.s === tab);
  $('#passlink').toggleAttribute('aria-current', section === 'pass');
  $('#page').hidden = view !== 'page';
  $('#shell').hidden = view === 'page';
  if (view !== 'page') { $('#popup').hidden = true; if (prev === 'page' || !prev) requestAnimationFrame(resize); }
  else window.scrollTo(0, 0);
}

async function route() {
  const [, a = 'karte', b] = (location.hash || '#/karte').split('/');
  const section = SECTION[a] || 'karte';
  try {
    if (a === 'jagd' || a === 'pollen' || !SECTION[a] || a === 'karte') {
      show(a === 'jagd' || a === 'pollen' ? a : 'karte', section);
      await mapReady;
      closePopup();
      if (a === 'jagd') { renderJagd(); enterJagd(); }
      else if (a === 'pollen') renderPollen();
      else { renderKarte(); if (b) openPopup(Number(b), { fly: true }); }
      return;
    }
    show('page', section);
    if (a === 'baum') { const f = kataster.get(Number(b)); if (f?.properties.g) renderSteckbrief(f.properties.g, f.id); else location.hash = '#/baumarten'; }
    else if (a === 'baumarten') { const g = b && genusFromSlug(b); if (g) renderSteckbrief(g); else renderBaumarten(); }
    else if (a === 'geschichten') { if (b) renderArtikel(b); else renderGeschichten(); }
    else if (a === 'arbeitsblatt') renderArbeitsblatt();
    else if (a === 'pass') await renderPass();
    else if (a === 'mehr') renderMehr();
    else if (a === 'ueber') renderUeber();
    else if (a === 'erkennen') { await renderIdentify(b, location.hash.split('/')[3]); }
    const h1 = $('#page h1'); if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
  } catch (e) { console.error(e); }
}

// ---------- Änderungen am Baum-Pass ----------
/** Eine Stelle für alle Rückmeldungen, egal ob von Infokarte, Steckbrief, Erkennung oder Pass-Seite. */
function onPassChange(c) {
  updateHeader();
  if (c.type === 'erjagt') {
    const g = c.gattung;
    if (c.done) showDone(c.mission);
    else if (c.mission) toast(`✓ ${deName(g)} gefunden! ${baumPass.foundCount(c.mission)} von ${baumPass.targets(c.mission).length}`);
    else if (c.neu) toast(`🎉 ${deName(g)} erjagt! ${baumPass.count()} von ${kataster.genera.length}`);
    if (document.body.dataset.view === 'jagd') renderJagd();
  }
  if ((c.type === 'foto' || c.type === 'reset') && location.hash.startsWith('#/pass')) renderPass();
}

function showDone(m) {
  const neu = baumPass.newIn(m).length, total = baumPass.targets(m).length;
  const secret = m.geheim, n = kataster.count(secret);
  const dlg = $('#done');
  const close = () => dlg.close();
  fill(dlg, h('div', { class: 'done' },
    h('p', { class: 'eyebrow' }, 'Mission geschafft'),
    h('h2', {}, m.titel),
    h('div', { class: 'big-medal', 'aria-hidden': 'true' }, h('span', {}, m.abzeichen)),
    h('p', {}, `${total} von ${total} Bäumen gefunden · Geheimbaum: `, h('b', { class: 'gold' }, deName(secret)), h('br'),
      n <= 2 ? `Davon gibt es in der Stadt Bern nur ${n}.` : `Davon gibt es in der Stadt Bern nur ${fmt(n)}.`),
    h('ul', { class: 'done-stats' },
      h('li', {}, h('b', {}, `+${total}`), h('span', {}, 'Bäume')),
      h('li', {}, h('b', {}, `+${neu}`), h('span', {}, neu === 1 ? 'neue Gattung' : 'neue Gattungen')),
      h('li', {}, h('b', {}, m.weg.replace('ca. ', '')), h('span', {}, 'Rundgang'))),
    h('div', { class: 'darkbox' }, h('p', {}, 'Deine Abzeichen'), badgeRow()),
    h('div', { class: 'btnrow' },
      h('button', { type: 'button', class: 'btn outline-light', onclick: () => share(m) }, 'Teilen'),
      h('button', { type: 'button', class: 'btn mint', onclick: () => { close(); baumPass.stop(); if (location.hash === '#/jagd') renderJagd(); else location.hash = '#/jagd'; } }, 'Nächste Mission'))));
  dlg.showModal();
}
async function share(m) {
  const text = `Ich habe die Mission «${m.titel}» bei Baumjäger geschafft und das Abzeichen «${m.abzeichen}» bekommen! 🌳`;
  const url = location.origin + '/';
  try {
    if (navigator.share) await navigator.share({ title: 'Baumjäger', text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); toast('Text kopiert'); }
  } catch { /* abgebrochen */ }
}

// ---------- Beweisfotos ----------
let photoTarget = null;
document.addEventListener('bj:photo', (e) => { photoTarget = e.detail; const i = $('#photo-input'); i.value = ''; i.click(); });
async function onPhotoChosen() {
  const file = $('#photo-input').files[0], g = photoTarget; photoTarget = null;
  if (!file || !g) return;
  try {
    const blob = await shrinkImage(file, 1200);
    await baumPass.savePhoto(g, blob);
    toast('📷 Beweisfoto gespeichert');
  } catch (err) { console.error(err); toast('Foto konnte nicht gespeichert werden'); }
}

// ---------- Start ----------
async function getJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

async function main() {
  const mapLoaded = initMap();
  const [trees, names, photos, pollen, meta, steck, missions, stories, merk, leafPhotos] = await Promise.all([
    getJSON('data/trees.geojson').catch(() => null),
    getJSON('data/names.json'), getJSON('data/photos.json').catch(() => ({})), getJSON('data/pollen.json'),
    getJSON('data/meta.json').catch(() => null), getJSON('data/steckbriefe.json'), getJSON('data/missions.json'), getJSON('data/geschichten.json'),
    getJSON('data/merkmale.json').catch(() => ({})), getJSON('data/blattfotos.json').catch(() => ({})),
  ]);
  if (!trees) { fill($('#page'), h('div', { class: 'card' }, h('h1', {}, 'Die Baumdaten werden gerade geholt'), h('p', {}, 'Bitte in einer Minute neu laden.'))); $('#page').hidden = false; $('#shell').hidden = true; return; }
  Object.assign(S, { names, photos, pollen, meta, steck, merk, leafPhotos, stories });
  setup({ trees, missions: missions.missions, photos: photoStore });
  baumPass.onChange(onPassChange);
  updateHeader();

  // Karte ist erst «bereit», wenn auch die Baum-Layer da sind.
  mapReady = mapLoaded.then(() => {
    addLayers(trees);
    $('#btn-aerial').addEventListener('click', () => setAerial($('#btn-aerial').getAttribute('aria-pressed') !== 'true'));
    try { if (localStorage.getItem('baumjaeger.aerial') === '1') setAerial(true); } catch { /* egal */ }
    map.on('moveend', onMapMove);
  });

  updateThemeButton();
  $('#btn-theme').addEventListener('click', cycleTheme);
  document.addEventListener('bj:theme', () => { updateThemeButton(); if (location.hash === '#/mehr') renderMehr(); });
  $('#photo-input').addEventListener('change', onPhotoChosen);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#popup').hidden) closePopup(); });
  $('#btn-locate').addEventListener('click', () => locate());
  window.addEventListener('hashchange', route);
  try { if (localStorage.getItem('baumjaeger.identify.used') === '1') document.body.classList.add('identify-used'); } catch { /* egal */ }
  await initIdentify();

  await route();
  await mapReady;
  window.baumjaeger = { map, state: S, kataster, baumPass, missionById: baumPass.mission }; // für Tests und Neugierige
  document.body.dataset.ready = '1';
}

main().catch((e) => { console.error(e); toast('Da ist etwas schiefgelaufen. Bitte Seite neu laden.'); });
