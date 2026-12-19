// Dokumentseiten (ohne Karte): Steckbrief, Baumarten, Pass, Geschichten, Artikel, Arbeitsblatt, Mehr, Über.
import {
  $, h, fill, fmt, fmtDate, fold, S, deName, yearText, quartier, plainArt, slug, photoFigure, aerial, treeIcon, ext, link,
  pass, caughtCount, badges, badgeRow, kuriositaeten, topQuartier, showcaseTree, treesOf, RARE_LIMIT, TYPES, toast, resetAll, dist, CONIFERS,
  THEMES, themePref, setTheme,
} from './core.js';
import { renderCatch } from './map.js';
import { photoStore, albumStore } from './photos.js';
import { consentGiven, revokeConsent, startIdentify } from './identify.js';
import { leafIcon } from './leaves.js';

const page = () => $('#page');
const card = (cls, ...kids) => h('section', { class: `card ${cls}` }, ...kids);
const stat = (label, value, color) => card('stat', h('p', { class: 'eyebrow' }, label), h('p', { class: 'value', style: color ? { color } : null }, value));

// ======================= Steckbrief =======================
export function renderSteckbrief(g, treeId) {
  const st = S.steck[g] || {};
  const tree = treeId != null ? S.byId.get(treeId) : null;
  const shown = tree || showcaseTree(g);
  const n = S.count.get(g) || 0;
  const de = deName(g);
  const tags = [n < RARE_LIMIT ? h('span', { class: 'tag green' }, 'selten') : null, ...(st.tags || []).map((t) => h('span', { class: 'tag gold' }, t))];
  const intro = `${tree ? `Dieser Baum ist einer von ${fmt(n)} ${n === 1 ? 'Baum' : 'Bäumen'} dieser Gattung` : n === 1 ? 'Nur ein Baum dieser Gattung steht' : `${fmt(n)} Bäume dieser Gattung stehen`} in der Stadt Bern.${st.intro ? ` ${st.intro}` : ''}`;
  const catchEl = h('div', { class: 'catch' });
  const top2 = S.genera.filter(([x]) => x !== g).slice(0, 2).reverse();
  const bars = [[g, n], ...top2];
  const max = Math.max(...bars.map(([, v]) => v));
  const q = topQuartier(g);
  const kurios = kuriositaeten(g);
  if (q && !kurios.length) kurios.push(`Die meisten ${de}-Bäume stehen im Quartier ${q[0]} (${fmt(q[1])}).`);
  fill(page(),
    h('nav', { class: 'crumbs', 'aria-label': 'Brotkrümel' }, link('#/baumarten', 'Baumarten'), ' › ',
      tree ? link(`#/baumarten/${slug(g)}`, de) : h('span', { 'aria-current': 'page' }, de),
      tree ? [' › ', h('span', { 'aria-current': 'page' }, `Baum Nr. ${tree.properties.n ?? '–'}, ${quartier(tree)}`)] : null),
    h('div', { class: 'grid hero-grid' },
      card('hero',
        h('div', { class: 'hero-img' }, photoFigure(g, { cls: 'square' })),
        h('div', { class: 'hero-text' },
          tags.some(Boolean) ? h('p', { class: 'tags' }, tags) : null,
          h('h1', {}, de, leafIcon(g, { size: 44 })),
          h('p', { class: 'latin' }, [st.art || g, st.beiname].filter(Boolean).join(' · ')),
          h('p', {}, intro),
          catchEl)),
      shown ? card('aerial-card',
        aerial(shown.geometry.coordinates, { label: `Luftbild um Baum Nr. ${shown.properties.n}` }),
        h('p', { class: 'cap' }, h('span', {}, tree ? 'Dieser Baum von oben · Luftbild' : `Vorzeigebaum: Nr. ${shown.properties.n}, ${quartier(shown)}, gepflanzt ${yearText(shown.properties.y)}`), h('span', {}, '© swisstopo')),
        h('p', { class: 'cap' }, link(`#/karte/${shown.id}`, 'Auf der Karte zeigen →'))) : null),
    h('div', { class: 'grid stats4' },
      st.herkunft ? stat('Herkunft', st.herkunft) : stat('In Bern', fmt(n)),
      st.hoehe ? stat('Wuchshöhe', st.hoehe) : stat('Typ', TYPES[shown?.properties.t ?? 0]),
      stat(tree ? 'Gepflanzt' : 'Vorzeigebaum gepflanzt', shown ? yearText(shown.properties.y) : '–'),
      st.herbst ? stat('Herbstfarbe', st.herbst[0], st.herbst[1]) : stat('Meiste im Quartier', q ? q[0] : '–')),
    blattUndMerkmale(g, tree),
    h('div', { class: 'grid two' },
      card('cream', h('h2', {}, 'Wusstest du?'), (st.wusstest || [`In Bern stehen ${fmt(n)} Bäume dieser Gattung${q ? `, die meisten im Quartier ${q[0]}` : ''}.`]).map((t) => h('p', {}, t))),
      card('blue', h('h2', {}, 'Kurios im Kataster'), kurios.map((t) => h('p', {}, t)))),
    h('div', { class: 'grid two' },
      card('', h('h2', {}, `${de} in Bern`),
        h('div', { class: 'bars' }, bars.map(([x, v], i) => h('div', { class: 'barcol' },
          h('span', { class: `bar ${i === 0 ? 'gold' : ''}`, style: { height: `${Math.max(4, (v / max) * 100)}%` } }),
          h('span', {}, `${deName(x)} · ${fmt(v)}`)))),
        h('p', { class: 'muted small' }, 'Balkenhöhe proportional zur Anzahl · Quelle: Baumkataster Stadt Bern')),
      card('', h('h2', {}, 'Zum Weiterlesen'), books())),
    h('p', { class: 'foot' }, 'Bilder: Wikimedia Commons (siehe Bildnachweis) · Luftbild © swisstopo · Daten: Baumkataster Stadt Bern'),
  );
  if (shown) renderCatch(catchEl, shown, { big: true });
}
/** Ist die Kataster-Art eines Baums die Leitart der Gattung? Ohne Art oder bei "*" gilt ja. */
function isLeitart(art, kataster = ['*']) {
  const a = plainArt(art);
  return !a || kataster.includes('*') || kataster.some((k) => a.startsWith(k));
}
/** Abschnitt «Blatt & Merkmale»: Blattfoto der Leitart, Merkmal-Kacheln, Durchs Jahr, Blüte/Frucht/Rinde/Wuchs, Verwechslung, Quiz. */
function blattUndMerkmale(g, tree) {
  const m = S.merk[g], foto = S.leafPhotos[g];
  if (!m?.leitart || (!foto && !m.merkmale && !m.jahr && !m.mehr)) return null;
  const [la, deArt, kataster] = m.leitart;
  const art = plainArt(tree?.properties.a);
  const abweichend = tree && !isLeitart(art, kataster);
  const v = m.verwechseln;
  const andere = v && (v.mit ? deName(v.mit) : v.name);
  const anzahl = v?.mit ? S.count.get(v.mit) || 0 : 0;
  return h('section', { class: 'leafsec', 'aria-labelledby': 'leafsec-h' },
    h('h2', { id: 'leafsec-h' }, 'Blatt & Merkmale', h('span', { class: 'muted' }, `${deArt} · ${la}`)),
    abweichend ? h('p', { class: 'leaf-note' }, `Dieser Baum ist laut Kataster: ${art}. Die Merkmale beschreiben die Leitart ${deArt} und können abweichen.`) : null,
    foto || m.merkmale ? h('div', { class: `leaf-grid ${!m.merkmale ? 'solo' : !foto ? 'tiles' : ''}` },
      foto ? card('leaf-photo',
        h('figure', {},
          h('img', { src: foto.file, alt: `Blatt: ${deArt}`, loading: 'lazy', decoding: 'async', width: foto.w, height: foto.h }),
          h('figcaption', {}, `${deArt} · Foto: `, ext(foto.source, foto.author), ', ', foto.licenseUrl ? ext(foto.licenseUrl, foto.license) : foto.license, ', Wikimedia Commons'))) : null,
      m.merkmale ? h('div', { class: 'mtiles' }, m.merkmale.map(([label, titel, text]) => card('mtile',
        h('p', { class: 'eyebrow' }, label), h('h3', {}, titel), h('p', {}, text)))) : null) : null,
    m.jahr ? durchsJahr(m.jahr) : null,
    m.mehr ? h('div', { class: 'mtiles four' }, m.mehr.map(([label, titel, text]) => card('mtile',
      h('p', { class: 'eyebrow' }, label), h('h3', {}, titel), h('p', {}, text)))) : null,
    v ? card('confuse',
      h('div', {}, h('p', { class: 'eyebrow orange' }, 'Nicht verwechseln'), h('h3', {}, deName(g)), h('p', {}, v.hier)),
      h('span', { class: 'neq', 'aria-label': 'ist nicht' }, '≠'),
      h('div', {}, h('h3', {}, v.mit ? link(`#/baumarten/${slug(v.mit)}`, andere) : andere),
        h('p', {}, v.dort, anzahl ? ` · In Bern ${fmt(anzahl)} ${anzahl === 1 ? 'Baum' : 'Bäume'}.` : ''))) : null,
    foto ? blattQuiz(g) : null);
}

// ---------- Durchs Jahr ----------
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
/** Monatsangabe der Daten in Position 0–12: «4» = Anfang April, «4.5» = Mitte April; als Ende: «6» = Ende Juni, «9.5» = Mitte September. */
const startPos = (v) => v - 1;
const endPos = (v) => (Number.isInteger(v) ? v : v - 1);
const monatText = (v, ende) => `${Number.isInteger(v) ? (ende ? 'Ende' : 'Anfang') : 'Mitte'} ${MONATE[Math.ceil(v) - 1]}`;
function durchsJahr(rows) {
  const now = new Date();
  const heute = now.getMonth() + (now.getDate() - 1) / 31;
  const seg = (a, b, typ) => h('span', { class: `yb ${typ}`, style: { left: `${(a / 12) * 100}%`, width: `${((b - a) / 12) * 100}%` } });
  return card('year',
    h('p', { class: 'eyebrow' }, 'Durchs Jahr'),
    h('div', { class: 'ygrid' },
      h('span', { class: 'ylabel', 'aria-hidden': 'true' }),
      h('div', { class: 'ymonths', 'aria-hidden': 'true' }, MONATE.map((x) => h('span', {}, x.slice(0, 3)))),
      rows.map(([label, von, bis, typ]) => {
        const a = startPos(von), b = endPos(bis);
        return [
          h('span', { class: 'ylabel' }, label, h('span', { class: 'sr' }, `: ${monatText(von)} bis ${monatText(bis, true)}`)),
          h('div', { class: 'ytrack', 'aria-hidden': 'true' },
            b > a ? seg(a, b, typ) : [seg(a, 12, typ), seg(0, b, typ)],
            h('span', { class: 'ynow', style: { left: `${(heute / 12) * 100}%` } })),
        ];
      })),
    h('p', { class: 'muted small' }, 'Richtwerte für das Mittelland; je nach Jahr und Standort einige Wochen früher oder später. Die senkrechte Linie zeigt heute.'));
}

// ---------- Bestimmungs-Quiz ----------
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Drei Gattungen mit Blattfoto: diese, ihre Verwechslung und eine häufige vom selben Typ (Laub/Nadel). */
function quizChoices(g) {
  const ok = (x) => x && x !== g && S.leafPhotos[x] && S.count.get(x);
  const partner = S.merk[g]?.verwechseln?.mit;
  const same = (x) => CONIFERS.has(x) === CONIFERS.has(g);
  const pool = S.genera.slice(0, 40).map(([x]) => x).filter((x) => ok(x) && x !== partner && same(x));
  const others = shuffle(pool).slice(0, ok(partner) ? 1 : 2);
  return shuffle([g, ...(ok(partner) ? [partner] : []), ...others]);
}
function blattQuiz(g) {
  const box = card('quiz');
  if (quizChoices(g).length < 3) return null;
  let score = 0, rounds = 0, last = null;
  const round = () => {
    const choices = quizChoices(g);
    let target; do { target = choices[Math.floor(Math.random() * 3)]; } while (target === last && choices.length > 1);
    last = target;
    const foto = S.leafPhotos[target];
    const feedback = h('p', { class: 'quiz-fb', 'aria-live': 'polite' });
    const buttons = choices.map((x) => h('button', {
      type: 'button', class: 'chip', 'data-g': x,
      onclick: () => {
        rounds++;
        const right = x === target;
        if (right) score++;
        for (const b of buttons) {
          b.disabled = true;
          if (b.dataset.g === target) b.classList.add('right'); else if (b === buttonOf(x)) b.classList.add('wrong');
        }
        fill(feedback, right ? '✓ Richtig! ' : `✗ Das ist ${deName(target)}. `,
          target !== g ? link(`#/baumarten/${slug(target)}`, `Steckbrief ${deName(target)} →`) : null,
          h('span', { class: 'muted' }, ` · ${score} von ${rounds} richtig`));
        next.hidden = false; next.focus();
      },
    }, deName(x)));
    const buttonOf = (x) => buttons.find((b) => b.dataset.g === x);
    const next = h('button', { type: 'button', class: 'btn small', hidden: true, onclick: round }, 'Nächstes Blatt');
    fill(box,
      h('div', { class: 'quiz-img' }, h('img', { src: foto.file, alt: 'Blatt, das du bestimmen sollst', loading: 'lazy', decoding: 'async', width: foto.w, height: foto.h })),
      h('div', {},
        h('p', { class: 'eyebrow' }, 'Bestimmungs-Quiz'),
        h('h3', {}, 'Welcher Baum hat dieses Blatt?'),
        h('div', { class: 'chips', role: 'group', 'aria-label': 'Antworten' }, buttons),
        feedback, next));
  };
  round();
  return box;
}
function books() {
  return h('ul', { class: 'books' }, (S.stories?.lesetipps || []).map((b) => h('li', {},
    h('span', { class: 'cover', style: { background: b.farbe }, 'aria-hidden': 'true' }), h('span', {}, h('b', {}, b.titel), h('small', {}, b.info)))));
}

// ======================= Baumarten =======================
const BA = { q: '', sort: 'n' };
export function renderBaumarten() {
  const grid = h('ul', { class: 'species' });
  const draw = () => {
    const q = fold(BA.q);
    const list = S.genera.filter(([g]) => !q || fold(`${deName(g)} ${g}`).includes(q))
      .sort((a, b) => (BA.sort === 'n' ? b[1] - a[1] : deName(a[0]).localeCompare(deName(b[0]), 'de')));
    fill(grid, list.length ? list.map(([g, n]) => h('li', {}, h('a', { href: `#/baumarten/${slug(g)}`, class: 'species-card' },
      photoFigure(g, { cls: 'square', caption: false }),
      h('span', { class: 'meta' }, h('b', {}, deName(g), leafIcon(g, { size: 22 })), h('i', {}, g), h('span', {}, `${fmt(n)} in Bern`),
        h('span', { class: 'tags' }, pass[g] ? h('span', { class: 'tag green' }, '✓ erjagt') : null, n < RARE_LIMIT ? h('span', { class: 'tag gold' }, 'selten') : null)))))
      : h('li', {}, 'Keine Gattung gefunden.'));
  };
  fill(page(),
    h('div', { class: 'page-head' }, h('h1', {}, 'Baumarten'),
      h('p', {}, `${S.genera.length} Baumgattungen wachsen in den Strassen und Parks von Bern. Wie viele kennst du schon?`)),
    h('div', { class: 'toolbar' },
      h('label', { class: 'sr', for: 'ba-q' }, 'Gattung suchen'),
      h('input', { id: 'ba-q', type: 'search', placeholder: 'Gattung suchen, z. B. Eiche', value: BA.q, oninput: (e) => { BA.q = e.target.value; draw(); } }),
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Sortierung' },
        [['n', 'Häufigste zuerst'], ['abc', 'A–Z']].map(([k, label]) => h('button', {
          type: 'button', class: 'chip', 'aria-pressed': String(BA.sort === k),
          onclick: (e) => { BA.sort = k; e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); draw(); },
        }, label)))),
    grid);
  draw();
}

// ======================= Pass =======================
let urls = [];
export async function renderPass() {
  const N = S.genera.length;
  const caught = Object.entries(pass).sort((a, b) => b[1].d - a[1].d);
  let own = new Set();
  try { own = new Set(await photoStore.keys()); } catch { /* IndexedDB nicht verfügbar */ }
  urls.forEach(URL.revokeObjectURL); urls = [];
  const cards = await Promise.all(caught.map(async ([g, e]) => {
    let fig;
    if (own.has(g)) {
      const blob = await photoStore.get(g).catch(() => null);
      if (blob) { const u = URL.createObjectURL(blob); urls.push(u); fig = h('figure', { class: 'photo square' }, h('img', { src: u, alt: `Dein Beweisfoto: ${deName(g)}` }), h('figcaption', {}, 'Dein Foto')); }
    }
    fig ||= photoFigure(g, { cls: 'square' });
    const tree = S.byId.get(e.id);
    return h('li', { class: 'pass-card' }, fig, h('div', { class: 'meta' },
      h('b', {}, deName(g)), h('span', { class: 'muted' }, `${g} · ${fmtDate(e.d)}`),
      h('div', { class: 'btnrow' },
        link(tree ? `#/baum/${tree.id}` : `#/baumarten/${slug(g)}`, 'Steckbrief', { class: 'btn small' }),
        h('button', { type: 'button', class: 'btn small', onclick: () => document.dispatchEvent(new CustomEvent('bj:photo', { detail: g })), 'aria-label': `Beweisfoto für ${deName(g)} ${own.has(g) ? 'ersetzen' : 'aufnehmen'}` }, own.has(g) ? 'Foto ersetzen' : '📷 Foto'),
        own.has(g) ? h('button', { type: 'button', class: 'btn small danger', 'aria-label': `Beweisfoto ${deName(g)} löschen`, onclick: async () => { await photoStore.del(g); toast('Foto gelöscht'); renderPass(); } }, 'Foto löschen') : null)));
  }));
  let album = [];
  try { album = (await albumStore.all()).sort((a, b) => b.d - a.d); } catch { /* IndexedDB nicht verfügbar */ }
  const albumCards = album.map((e) => {
    let fig = null;
    if (e.blob) { const u = URL.createObjectURL(e.blob); urls.push(u); fig = h('figure', { class: 'photo square' }, h('img', { src: u, alt: `Dein Foto: ${e.de}` })); }
    return h('li', { class: 'pass-card' }, fig, h('div', { class: 'meta' },
      h('b', {}, e.de), h('span', { class: 'muted' }, `${e.name}${e.family ? ` · ${e.family}` : ''}`),
      h('span', { class: 'muted small' }, `${fmtDate(e.d)} · erkannt mit ${Math.round((e.score || 0) * 100)} %`),
      h('div', { class: 'btnrow' }, h('button', { type: 'button', class: 'btn small danger', 'aria-label': `${e.de} aus dem Album löschen`,
        onclick: async () => { await albumStore.del(e.id); toast('Aus dem Album gelöscht'); renderPass(); } }, 'Löschen'))));
  });
  const todo = S.genera.filter(([g]) => !pass[g]);
  fill(page(),
    h('div', { class: 'darkbox pass-head' },
      h('p', { class: 'eyebrow' }, 'Mein Baum-Pass'),
      h('h1', {}, `Du hast ${caught.length} von ${N} Baumgattungen erjagt`),
      h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': N, 'aria-valuenow': caught.length, 'aria-label': 'Fortschritt' },
        h('span', { style: { width: `${(caught.length / N) * 100}%` } })),
      h('p', { class: 'eyebrow' }, 'Deine Abzeichen'), badgeRow()),
    h('p', { class: 'muted' }, 'Deine Fotos bleiben nur auf diesem Gerät. Der Pass wird nur in diesem Browser gespeichert.'),
    caught.length ? h('ul', { class: 'pass-grid' }, cards)
      : card('', h('h2', {}, 'Noch leer – los geht die Jagd!'), h('p', {}, 'Tippe auf der Karte auf einen Baum und trage ihn in deinen Pass ein. Jede Gattung zählt einmal.'), link('#/karte', 'Zur Karte →', { class: 'btn primary' })),
    todo.length ? h('details', { class: 'card' }, h('summary', {}, `Noch zu erjagen (${todo.length})`),
      h('ul', { class: 'todo' }, todo.map(([g, n]) => h('li', {}, link(`#/baumarten/${slug(g)}`, `${deName(g)} · ${fmt(n)}`))))) : h('p', {}, '🏆 Du hast alle Gattungen erjagt!'),
    album.length ? h('section', { class: 'album', 'aria-labelledby': 'album-h' },
      h('h2', { id: 'album-h' }, `Mein Album (${album.length})`),
      h('p', { class: 'muted' }, 'Erkannte Bäume, deren Gattung nicht im Berner Kataster vorkommt. Sie zählen nicht für den Pass.'),
      h('ul', { class: 'pass-grid' }, albumCards)) : null,
    caught.length || album.length ? h('p', {}, h('button', { type: 'button', class: 'btn small danger', onclick: async () => {
      if (!confirm('Baum-Pass, Missionen, Beweisfotos und Album wirklich löschen?')) return;
      resetAll(); await photoStore.clear().catch(() => {}); await albumStore.clear().catch(() => {}); document.dispatchEvent(new CustomEvent('bj:changed')); renderPass();
    } }, 'Pass zurücksetzen')) : null);
}

// ======================= Geschichten =======================
const monthName = () => new Intl.DateTimeFormat('de-CH', { month: 'long' }).format(new Date());
export function renderGeschichten() {
  const st = S.stories;
  const bdm = st.baumDesMonats[new Date().getMonth()];
  const [a1, a2] = st.artikel;
  const mammut = S.count.get('Sequoiadendron') || 0;
  const [topG, topN] = S.genera[0];
  fill(page(),
    h('div', { class: 'grid hero-grid' },
      h('a', { class: 'card feature', href: `#/baumarten/${slug(bdm.g)}` },
        decoTree(),
        h('p', { class: 'eyebrow mint' }, `Baum des Monats · ${monthName()}`),
        h('h1', {}, bdm.titel),
        h('p', {}, bdm.text.replace('{n}', fmt(S.count.get(bdm.g) || 0)))),
      h('div', { class: 'stack' },
        storyCard(a1, 'orange'), storyCard(a2, 'blue'))),
    h('h2', { class: 'section' }, 'Bern in Zahlen'),
    h('div', { class: 'grid stats4' },
      bigNum(fmt(S.trees.length), 'Stadtbäume im Kataster'),
      bigNum(fmt(S.genera.length), 'Baumgattungen zum Sammeln'),
      bigNum(fmt(topN), `${deName(topG)}-Bäume, die häufigste Gattung`),
      bigNum(fmt(mammut), 'Mammutbäume, die Trophäe für Profis')),
    h('div', { class: 'grid three' },
      h('a', { class: 'card', href: '#/arbeitsblatt' }, h('p', { class: 'eyebrow green' }, 'Für Schulen'), h('h2', {}, 'Klassen-Safari'),
        h('p', {}, 'Fertige Aufgaben für eine Doppellektion: Bäume bestimmen, Blätter vergleichen, Daten auswerten. Mit Arbeitsblatt zum Ausdrucken.')),
      h('a', { class: 'card', href: '#/jagd' }, h('p', { class: 'eyebrow green' }, 'Rundgänge'), h('h2', {}, 'Exoten an der Aare'),
        h('p', {}, 'Taschentuchbaum, Tulpenbaum, Ginkgo: eine Mission zu seltenen Bäumen zwischen Marzili und Sandrain.')),
      card('', h('p', { class: 'eyebrow green' }, 'Bücher'), h('h2', {}, 'Unsere Lesetipps'), books())),
    h('section', { class: 'card cream banner' },
      h('div', {}, h('p', { class: 'eyebrow orange' }, 'Mitmachen'), h('h2', {}, 'Ein Baum fehlt oder ist gefällt?'),
        h('p', {}, 'Der Kataster gehört der Stadt Bern. Fehler meldest du direkt bei Stadtgrün Bern. Baumjäger übernimmt die Änderung beim nächsten täglichen Abgleich automatisch.')),
      h('a', { class: 'btn dark', href: st.mitmachen, target: '_blank', rel: 'noopener' }, 'So meldest du es')),
    h('p', { class: 'foot' }, 'Daten: Baumkataster Stadt Bern · Karten © swisstopo'));
}
const decoTree = () => { const s = treeIcon(); s.setAttribute('class', 'deco'); return s; };
const bigNum = (v, label) => card('stat big', h('p', { class: 'value' }, v), h('p', {}, label));
const storyCard = (a, color) => h('a', { class: 'card', href: `#/geschichten/${a.id}` },
  h('p', { class: `eyebrow ${color}` }, a.kategorie), h('h2', {}, a.titel), h('p', {}, a.teaser));

export function renderArtikel(id) {
  const a = S.stories.artikel.find((x) => x.id === id);
  if (!a) { location.hash = '#/geschichten'; return; }
  let extra = null;
  if (a.ort) {
    const ins = S.trees.filter((f) => dist(f.geometry.coordinates, a.ort.mitte) <= a.ort.radius);
    const c = new Map(); for (const f of ins) c.set(f.properties.g, (c.get(f.properties.g) || 0) + 1);
    extra = card('cream', h('h2', {}, `${a.ort.name}: ${fmt(ins.length)} Bäume`),
      h('ul', { class: 'dots' }, [...c].sort((x, y) => y[1] - x[1]).map(([g, n]) => h('li', {}, link(`#/baumarten/${slug(g)}`, deName(g)), ` · ${fmt(n)}`))),
      ins[0] ? link(`#/karte/${ins[0].id}`, 'Auf der Karte zeigen →') : null);
  }
  if (a.aeltester) {
    const t = showcaseTree(a.aeltester);
    if (t) extra = card('blue', h('h2', {}, `${deName(a.aeltester)} Nr. ${t.properties.n}, gepflanzt ${t.properties.y}`),
      h('p', {}, `${plainArt(t.properties.a) || deName(a.aeltester)} im Quartier ${quartier(t)}.`),
      aerial(t.geometry.coordinates, { label: 'Luftbild der ältesten Eiche' }), h('p', { class: 'cap' }, h('span', {}, '© swisstopo')),
      link(`#/baum/${t.id}`, 'Zum Steckbrief →'));
  }
  fill(page(), h('article', { class: 'article' },
    h('nav', { class: 'crumbs', 'aria-label': 'Brotkrümel' }, link('#/geschichten', 'Geschichten'), ' › ', h('span', { 'aria-current': 'page' }, a.titel)),
    h('p', { class: 'eyebrow orange' }, a.kategorie), h('h1', {}, a.titel),
    a.text.map((t) => h('p', { class: 'lead' }, t)), extra));
}

export function renderArbeitsblatt() {
  const line = () => h('span', { class: 'line' });
  fill(page(), h('article', { class: 'article sheet-print' },
    h('div', { class: 'no-print btnrow' }, link('#/geschichten', '← Geschichten', { class: 'btn small' }), h('button', { type: 'button', class: 'btn primary small', onclick: () => print() }, 'Drucken')),
    h('p', { class: 'eyebrow green' }, 'Baumjäger · Klassen-Safari'), h('h1', {}, 'Arbeitsblatt: Bäume in unserem Quartier'),
    h('p', {}, 'Name: ', line(), '   Klasse: ', line(), '   Datum: ', line()),
    h('h2', {}, '1. Bäume bestimmen (draussen)'),
    h('p', {}, 'Sucht drei verschiedene Bäume. Bestimmt die Gattung mit Baumjäger und tragt sie ein.'),
    h('table', { class: 'worksheet' }, h('thead', {}, h('tr', {}, ['Nr.', 'Gattung (deutsch)', 'Baumnummer', 'Blattform (zeichnen)'].map((t) => h('th', {}, t)))),
      h('tbody', {}, [1, 2, 3].map((i) => h('tr', {}, h('td', {}, String(i)), h('td', {}), h('td', {}), h('td', { class: 'tall' }))))),
    h('h2', {}, '2. Blätter vergleichen'),
    h('p', {}, 'Sammelt von zwei Bäumen je ein Blatt vom Boden. Was ist gleich, was ist anders? (Rand, Form, Grösse, Nerven)'),
    h('p', { class: 'lines' }, line(), line(), line()),
    h('h2', {}, '3. Daten auswerten (am Computer)'),
    h('p', {}, `Bern hat ${fmt(S.trees.length)} Stadtbäume in ${S.genera.length} Gattungen.`),
    h('ul', { class: 'dots' },
      h('li', {}, 'Welche drei Gattungen sind in Bern am häufigsten? ', line()),
      h('li', {}, 'Wie viele Bäume eurer Lieblingsgattung gibt es? ', line()),
      h('li', {}, 'Warum steht bei vielen alten Bäumen das Pflanzjahr 1890? ', line())),
    h('h2', {}, '4. Für schnelle Jäger'),
    h('p', {}, 'Startet in Baumjäger eine Mission und findet den Geheimbaum!'),
    h('p', { class: 'muted small' }, 'Daten: Baumkataster Stadt Bern · baumjaeger')));
}

// ======================= Mehr / Über =======================
export function renderMehr() {
  const item = (href, title, text) => h('li', {}, h('a', { href, class: 'card row-link' }, h('b', {}, title), h('span', {}, text), h('span', { 'aria-hidden': 'true' }, '→')));
  fill(page(), h('div', { class: 'page-head' }, h('h1', {}, 'Mehr')),
    h('ul', { class: 'more-list' },
      S.identify ? h('li', {}, h('a', { href: '#/erkennen', class: 'card row-link', onclick: (e) => { e.preventDefault(); startIdentify(); } },
        h('b', {}, 'Baum erkennen'), h('span', {}, 'Foto machen, Art bestimmen lassen – auch ausserhalb Berns'), h('span', { 'aria-hidden': 'true' }, '→'))) : null,
      item('#/baumarten', 'Baumarten', `Alle ${S.genera.length} Gattungen mit Steckbrief`),
      item('#/geschichten', 'Geschichten', 'Baum des Monats, Bern in Zahlen, für Schulen'),
      item('#/pollen', 'Pollen-Radar', 'Wo stehen Birken, Haseln und Co.?'),
      item('#/ueber', 'Über Baumjäger', 'Quellen, Lizenzen, Datenschutz')),
    card('', h('h2', { id: 'theme-h' }, 'Darstellung'),
      h('div', { class: 'chips theme-choice', role: 'group', 'aria-labelledby': 'theme-h' },
        THEMES.map(([k, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(themePref() === k), onclick: () => setTheme(k) }, label))),
      h('p', { class: 'muted small' }, '«Automatisch» folgt der Einstellung deines Geräts. Die Karte bleibt immer hell.')));
}
export function renderUeber() {
  fill(page(), h('article', { class: 'article' },
    h('h1', {}, 'Über Baumjäger'),
    h('p', { class: 'lead' }, 'Baumjäger zeigt alle städtischen Bäume von Bern und macht daraus eine Entdeckungstour für Familien und Schulklassen.'),
    h('h2', {}, 'Quellen und Lizenzen'),
    h('ul', { class: 'dots' },
      h('li', {}, 'Baumkataster und Statistische Bezirke: Stadt Bern (Geodaten Stadt Bern, map.bern.ch), freie Nutzung mit Quellenangabe. ', S.meta ? `Datenstand: ${new Date(S.meta.updated).toLocaleString('de-CH')}.` : ''),
      h('li', {}, 'Karte und Luftbild: © swisstopo (Light Base Map, SWISSIMAGE). Adresssuche: swisstopo.'),
      h('li', {}, 'Artfotos: Wikimedia Commons, freie Lizenzen; Urheber und Lizenz stehen unter jedem Foto.'),
      h('li', {}, 'Steckbrief-Texte, Missionen und Pollen-Richtwerte: Baumjäger. Die Blütezeiten sind Richtwerte, keine Messdaten.'),
      h('li', {}, 'Baum erkennen: ', ext('https://my.plantnet.org/', 'Pl@ntNet'), '. Kurzbeschreibungen im Artporträt: Wikipedia, CC BY-SA 4.0.'),
      h('li', {}, 'Software: MapLibre GL JS (BSD-3-Clause), Schrift Inter (SIL Open Font License). Baumjäger selbst: AGPL-3.0, ', ext('https://github.com/seals187/baumjaeger', 'Quellcode auf GitHub'), '.')),
    h('h2', {}, 'Datenschutz'),
    h('ul', { class: 'dots' },
      h('li', {}, 'Baum-Pass und Missionen liegen nur im Speicher deines Browsers. Es gibt kein Konto.'),
      h('li', {}, 'Beweisfotos bleiben auf deinem Gerät (IndexedDB). Sie werden verkleinert und ohne Standortdaten gespeichert und nie hochgeladen – ausser du schickst ein Foto bewusst an «Baum erkennen».'),
      h('li', {}, 'Dein Standort wird nur auf Klick abgefragt und nicht übertragen.'),
      h('li', {}, 'Baum erkennen: Nur mit deiner Einwilligung. Deine Fotos werden im Browser verkleinert und ohne Standortdaten über den Baumjäger-Server an Pl@ntNet (Server in Europa) gesendet und dort nicht gespeichert. Baumjäger speichert die Fotos nicht. Kurzbeschreibungen von Wikipedia holt der Baumjäger-Server; dein Browser verbindet sich nicht mit Wikipedia.'),
      h('li', {}, 'Dein Album (erkannte Bäume ausserhalb des Katasters) bleibt nur auf deinem Gerät.'),
      h('li', {}, 'Kartenkacheln und Luftbilder lädt dein Browser direkt von swisstopo. Bei der Adresssuche geht dein Suchtext an swisstopo.')),
    consentGiven() ? h('p', {}, h('button', { type: 'button', class: 'btn small', onclick: () => { revokeConsent(); toast('Einwilligung für Pl@ntNet widerrufen'); renderUeber(); } }, 'Einwilligung für Pl@ntNet widerrufen'))
      : h('p', { class: 'muted small' }, 'Du hast der Übertragung an Pl@ntNet nicht (mehr) zugestimmt.')));
}
export { badges };
