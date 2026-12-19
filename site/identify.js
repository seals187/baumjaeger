// «Baum erkennen»: Fotos → Pl@ntNet (über den identify-Container) → Treffer → Artporträt.
// Der Browser spricht nur mit Baumjäger: kein Pl@ntNet-Schlüssel, keine Verbindung zu Wikipedia.
import {
  $, h, fill, fmt, S, deName, slug, link, ext, toast, dist, pass, treeIcon, showcaseTree, catchGenus,
} from './core.js';
import { catchAndNotify, locate, myPos } from './map.js';
import { photoStore, albumStore, shrinkImage } from './photos.js';
import { leafIcon } from './leaves.js';

const page = () => $('#page');
const CONSENT = 'baumjaeger.plantnet.ok';
const MAX_SHOTS = 3;
const NEAR_M = 50;
const ORGANS = [
  ['leaf', 'Blatt', 'Ein einzelnes Blatt füllt den Rahmen – gut so!'],
  ['bark', 'Rinde', 'Rinde auf Brusthöhe, nah und scharf.'],
  ['flower', 'Blüte', 'Eine Blüte oder ein Blütenstand von nahem.'],
  ['fruit', 'Frucht', 'Frucht oder Zapfen von nahem.'],
  ['habit', 'Ganzer Baum', 'Der ganze Baum, möglichst frei stehend.'],
];
const organLabel = (k) => ORGANS.find(([o]) => o === k)?.[1] || 'Foto';

/** Pl@ntNet-Gattung → Gattung im Berner Kataster (heutige Systematik vs. Kataster). */
const ALIAS = { Sophora: 'Styphnolobium', Aria: 'Sorbus', Torminalis: 'Sorbus', Chamaemespilus: 'Sorbus', Cormus: 'Sorbus', Hedlundia: 'Sorbus', Platycladus: 'Thuja', Callitropsis: 'Xanthocyparis' };
const SPECIES_ALIAS = { 'Cupressus nootkatensis': 'Xanthocyparis' };

const ID = { enabled: false, organ: 'leaf', shots: [], results: null, busy: false, saved: {} };

// ---------- Verfügbarkeit, Knopf, Einwilligung ----------
export async function initIdentify() {
  try {
    const r = await fetch('/api/identify/status', { cache: 'no-store' });
    ID.enabled = r.ok && (await r.json()).enabled === true;
  } catch { ID.enabled = false; }
  S.identify = ID.enabled;
  for (const el of document.querySelectorAll('[data-identify]')) el.hidden = !ID.enabled;
  for (const el of document.querySelectorAll('[data-identify-start]')) el.addEventListener('click', (e) => { e.preventDefault(); startIdentify(); });
  return ID.enabled;
}
const hasConsent = () => { try { return localStorage.getItem(CONSENT) === '1'; } catch { return false; } };
export const consentGiven = hasConsent;
export function revokeConsent() { try { localStorage.removeItem(CONSENT); } catch { /* egal */ } }

function askConsent() {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'consent', 'aria-labelledby': 'consent-h' });
    const done = (ok) => { if (ok) { try { localStorage.setItem(CONSENT, '1'); } catch { /* privater Modus: nur diesmal */ } } dlg.close(); dlg.remove(); resolve(ok); };
    fill(dlg,
      h('h2', { id: 'consent-h' }, 'Baum erkennen'),
      h('p', {}, 'Dein Foto wird zur Bestimmung an Pl@ntNet (Server in Europa) gesendet und dort nicht gespeichert. Standortdaten werden vorher entfernt.'),
      h('p', { class: 'muted small' }, 'Du kannst die Einwilligung unter «Über Baumjäger» widerrufen.'),
      h('div', { class: 'btnrow' },
        h('button', { type: 'button', class: 'btn primary', onclick: () => done(true) }, 'Einverstanden'),
        h('button', { type: 'button', class: 'btn', onclick: () => done(false) }, 'Abbrechen')));
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); done(false); });
    document.body.append(dlg);
    dlg.showModal();
  });
}
export async function startIdentify() {
  if (!ID.enabled) return;
  if (!hasConsent() && !(await askConsent())) return;
  try { localStorage.setItem('baumjaeger.identify.used', '1'); } catch { /* egal */ }
  document.body.classList.add('identify-used');
  location.hash = '#/erkennen';
}

// ---------- Router ----------
export async function renderIdentify(sub, arg) {
  if (!ID.enabled) {
    fill(page(), h('div', { class: 'card' }, h('h1', {}, 'Baum erkennen'), h('p', {}, 'Die Erkennung ist auf diesem Server nicht eingerichtet.'), link('#/karte', 'Zur Karte →')));
    return;
  }
  if (!hasConsent()) { fill(page()); if (await askConsent()) renderIdentify(sub, arg); else location.hash = '#/karte'; return; }
  if (sub === 'ergebnis' && ID.results) return renderResults();
  if (sub === 'art' && ID.results?.[Number(arg)]) return renderPortrait(Number(arg));
  if (sub) { location.replace('#/erkennen'); return; }
  renderCamera();
}

// ---------- Kamera ----------
function organIllustration(organ) {
  if (organ === 'leaf') return leafIcon('Acer', { size: 150 });
  if (organ === 'habit') { const s = treeIcon(); s.setAttribute('width', 150); s.setAttribute('height', 150); return s; }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('width', 150); svg.setAttribute('height', 150); svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = {
    bark: '<rect x="22" y="8" width="56" height="84" rx="8" fill="#7A6450"/><path d="M34 12v76M48 10v80M62 14v72" stroke="#5B4636" stroke-width="5" stroke-linecap="round"/><path d="M30 40l8 6M54 60l8 5M40 74l6 4" stroke="#9C8670" stroke-width="3" stroke-linecap="round"/>',
    flower: '<g fill="#F3E9F0" stroke="#E58FB0" stroke-width="2"><circle cx="50" cy="28" r="16"/><circle cx="72" cy="46" r="16"/><circle cx="64" cy="72" r="16"/><circle cx="36" cy="72" r="16"/><circle cx="28" cy="46" r="16"/></g><circle cx="50" cy="52" r="10" fill="#D9A520"/>',
    fruit: '<path d="M50 20c-4-10-14-12-20-10 8 2 14 6 16 14" fill="#4FB77A"/><circle cx="40" cy="58" r="20" fill="#A0522D"/><circle cx="62" cy="62" r="18" fill="#B8642F"/><path d="M48 24c-2 12-6 18-8 16M50 24c4 12 10 20 12 20" stroke="#5B4636" stroke-width="3" fill="none"/>',
  }[organ] || '';
  return svg;
}
function pickFiles(camera) {
  const input = h('input', { type: 'file', accept: 'image/*', hidden: true, ...(camera ? { capture: 'environment' } : { multiple: true }) });
  input.addEventListener('change', async () => {
    const files = [...input.files].slice(0, MAX_SHOTS - ID.shots.length);
    input.remove();
    for (const file of files) {
      try {
        // Neu zeichnen entfernt EXIF/GPS und verkleinert auf max. 1280 px.
        const blob = await shrinkImage(file, 1280, 0.85);
        ID.shots.push({ blob, url: URL.createObjectURL(blob), organ: ID.organ });
      } catch { toast('Dieses Bild kann nicht gelesen werden.'); }
    }
    renderCamera();
  });
  document.body.append(input);
  input.click();
}
function renderCamera(status = '') {
  const full = ID.shots.length >= MAX_SHOTS;
  const [, , tip] = ORGANS.find(([o]) => o === ID.organ);
  fill(page(), h('section', { class: 'identify cam', 'aria-labelledby': 'id-h' },
    h('div', { class: 'id-top' }, link('#/karte', 'Abbrechen', { class: 'id-back' }), h('h1', { id: 'id-h' }, 'Baum erkennen'), h('span')),
    h('div', { class: 'id-stage' },
      h('span', { class: 'corner tl' }), h('span', { class: 'corner tr' }), h('span', { class: 'corner bl' }), h('span', { class: 'corner br' }),
      organIllustration(ID.organ),
      h('p', { class: 'id-tip' }, tip)),
    h('p', { class: 'sr', id: 'organ-l' }, 'Was fotografierst du?'),
    h('div', { class: 'chips id-organs', role: 'group', 'aria-labelledby': 'organ-l' },
      ORGANS.map(([k, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(ID.organ === k), onclick: () => { ID.organ = k; renderCamera(); } }, label))),
    ID.shots.length ? h('ul', { class: 'id-shots', 'aria-label': 'Deine Fotos' }, ID.shots.map((s, i) => h('li', {},
      h('img', { src: s.url, alt: `Foto ${i + 1}: ${organLabel(s.organ)}` }), h('span', {}, organLabel(s.organ)),
      h('button', { type: 'button', class: 'id-del', 'aria-label': `Foto ${i + 1} entfernen`, onclick: () => { URL.revokeObjectURL(s.url); ID.shots.splice(i, 1); renderCamera(); } }, '✕')))) : null,
    h('div', { class: 'id-controls' },
      h('button', { type: 'button', class: 'btn id-side', disabled: full, onclick: () => pickFiles(false) }, 'Galerie'),
      h('button', { type: 'button', class: 'id-shutter', disabled: full, 'aria-label': `${organLabel(ID.organ)} fotografieren`, onclick: () => pickFiles(true) }),
      h('button', { type: 'button', class: 'btn primary id-side', disabled: !ID.shots.length || ID.busy, onclick: submit }, ID.busy ? 'Erkenne …' : `Erkennen${ID.shots.length ? ` (${ID.shots.length})` : ''}`)),
    h('p', { class: 'id-status', role: 'status', 'aria-live': 'polite' }, status),
    h('p', { class: 'muted small id-hint' }, full ? `Höchstens ${MAX_SHOTS} Fotos.` : 'Tipp: 2–3 Fotos (Blatt + Rinde) machen das Ergebnis genauer.'),
    plantnetCredit()));
}
async function submit() {
  if (!ID.shots.length || ID.busy) return;
  ID.busy = true; renderCamera('Erkenne den Baum …');
  const form = new FormData();
  ID.shots.forEach((s, i) => { form.append('images', s.blob, `foto${i + 1}.jpg`); form.append('organs', s.organ); });
  let msg = '';
  try {
    const r = await fetch('/api/identify', { method: 'POST', body: form });
    const data = await r.json().catch(() => ({}));
    if (r.ok && data.results?.length) {
      ID.results = data.results; ID.saved = {};
      ID.busy = false;
      location.hash = '#/erkennen/ergebnis';
      return;
    }
    msg = data.error || 'Die Erkennung hat nicht geklappt. Bitte versuche es nochmals.';
  } catch { msg = 'Keine Verbindung zum Server. Bitte versuche es nochmals.'; }
  ID.busy = false;
  renderCamera(msg);
}

// ---------- Treffer aufbereiten ----------
const words2 = (s) => (s || '').replace(/×/g, '').replace(/'.*?'/g, '').trim().toLowerCase().split(/\s+/).slice(0, 2).join(' ');
function bernGenus(r) {
  const g = SPECIES_ALIAS[r.name] || ALIAS[r.genus] || (r.genus || '').replace(/^×\s*/, '').trim();
  return S.count.has(g) ? g : null;
}
function info(r) {
  const g = bernGenus(r), m = g ? S.merk[g] : null;
  const leit = !!(m?.leitart && words2(r.name) === words2(m.leitart[0]));
  // Deutscher Name: Leitart aus unseren Merkmalen, sonst Wikipedia-Titel (einheitliche Schreibweise), sonst Pl@ntNet.
  const wt = r.wiki?.title && words2(r.wiki.title) !== words2(r.name) ? r.wiki.title : '';
  const de = (leit ? m.leitart[1] : '') || wt || r.common?.[0] || r.name;
  return { g, m, leit, de, pct: Math.round((r.score || 0) * 100) };
}
const tile = (label, value) => h('div', { class: 'card id-tile' }, h('p', { class: 'eyebrow' }, label), h('p', { class: 'id-tile-v' }, value));
function plantnetCredit() {
  return h('p', { class: 'plantnet' },
    h('span', {}, 'Erkennung: '),
    h('a', { href: 'https://my.plantnet.org/', target: '_blank', rel: 'noopener', 'aria-label': 'Pl@ntNet (öffnet my.plantnet.org)' },
      h('img', { class: 'pn-light', src: 'img/plantnet.svg', alt: '', width: 112, height: 18 }),
      h('img', { class: 'pn-dark', src: 'img/plantnet-white.svg', alt: '', width: 112, height: 18 }),
      h('span', { class: 'sr' }, 'Pl@ntNet')));
}

// ---------- Ergebnis ----------
function renderResults() {
  const res = ID.results, first = ID.shots[0];
  const best = info(res[0]);
  fill(page(), h('section', { class: 'identify', 'aria-labelledby': 'id-h' },
    h('div', { class: 'id-top' }, link('#/erkennen', '‹ Zurück', { class: 'id-back' }), h('h1', { id: 'id-h' }, 'Ergebnis'), h('span')),
    h('div', { class: 'id-you' },
      first ? h('img', { src: first.url, alt: 'Dein Foto' }) : null,
      h('div', {}, h('p', { class: 'muted' }, `Dein Foto${first ? ` · ${organLabel(first.organ)}` : ''}${ID.shots.length > 1 ? ` (+${ID.shots.length - 1})` : ''}`), h('p', { class: 'id-q' }, 'Das könnte es sein:'))),
    h('ol', { class: 'id-hits' }, res.map((r, i) => {
      const x = info(r);
      if (i === 0) {
        return h('li', { class: 'card id-hit best' },
          h('div', { class: 'id-hit-head' }, h('h2', {}, x.de), h('span', { class: 'id-pct' }, `${x.pct} %`)),
          h('p', { class: 'latin' }, r.name),
          h('div', { class: 'id-bar', role: 'img', 'aria-label': `Wahrscheinlichkeit ${x.pct} Prozent` }, h('span', { style: { width: `${Math.max(2, x.pct)}%` } })),
          x.leit && x.m.merkmale ? h('p', {}, `Merkmal: ${x.m.merkmale.slice(0, 2).map(([, t]) => t).join(' · ')}`) : null,
          link('#/erkennen/art/0', 'Artporträt öffnen', { class: 'btn primary big' }));
      }
      return h('li', {}, h('a', { class: 'card id-hit', href: `#/erkennen/art/${i}` },
        h('div', { class: 'id-hit-head' }, h('span', {}, h('b', {}, x.de), h('i', { class: 'latin' }, r.name)), h('span', { class: 'id-pct muted' }, `${x.pct} %`))));
    })),
    h('div', { class: `card id-note${best.pct < 30 ? ' warn' : ''}` },
      best.pct < 30 ? h('p', {}, h('b', {}, 'Unsicher – '), 'fotografiere zusätzlich Rinde oder Frucht.') : null,
      h('p', {}, 'Die Erkennung ist eine Schätzung.')),
    h('div', { class: 'btnrow' },
      h('button', { type: 'button', class: 'btn', onclick: () => { ID.shots.forEach((s) => URL.revokeObjectURL(s.url)); ID.shots = []; ID.results = null; location.hash = '#/erkennen'; } }, 'Neues Foto')),
    plantnetCredit()));
}

// ---------- Artporträt ----------
function nearestOf(g, pos) {
  let best = null, d = Infinity;
  for (const f of S.trees) if (f.properties.g === g) { const x = dist(f.geometry.coordinates, pos); if (x < d) { d = x; best = f; } }
  return best ? { f: best, d } : null;
}
function bernCard(g) {
  const n = S.count.get(g) || 0;
  const rank = S.genera.findIndex(([x]) => x === g) + 1;
  const box = h('div', { class: 'card id-bern' });
  const draw = () => {
    const near = myPos ? nearestOf(g, myPos) : null;
    const target = near?.f || showcaseTree(g);
    fill(box,
      h('p', { class: 'eyebrow green' }, 'In Bern'),
      h('p', {}, rank === 1 ? `${deName(g)} ist die häufigste Gattung im Berner Baumkataster: ` : `Im Berner Baumkataster: `,
        h('b', {}, `${fmt(n)} ${n === 1 ? 'Baum' : 'Bäume'}`), '.',
        near ? ` Der nächste steht ca. ${fmt(Math.max(10, Math.round(near.d / 10) * 10))} m von dir.` : ''),
      h('div', { class: 'btnrow' },
        target ? link(`#/karte/${target.id}`, 'Auf der Karte zeigen →') : null,
        !myPos ? h('button', { type: 'button', class: 'btn small', onclick: async () => { if (await locate({ fly: false })) draw(); } }, '📍 Entfernung zum nächsten') : null,
        link(`#/baumarten/${slug(g)}`, `Ganzer Steckbrief: ${deName(g)} →`)));
  };
  draw();
  return box;
}
function actionFor(r, x, i) {
  const el = h('div', { class: 'id-action' });
  const shot = ID.shots[0];
  const draw = () => {
    if (x.g) {
      if (pass[x.g]) { fill(el, h('p', { class: 'caught' }, `✓ ${deName(x.g)} erjagt am ${new Date(pass[x.g].d).toLocaleDateString('de-CH')}`)); return; }
      fill(el, h('button', { type: 'button', class: 'btn primary big', onclick: async () => {
        const near = myPos ? nearestOf(x.g, myPos) : null;
        if (near && near.d <= NEAR_M) catchAndNotify(near.f);
        else if (catchGenus(x.g)) { toast(`🎉 ${deName(x.g)} erjagt!`); document.dispatchEvent(new CustomEvent('bj:changed')); }
        if (shot) await photoStore.put(x.g, shot.blob).catch(() => {});
        draw();
      } }, '+ In den Pass eintragen'));
    } else if (ID.saved[i]) {
      fill(el, h('p', { class: 'caught' }, '✓ In deinem Album'), link('#/pass', 'Zum Album →'));
    } else {
      fill(el, h('button', { type: 'button', class: 'btn primary big', onclick: async () => {
        try {
          await albumStore.add({ name: r.name, de: x.de, family: r.family, genus: r.genus, score: r.score, d: Date.now(), blob: shot?.blob || null });
          ID.saved[i] = true; toast('📷 Im Album gespeichert'); draw();
        } catch { toast('Album konnte nicht gespeichert werden'); }
      } }, '+ In mein Album'));
    }
  };
  draw();
  return el;
}
function renderPortrait(i) {
  const r = ID.results[i], x = info(r);
  const st = x.g ? S.steck[x.g] || {} : {};
  const mehr = Object.fromEntries((x.m?.mehr || []).map(([label, titel]) => [label, titel]));
  const frucht = (x.m?.mehr || [])[1];
  const tiles = x.m ? [
    x.m.merkmale?.[0] ? tile('Blatt', x.m.merkmale[0][1]) : null,
    mehr['Blüte'] ? tile('Blüte', mehr['Blüte']) : null,
    frucht ? tile(frucht[0], frucht[1]) : null,
    st.hoehe ? tile('Höhe', st.hoehe) : null,
  ].filter(Boolean) : [];
  const w = r.wiki;
  fill(page(), h('article', { class: 'identify', 'aria-labelledby': 'id-name' },
    h('div', { class: 'id-top' }, link('#/erkennen/ergebnis', '‹ Ergebnis', { class: 'id-back' }), h('p', { class: 'id-top-t' }, 'Artporträt'), h('span')),
    h('p', { class: 'tags' }, h('span', { class: 'tag green' }, `Erkannt · ${x.pct} %`),
      h('span', { class: 'tag' }, x.g ? `In Bern: ${fmt(S.count.get(x.g) || 0)} Bäume` : 'Nicht im Berner Kataster')),
    h('h1', { id: 'id-name' }, x.de),
    h('p', { class: 'latin' }, [r.name, r.family].filter(Boolean).join(' · ')),
    tiles.length ? [
      !x.leit ? h('p', { class: 'leaf-note' }, `Die Merkmale beschreiben die Leitart ${x.m.leitart[1]} und können bei ${x.de} abweichen.`) : null,
      h('div', { class: 'id-tiles' }, tiles)] : null,
    st.wusstest ? h('section', { class: 'card cream' }, h('h2', {}, 'Wusstest du?'), st.wusstest.map((t) => h('p', {}, t))) : null,
    x.g ? bernCard(x.g) : null,
    w ? h('section', { class: 'card id-wiki' },
      h('p', { class: 'eyebrow' }, 'Aus Wikipedia'),
      h('p', {}, w.extract),
      w.url ? ext(w.url, 'Weiterlesen auf Wikipedia →') : null,
      h('p', { class: 'muted small' }, 'Text: Wikipedia, ', ext('https://creativecommons.org/licenses/by-sa/4.0/deed.de', 'CC BY-SA 4.0'), w.title ? ` · Artikel «${w.title}»` : ''))
      : h('section', { class: 'card id-wiki' }, h('p', { class: 'muted' }, 'Zu dieser Art gibt es keine Kurzbeschreibung. '),
        ext(`https://de.wikipedia.org/w/index.php?search=${encodeURIComponent(r.name)}`, 'Auf Wikipedia suchen →')),
    actionFor(r, x, i),
    h('p', { class: 'muted small' }, 'Die Erkennung ist eine Schätzung.', x.g ? ' Bern-Daten: Baumkataster Stadt Bern.' : ''),
    plantnetCredit()));
}
