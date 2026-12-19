// Kartenansichten: Karte, Jagd, Pollen-Radar. Jede rendert die Seitenleiste (#side) und Overlays über der Karte.
import {
  $, h, fill, fmt, fold, S, deName, genusLabel, plainArt, toast, isMobile, dist, arrow,
  CONIFERS, activeMission, missionTargets, mState, foundCount, isUnlocked, isDone, startMission, hint, inArea, badgeRow, caughtCount, treesOf,
} from './core.js';
import { map, setMode, fitTo, openPopup, closePopup, locate, myPos } from './map.js';

const side = () => $('#side');
const overlay = () => $('#overlay');
const bar = () => $('#bar');

// ======================= Karte =======================
const K = { type: 'all', sel: null };
function karteFilter() {
  const parts = [];
  if (K.type === 'rare') parts.push(['in', ['get', 'g'], ['literal', S.rare]]);
  else if (K.type !== 'all') parts.push(['==', ['get', 't'], Number(K.type)]);
  if (K.sel?.g) parts.push(['==', ['get', 'g'], K.sel.g]);
  if (K.sel?.a) parts.push(['==', ['get', 'a'], K.sel.a]);
  return parts.length ? ['all', ...parts] : null;
}
function karteMatches(f) {
  const p = f.properties;
  if (K.type === 'rare' && !S.rare.includes(p.g)) return false;
  if (!['all', 'rare'].includes(K.type) && p.t !== Number(K.type)) return false;
  if (K.sel?.g && p.g !== K.sel.g) return false;
  if (K.sel?.a && p.a !== K.sel.a) return false;
  return true;
}
function applyKarte() {
  setMode({ filter: karteFilter(), typeColors: ['1', '2', '3'].includes(K.type) });
  for (const b of document.querySelectorAll('#chips [data-type]')) b.setAttribute('aria-pressed', String(b.dataset.type === K.type));
  const af = $('#active-filter');
  if (af) {
    const label = K.sel?.a || (K.sel?.g && genusLabel(K.sel.g));
    fill(af, label ? h('button', { type: 'button', class: 'chip hl', 'aria-label': `Filter ${label} entfernen`, onclick: () => { K.sel = null; $('#q').value = ''; applyKarte(); } }, `${label} ✕`) : null);
  }
  const sel = $('#genus-sel');
  if (sel) sel.value = K.sel?.g || '';
  const n = S.trees.filter(karteMatches).length;
  $('#karte-count').textContent = K.type === 'all' && !K.sel ? '' : `${fmt(n)} Bäume`;
}
export function selectKarte(sel, { fit = true } = {}) {
  K.sel = sel;
  if (sel && K.type !== 'all') K.type = 'all';
  applyKarte();
  if (sel && fit) fitTo(S.trees.filter(karteMatches));
}

export function renderKarte() {
  fill(bar());
  fill(overlay());
  const chips = [['all', `Alle ${fmt(S.trees.length)}`], ['2', 'Laubbäume'], ['1', 'Nadelbäume'], ['3', 'Obstbäume'], ['rare', 'Seltene Gattungen']];
  fill(side(),
    h('div', { class: 'side-search' },
      h('label', { for: 'q', class: 'side-label' }, 'Baum oder Strasse suchen'),
      h('div', { class: 'combo' },
        h('input', { id: 'q', type: 'search', placeholder: 'z. B. Ginkgo, Bundesplatz', autocomplete: 'off', role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': 'suggest' }),
        h('ul', { id: 'suggest', role: 'listbox', 'aria-label': 'Vorschläge', hidden: true })),
      h('label', { for: 'genus-sel', class: 'side-label' }, 'Oder Baumart aus der Liste wählen'),
      h('select', { id: 'genus-sel', onchange: (e) => { $('#q').value = ''; selectKarte(e.target.value ? { g: e.target.value } : null, { fit: !!e.target.value }); } },
        h('option', { value: '' }, 'Alle Arten'),
        [['Laubbäume', false], ['Nadelbäume', true]].map(([label, nadel]) => h('optgroup', { label },
          S.genera.filter(([g]) => CONIFERS.has(g) === nadel).sort((a, b) => deName(a[0]).localeCompare(deName(b[0]), 'de'))
            .map(([g, n]) => h('option', { value: g }, `${deName(g)} · ${fmt(n)}`)))))),
    h('p', { class: 'side-label desk-only', id: 'chips-label' }, 'Anzeigen'),
    h('div', { class: 'chips', id: 'chips', role: 'group', 'aria-labelledby': 'chips-label' },
      chips.map(([t, label]) => h('button', { type: 'button', class: 'chip', 'data-type': t, 'aria-pressed': 'false', onclick: () => { K.type = t; applyKarte(); } }, label)),
      h('span', { id: 'active-filter' })),
    h('p', { class: 'count-line', id: 'karte-count', 'aria-live': 'polite' }),
    h('div', { class: 'desk-only' },
      h('p', { class: 'side-label' }, 'Häufigste Gattungen'),
      h('ul', { class: 'toplist' }, S.genera.slice(0, 5).map(([g, n]) => h('li', {},
        h('button', { type: 'button', onclick: () => selectKarte({ g }) }, h('span', {}, deName(g)), h('b', {}, fmt(n)))))),
      h('p', { class: 'side-foot' }, 'Bäume: Baumkataster Stadt Bern · Karte: swisstopo Light Base Map',
        S.meta ? h('br') : null, S.meta ? `Datenstand: ${new Date(S.meta.updated).toLocaleDateString('de-CH')}` : null)),
  );
  setupSearch();
  applyKarte();
}

// ---------- Suche: Bäume (lokal) und Adressen (swisstopo) ----------
let options = null;
function searchIndex() {
  if (options) return options;
  const arten = new Map();
  for (const f of S.trees) {
    const a = plainArt(f.properties.a);
    if (a) { const o = arten.get(a) || { a, g: f.properties.g, n: 0 }; o.n++; arten.set(a, o); }
  }
  options = [
    ...S.genera.map(([g, n]) => ({ g, n, label: deName(g), sub: g, key: fold(`${deName(g)} ${g}`) })),
    ...[...arten.values()].map((o) => ({ ...o, label: o.a, sub: deName(o.g), key: fold(o.a) })),
  ];
  return options;
}
let addrTimer, addrAbort;
async function addresses(q) {
  addrAbort?.abort(); addrAbort = new AbortController();
  const url = `https://api3.geo.admin.ch/rest/services/api/SearchServer?type=locations&origins=address&sr=4326&limit=12&searchText=${encodeURIComponent(`${q} Bern`)}`;
  try {
    const r = await fetch(url, { signal: addrAbort.signal });
    const j = await r.json();
    return (j.results || []).filter((x) => / 351 bern /.test(x.attrs.detail || '')).slice(0, 4)
      .map((x) => ({ place: true, label: x.attrs.label.replace(/<[^>]+>/g, ''), sub: 'Adresse', ll: [x.attrs.lon, x.attrs.lat] }));
  } catch { return []; }
}
function setupSearch() {
  const input = $('#q'), list = $('#suggest');
  let current = [], idx = -1;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); idx = -1; };
  const choose = (o) => {
    close(); input.value = o.label; input.blur();
    if (o.place) { map.flyTo({ center: o.ll, zoom: 17.5 }); return; }
    selectKarte(o.a ? { a: o.a } : { g: o.g });
  };
  const render = () => {
    fill(list, current.length ? current.map((o, i) => h('li', {
      id: `opt-${i}`, role: 'option', 'aria-selected': String(i === idx), class: o.place ? 'place' : null,
      onmousedown: (e) => { e.preventDefault(); choose(o); },
    }, h('span', {}, o.label, ' ', h('small', {}, o.sub)), o.n ? h('small', {}, fmt(o.n)) : null))
      : h('li', { role: 'option', 'aria-disabled': 'true' }, 'Nichts gefunden'));
    if (idx >= 0) input.setAttribute('aria-activedescendant', `opt-${idx}`);
    list.hidden = false; input.setAttribute('aria-expanded', 'true');
  };
  input.addEventListener('input', () => {
    const q = fold(input.value.trim());
    clearTimeout(addrTimer);
    if (q.length < 2) { close(); if (!input.value && K.sel) { K.sel = null; applyKarte(); } return; }
    const trees = searchIndex().filter((o) => o.key.includes(q))
      .sort((x, y) => (y.key.startsWith(q) - x.key.startsWith(q)) || (!!x.a - !!y.a) || (y.n - x.n)).slice(0, 6);
    current = trees; idx = -1; render();
    if (q.length >= 3) {
      addrTimer = setTimeout(async () => {
        const places = await addresses(input.value.trim());
        if (fold(input.value.trim()) !== q) return;
        current = [...trees, ...places]; render();
      }, 300);
    }
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!current.length) return;
      e.preventDefault(); idx = (idx + (e.key === 'ArrowDown' ? 1 : -1) + current.length) % current.length; render();
    } else if (e.key === 'Enter') { e.preventDefault(); if (current.length) choose(current[Math.max(idx, 0)]); }
    else if (e.key === 'Escape') close();
  });
  input.addEventListener('blur', () => setTimeout(close, 150));
}

// ======================= Jagd =======================
export function enterJagd() {
  const m = activeMission();
  setMode({ area: m });
  if (m) map.flyTo({ center: m.mitte, zoom: m.radius > 500 ? 14.5 : 16, duration: 700 });
}
function targetRows(m) {
  const st = mState(m.id);
  const open = missionTargets(m).filter((g) => !st.found[g]);
  const current = open.find((g) => g !== m.geheim) || open[0];
  return missionTargets(m).map((g, i) => {
    const secret = g === m.geheim, found = !!st.found[g];
    let right;
    if (found) right = h('span', { class: 'ok' }, 'gefunden');
    else if (secret) right = h('span', {}, 'selten');
    else if (g === current && myPos) {
      const near = treesOf(g).filter((f) => inArea(m, f)).sort((a, b) => dist(a.geometry.coordinates, myPos) - dist(b.geometry.coordinates, myPos))[0];
      right = near ? h('span', { class: 'go' }, `ca. ${Math.max(10, Math.round(dist(near.geometry.coordinates, myPos) / 10) * 10)} m ${arrow(myPos, near.geometry.coordinates)}`) : null;
    } else right = h('span', {}, hint(m, g));
    return h('li', { class: found ? 'found' : g === current ? 'current' : '' },
      h('span', { class: 'num', 'aria-hidden': 'true' }, found ? '✓' : String(i + 1)),
      h('span', { class: 'tname' }, secret && !found ? '??? Geheimbaum' : deName(g)),
      right);
  });
}
function missionCard(m) {
  const n = missionTargets(m).length;
  return h('div', { class: 'mission-card' },
    h('p', { class: 'eyebrow orange' }, 'Mission aktiv'),
    h('h2', {}, m.titel),
    h('p', { class: 'muted mobile-only' }, `Finde im markierten Gebiet diese ${n === 5 ? 'fünf' : n} Bäume:`),
    h('ol', { class: 'targets', 'aria-label': 'Ziele' }, targetRows(m)),
    h('div', { class: 'btnrow' },
      h('button', { type: 'button', class: 'btn primary big', onclick: standingHere }, 'Ich stehe vor dem Baum · Foto'),
      myPos ? null : h('button', { type: 'button', class: 'btn', onclick: () => locate({ fly: false }) }, '📍 Entfernungen anzeigen')),
    h('p', { class: 'muted desk-only' }, 'Tipp: Am Computer planen, unterwegs mit dem Handy jagen.'));
}
async function standingHere() {
  const pos = await locate({ fly: false });
  if (!pos) { toast('Tippe auf der Karte auf den Baum, vor dem du stehst.'); return; }
  const near = S.trees.filter((f) => f.properties.g && dist(f.geometry.coordinates, pos) < 35)
    .sort((a, b) => dist(a.geometry.coordinates, pos) - dist(b.geometry.coordinates, pos))[0];
  if (!near) { toast('Kein Stadtbaum in 35 m gefunden. Tippe den Baum auf der Karte an.'); map.flyTo({ center: pos, zoom: 18 }); return; }
  openPopup(near.id, { fly: true });
}
export function renderJagd() {
  fill(bar());
  const m = activeMission();
  fill(side(),
    h('p', { class: 'eyebrow' }, 'Missionen'),
    h('ul', { class: 'missions' }, S.missions.map((x) => {
      const locked = !isUnlocked(x), active = m?.id === x.id, done = isDone(x);
      const badge = locked ? '?' : done ? '✓' : active ? `${foundCount(x)}/${missionTargets(x).length}` : x.weg.replace('ca. ', '');
      const sub = locked ? `gesperrt · ab ${x.ab} Gattungen` : done ? `geschafft · ${x.abzeichen}${active ? ' · nochmals spielen' : ''}` : active ? `aktiv · ${missionTargets(x).length} Bäume · ${x.weg}` : x.kurz;
      return h('li', {}, h('button', {
        type: 'button', class: `mcard${active ? ' active' : ''}${locked ? ' locked' : ''}`, disabled: locked, 'aria-current': active ? 'true' : null,
        onclick: () => { startMission(x.id); renderJagd(); enterJagd(); if (isMobile()) document.body.classList.remove('sheet'); },
      }, h('span', { class: `mbadge${active ? ' orange' : done ? ' mint' : ''}` }, badge), h('span', {}, h('b', {}, x.titel), h('small', {}, sub))));
    })),
    h('div', { class: 'darkbox' }, h('p', {}, 'Deine Abzeichen'), badgeRow(undefined, { labels: false }), h('a', { href: '#/pass', class: 'light-link' }, `Pass: ${caughtCount()} von ${S.genera.length} Gattungen →`)),
  );
  fill(overlay(),
    m ? h('button', { type: 'button', class: 'mission-banner mobile-only', 'aria-label': 'Alle Missionen anzeigen', onclick: () => document.body.classList.toggle('sheet') },
      h('span', { class: 'mbadge orange', 'aria-hidden': 'true' }, m.titel[0]),
      h('span', {}, h('small', { class: 'eyebrow orange' }, 'Mission aktiv'), h('b', {}, m.titel)),
      h('b', { class: 'score' }, `${foundCount(m)}/${missionTargets(m).length}`)) : null,
    m ? missionCard(m) : h('div', { class: 'mission-card' }, h('h2', {}, 'Wähle eine Mission'),
      h('p', {}, 'Jede Mission führt in ein Gebiet von Bern. Finde dort die gesuchten Bäume und den Geheimbaum, um ein Abzeichen zu bekommen.'),
      h('button', { type: 'button', class: 'btn primary mobile-only', onclick: () => document.body.classList.add('sheet') }, 'Missionen zeigen')),
  );
  document.body.classList.toggle('sheet', isMobile() && !m && document.body.classList.contains('sheet'));
}
document.addEventListener('bj:position', () => { if (document.body.dataset.view === 'jagd') renderJagd(); if (document.body.dataset.view === 'pollen') renderRadar(); });

// ======================= Pollen-Radar =======================
const P = { g: null };
const pollenList = () => S.pollen?.genera || [];
const ALL = '*'; // «Alle»: alle Pollen-Gattungen zusammen
const pollenGenera = () => (P.g === ALL ? pollenList().map((p) => p.g) : [P.g]);
const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
function defaultPollen() {
  const m = new Date().getMonth() + 1;
  for (let k = 0; k < 12; k++) { const hit = pollenList().find((p) => p.bluete.includes(((m - 1 + k) % 12) + 1)); if (hit) return hit.g; }
  return pollenList()[0]?.g;
}
function calendar() {
  const list = [...pollenList()].sort((a, b) => Math.min(...a.bluete) - Math.min(...b.bluete) || Math.min(...a.haupt) - Math.min(...b.haupt));
  const last = Math.max(...list.flatMap((p) => p.bluete), 6);
  const months = MONTHS.slice(0, last);
  const now = new Date().getMonth();
  return h('table', { class: 'cal' },
    h('caption', {}, 'Blütezeit-Kalender (Richtwerte)'),
    h('thead', {}, h('tr', {}, h('th', {}, h('span', { class: 'sr' }, 'Gattung')), months.map((m, i) => h('th', { scope: 'col', class: i === now ? 'now' : null }, m)))),
    h('tbody', {}, list.map((p) => h('tr', {}, h('th', { scope: 'row' }, deName(p.g)), months.map((_, i) => {
      const k = p.haupt.includes(i + 1) ? 'h' : p.bluete.includes(i + 1) ? 'b' : '';
      return h('td', { class: k || null }, h('span', { 'aria-hidden': 'true' }), h('span', { class: 'sr' }, k === 'h' ? 'Hauptblüte' : k === 'b' ? 'Blüte möglich' : '–'));
    })))));
}
function radar() {
  const c = myPos || map.getCenter().toArray();
  const where = h('p', { class: 'eyebrow' }, myPos ? 'Um deinen Standort (500 m)' : 'Um die Kartenmitte (500 m)');
  const locBtn = myPos ? null : h('button', { type: 'button', class: 'btn dark big', onclick: () => locate() }, '📍 Meinen Standort verwenden');
  if (P.g === ALL) {
    // Die Dichte-Schwellen gelten pro Gattung; bei «Alle» stattdessen die Aufteilung nach Gattung.
    const near = new Map(pollenList().map((x) => [x.g, 0]));
    for (const f of S.trees) if (near.has(f.properties.g) && dist(f.geometry.coordinates, c) <= 500) near.set(f.properties.g, near.get(f.properties.g) + 1);
    const total = [...near.values()].reduce((a, b) => a + b, 0);
    return [where,
      h('div', { class: 'radar' }, h('span', {}, 'Pollenbäume in der Nähe'), h('strong', {}, fmt(total)), h('span', {}, `${pollenList().length} Gattungen zusammen`)),
      h('ul', { class: 'toplist' }, [...pollenList()].sort((a, b) => near.get(b.g) - near.get(a.g) || (S.count.get(b.g) || 0) - (S.count.get(a.g) || 0)).map((x) =>
        h('li', {}, h('button', { type: 'button', onclick: () => setPollen(x.g) }, h('span', {}, `${x.plural} in der Nähe`), h('b', {}, fmt(near.get(x.g))))))),
      locBtn];
  }
  const p = pollenList().find((x) => x.g === P.g);
  const near = treesOf(P.g).filter((f) => dist(f.geometry.coordinates, c) <= 500).length;
  const d = S.pollen.dichte;
  const dichte = near >= d.hoch ? 'hoch' : near >= d.mittel ? 'mittel' : 'niedrig';
  return [
    where,
    h('div', { class: 'radar' }, h('span', {}, `${p.plural} in der Nähe`), h('strong', {}, fmt(near)), h('span', {}, `Dichte: ${dichte}`)),
    h('ul', { class: 'toplist' }, [...pollenList()].sort((a, b) => (S.count.get(b.g) || 0) - (S.count.get(a.g) || 0)).map((x) =>
      h('li', {}, h('button', { type: 'button', onclick: () => setPollen(x.g) }, h('span', {}, x.g === P.g ? `${x.plural} in Bern gesamt` : x.plural), h('b', {}, fmt(S.count.get(x.g) || 0)))))),
    locBtn,
  ];
}
function renderRadar() { const el = $('#radar'); if (el) fill(el, radar()); }
function setPollen(g) {
  P.g = g;
  setMode({ filter: g === ALL ? ['in', ['get', 'g'], ['literal', pollenGenera()]] : ['==', ['get', 'g'], g], pollen: true });
  for (const b of document.querySelectorAll('#pollen-chips button')) b.setAttribute('aria-pressed', String(b.dataset.g === g));
  renderRadar();
}
export function renderPollen() {
  P.g ||= defaultPollen();
  fill(bar(),
    h('h1', {}, 'Pollen-Radar'), h('p', { class: 'desk-only' }, 'Wo stehen die Bäume, auf die du reagierst?'),
    h('div', { class: 'chips', id: 'pollen-chips', role: 'group', 'aria-label': 'Gattung wählen' },
      h('button', { type: 'button', class: 'chip orange', 'data-g': ALL, 'aria-pressed': 'false', onclick: () => setPollen(ALL) }, 'Alle'),
      pollenList().map((p) => h('button', { type: 'button', class: 'chip orange', 'data-g': p.g, 'aria-pressed': 'false', onclick: () => setPollen(p.g) }, deName(p.g)))));
  fill(side(),
    h('div', { id: 'radar' }),
    h('details', { class: 'mobile-only cal-wrap' }, h('summary', {}, 'Blütezeit-Kalender'), calendar()),
    h('p', { class: 'side-foot' }, 'Zeigt Standorte städtischer Bäume, keine gemessene Pollenbelastung. Bäume: Baumkataster Stadt Bern · Karte © swisstopo.'));
  fill(overlay(), h('div', { class: 'cal-card desk-only' }, calendar()));
  setPollen(P.g);
}
let moveTimer;
export function onMapMove() {
  if (document.body.dataset.view !== 'pollen' || myPos) return;
  clearTimeout(moveTimer); moveTimer = setTimeout(renderRadar, 150);
}
export { closePopup };
