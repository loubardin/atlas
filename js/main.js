// Assemblage : données → thème → rendu → navigation → interface.
import { View } from './view.js?v=20261203024544';
import { Renderer, grainTile } from './render.js?v=20261203024544';
import { Labels } from './labels.js?v=20261203024544';
import { Themes } from './theme.js?v=20261203024544';
import { UI } from './ui.js?v=20261203024544';
import { Selection } from './select.js?v=20261203024544';
import { Locator } from './locate.js?v=20261203024544';
import { loadThemeFonts } from './fonts.js?v=20261203024544';
import { QuestLines } from './questlines.js?v=20261203024544';
import { Router, fmtDist } from './route.js?v=20261203024544';
import { Scales } from './scales.js?v=20261203024544';

const THEMES = [{ id: 'pierres-dorees', name: 'Pierres dorées' }, { id: 'gravure', name: 'Gravure' }, { id: 'gravure-perso', name: 'Gravure (perso)' }, { id: 'san-andreas', name: 'San Andreas' }, { id: 'gta-vi', name: 'GTA VI · Vice City' }, { id: 'gta-vi-carte', name: 'GTA VI · carte du jeu' }];

const stage = document.getElementById('stage');
const cv = document.getElementById('map');
const ctx = cv.getContext('2d', { alpha: false });

const V = '20261203024544'; // estampillé par tools/bump.py
const [geo, lab, ann, scalesDefaults, fichesPub] = await Promise.all(['data/chazay.geo.json', 'data/labels.json', 'data/annotations.json', 'config/echelles.json', 'data/fiches.json']
  .map(u => fetch(`${u}?v=${V}`).then(r => r.json())));

// Calage GPS (absent tant que la GitHub Action ne l'a pas produit)
const georef = await fetch(`data/georef.json?v=${V}`).then(r => r.ok ? r.json() : null).catch(() => null);

const themes = new Themes(THEMES);
let T = await themes.load(Themes.saved() || THEMES[0].id);
const R = new Renderer(geo, ann);
const scales = new Scales(scalesDefaults);
R.scales = scales;
R.setTheme(T);
const labels = new Labels(lab.labels, ann);
const view = new View(stage, geo.meta.bounds, { minZ: 1, maxZ: 32 });

// ---- Surfaces ----
let dpr = 1, W = 0, H = 0;
const base = document.createElement('canvas'), scratch = document.createElement('canvas');
let baseView = null;          // vue avec laquelle `base` a été dessinée
let overview = null, ovK = 0; // carte entière pré-rendue (fond pendant les gestes)
let grain = null;

function size() {
  let q = 3; try { q = +localStorage.getItem('atlas.quality') || 3; } catch {}
  dpr = Math.min(window.devicePixelRatio || 1, q);
  view.resize();
  W = Math.round(view.W * dpr); H = Math.round(view.H * dpr);
  for (const c of [cv, base, scratch]) { c.width = W; c.height = H; }
  cv.style.width = view.W + 'px'; cv.style.height = view.H + 'px';
  baseView = null; job = null;
  request();
}

// ---- Rendu progressif (jamais plus de ~10 ms par image) ----
// gen : version des réglages ; shown : version de l'image nette affichée
let job = null, cost = 0, gen = 0, shown = 0;
const kFit = () => view.fit * dpr;

function startJob(target, v, done) {
  const g = target.getContext('2d', { alpha: false });
  const it = R.draw(g, v, kFit());
  return { it, v, done, t0: performance.now(), work: 0, gen };
}

// Fait avancer un travail de rendu ; renvoie true quand il est terminé.
function pump(j, budget) {
  const end = performance.now() + budget;
  while (performance.now() < end) {
    const t = performance.now();
    const r = j.it.next();
    j.work += performance.now() - t;
    if (r.done) { j.done(j); return true; }
  }
  return false;
}
let ovJob = null;

function currentV() {
  const s = view.state();
  return { cx: s.cx, cy: s.cy, k: s.s * dpr, W, H, dpr, z: s.z };
}

function renderOverview() {
  const [bx, by, bw, bh] = geo.meta.bounds;
  const ow = Math.min(2400, Math.round(Math.max(view.W, view.H * bw / bh) * dpr * 1.25));
  const c = document.createElement('canvas');
  c.width = ow; c.height = Math.round(ow * bh / bw);
  ovK = ow / bw;
  const v = { cx: bx + bw / 2, cy: by + bh / 2, k: ovK, W: c.width, H: c.height, dpr, z: ovK / kFit() };
  ovJob = startJob(c, v, () => { ovJob = null; overview = c; baseView = null; document.body.classList.add('ready'); request(); boot.ready?.(); });
}

function same(a, b) { return a && b && Math.abs(a.cx - b.cx) < 1e-6 && Math.abs(a.cy - b.cy) < 1e-6 && Math.abs(a.k / b.k - 1) < 1e-6; }

// Dessine une image source rendue avec la vue `sv` à la vue courante `v`.
function blit(img, sv, v, sw, sh) {
  const r = v.k / sv.k;
  ctx.setTransform(r, 0, 0, r, (sv.cx - v.cx) * v.k + v.W / 2 - sw / 2 * r, (sv.cy - v.cy) * v.k + v.H / 2 - sh / 2 * r);
  ctx.drawImage(img, 0, 0);
}

let raf = 0, labelsBusy = false;
function request() { if (!raf) raf = requestAnimationFrame(frame); }

function frame() {
  raf = 0;
  const v = currentV();
  if (ovJob) { pump(ovJob, overview ? 8 : 16); if (!overview) { paintLoading(); request(); return; } request(); }

  // Nouvelle image nette nécessaire ?
  // Un rendu en cours va toujours à son terme quand seuls les réglages ont changé :
  // l'aperçu suit le curseur pendant le geste.
  if ((shown !== gen || !same(baseView, v)) && (!job || !view.busy && !same(job.v, v))) {
    // Doigts posés : aucun rendu, on déplace seulement la dernière image nette.
    if (!view.busy || (!view.pointers.size && cost < 6)) {
      job = startJob(scratch, v, j => {
        job = null;
        cost = j.work;
        const g = base.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(scratch, 0, 0);
        baseView = j.v; request();
        shown = j.gen;
      });
    }
  }
  if (job && view.busy && (view.pointers.size || cost >= 6)) job = null; // le geste reprend : on abandonne
  if (job && pump(job, view.busy ? 6 : 12)) job = null;

  // Composition : vue d'ensemble en fond + dernière image nette transformée
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = T.paper.table; ctx.fillRect(0, 0, W, H);
  const [bx, by, bw, bh] = geo.meta.bounds;
  blit(overview, { cx: bx + bw / 2, cy: by + bh / 2, k: ovK }, v, overview.width, overview.height);
  if (baseView) blit(base, baseView, v, W, H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const grainA = T.paper.grain;
  if (grainA > 0) {
    ctx.globalAlpha = Math.min(1, grainA);
    ctx.fillStyle = grain ??= ctx.createPattern(grainTile(), 'repeat');
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  // Itinéraire GPS rose : de ta position à l'objectif principal
  if (router && locRef?.pos && routeOn()) {
    const [bx, by, bw, bh] = geo.meta.bounds, p = locRef.pos;
    const inside = p.x > bx && p.y > by && p.x < bx + bw && p.y < by + bh;
    const m = inside ? sel.currentMission(p) : null;
    const mc = m ? sel.locate(m.key, sel.fiches[m.key]) : null;
    router.update(inside ? p : null, mc && Math.hypot(mc.x - p.x, mc.y - p.y) > 15 ? mc : null);
  } else if (router) router.update(null, null);
  const routing = router ? router.draw(ctx, view.state(), dpr) : false;
  labelsBusy = labels.draw(ctx, view.state(), dpr, T, scales.reader(view.z));
  if (routing) labelsBusy = true;
  if (sel.draw(ctx, view.state(), dpr, T, scales.reader(view.z))) labelsBusy = true;
  if (loc.draw(ctx, view.state(), dpr)) labelsBusy = true;
  ui.update(view.state());
  if (job || labelsBusy) request();
  if (!view.busy) saveHash();
}

function paintLoading() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = T.paper.color; ctx.fillRect(0, 0, W, H);
}

// Position mémorisée dans l'adresse (#zoom/x/y) sans recharger la page
let hashT = 0, ovT = 0;
const boot = {}; // séquence d'ouverture
function saveHash() {
  clearTimeout(hashT);
  hashT = setTimeout(() => {
    const s = view.state();
    history.replaceState(null, '', `#${s.z.toFixed(2)}/${Math.round(s.cx)}/${Math.round(s.cy)}`);
  }, 400);
}
function readHash() {
  const m = location.hash.match(/^#([\d.]+)\/(-?\d+)\/(-?\d+)/);
  if (!m) return;
  view.s = Math.max(1, Math.min(32, +m[1])) * view.fit; view.cx = +m[2]; view.cy = +m[3];
}

// ---- Interface ----
let sel = null, ql = null, locRef = null;
const router = new Router(geo);
const routeOn = () => { try { return localStorage.getItem('atlas.route') !== '0'; } catch { return true; } };
const ui = new UI({
  view, themes, scales,
  extraPlaces: () => sel ? sel.places() : [],
  openQuests: () => ql?.open(),
  locate: () => loc.press(), labels: lab.labels, geo, ann,
  get theme() { return T; },
  setQuality(q) { try { localStorage.setItem('atlas.quality', q); } catch {} size(); renderOverview(); },
  quality() { try { return +localStorage.getItem('atlas.quality') || 3; } catch { return 3; } },
  rerender() { gen++; clearTimeout(ovT); ovT = setTimeout(renderOverview, 450); request(); },
  changed(full) {
    if (full) { loadFonts(); labels.widths.clear(); R.setTheme(T); gen++; grain = null; clearTimeout(ovT); ovT = setTimeout(renderOverview, 450); }
    request();
  },
  async switchTheme(id) { T = await themes.load(id); this.changed(true); },
  rerenderLabels() { labels.widths.clear(); loadFonts(); request(); },
  resetTheme() { T = themes.reset(); this.changed(true); },
});

view.onChange = () => { sel?.poke(); request(); };
sel = new Selection({ geo, R, view, get ui() { return ui; }, get theme() { return T; }, request, playerPos: () => locRef?.pos, routeLen: () => router.path?.len }, fichesPub);
view.onTap = (x, y) => sel.tap(x, y);
ql = new QuestLines({ get sel() { return sel; }, get ui() { return ui; }, request });
sel.ql = ql;
const loc = new Locator({ geo, view, request, points: () => sel.points(), setHere: k => { sel.here = k; if (sel.cur?.key === k) sel.renderQuest(); request(); },
  onArrive: k => { if (!document.querySelector('.sheet.open')) sel.openQuest(k); } }, georef);
locRef = loc;
stage.addEventListener('pointerdown', () => { loc.follow = false; });
view.onLongPress = (x, y) => sel.longPress(x, y);
let rs = 0;
window.addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => { size(); renderOverview(); }, 120); });
size();
readHash();
renderOverview();
// Polices du thème (chargées à la demande depuis Google Fonts)
function loadFonts() { loadThemeFonts(T, () => { labels.widths.clear(); request(); }); }
loadFonts();
// ---- Séquence d'ouverture : radar GPS, position, plongée sur le joueur, mission en cours ----
(async () => {
  const veil = document.getElementById('veil'), txt = document.getElementById('bootText');
  const say = t => { if (txt) txt.textContent = t; };
  await new Promise(r => overview ? r() : (boot.ready = r));
  say(loc.ready && navigator.geolocation ? 'Recherche du signal GPS…' : 'Ouverture de la carte…');
  const t0 = performance.now();
  const pos = await loc.start(6500);
  await new Promise(r => setTimeout(r, Math.max(0, 900 - (performance.now() - t0)))); // laisser le radar tourner un instant
  veil.classList.add(pos ? 'found' : 'nogps');
  say(pos ? 'Position trouvée' : 'Sans GPS');
  await new Promise(r => setTimeout(r, 450));
  const [bx, by, bw, bh] = geo.meta.bounds;
  const inside = pos && pos.x > bx && pos.y > by && pos.x < bx + bw && pos.y < by + bh;
  const m = sel.currentMission(inside ? pos : null);
  const mc = m ? sel.locate(m.key, sel.fiches[m.key]) : null;
  const target = inside ? pos : mc;
  if (target) { view.cx = bx + bw / 2; view.cy = by + bh / 2; view.s = view.fit; } // départ en vue d'ensemble
  document.body.classList.add('booted');
  request();
  if (target) {
    await new Promise(r => setTimeout(r, 250));
    view.flyTo(target.x, target.y, inside ? 9 : 8, 1500);
    await new Promise(r => setTimeout(r, 1550));
    if (inside) loc.pulse();
  }
  if (m) {
    const d = sel.fiches[m.key], goal = sel.current(d)?.t;
    const el = document.getElementById('mission');
    el.querySelector('b').textContent = m.line || d.name;
    el.querySelector('span').textContent = (m.line ? d.name + (goal ? ' — ' : '') : '') + (goal || '');
    el.onclick = () => { el.classList.remove('pop'); sel.openQuest(m.key); };
    await new Promise(r => setTimeout(r, inside ? 350 : 100));
    el.classList.add('pop');
    setTimeout(() => el.classList.remove('pop'), 5500);
  }
})();

window.atlas = { view, R, labels, themes, scales, get sel() { return sel; }, get ql() { return ql; }, get cost() { return cost; } }; // utile au débogage
