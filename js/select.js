// Fiches d'informations saisies par l'utilisateur, de deux sortes :
//  - bâtiment (tap) : clé = centre du bâtiment « x,y » (stable tant que la
//    géométrie ne change pas) ;
//  - lieu libre (appui long) : clé « p:x,y », coordonnées stockées dans la fiche.
// Mémorisées sur l'appareil, exportables, complétées par data/fiches.json.
import { drawIcon, iconSVG, ICON_GROUPS, ICONS } from './icons.js?v=20261203014646';
import { fontCSS } from './labels.js?v=20261203014646';
import { alpha } from './color.js?v=20261203014646';

const KEY = 'atlas.fiches';
// Initiale d'un nom, sans l'article : « le Baboin » -> B, « L’Église » -> É
const ARTICLE = /^(?:(?:le|la|les|un|une|des|du|au|aux|de\s+la|de\s+l['’]|de)\s+|l['’]\s*|d['’]\s*)/i;
const initial = n => {
  const s = n.trim().replace(ARTICLE, '');
  const c = [...(s || n.trim())].find(ch => /\p{L}|\p{N}/u.test(ch));
  return c ? c.toLocaleUpperCase('fr') : '?';
};
const INK = '#1d140c'; // encre des médaillons, identique dans tous les thèmes
const CATS = ['Habitation', 'Commerce', 'Ferme', 'Monument', 'Équipement', 'Quête', 'Souvenir', 'Point de vue', 'Autre'];
const fmt = (x, d = 0) => x.toFixed(d).replace('.', ',');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class Selection {
  constructor(app, published = {}) {
    this.app = app;
    this.B = app.geo.layers.buildings;
    this.byKey = new Map(this.B.map((f, i) => [this.key(f), i]));
    this.fiches = { ...published };
    try { Object.assign(this.fiches, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
    for (const k in this.fiches) if (this.fiches[k] === null) delete this.fiches[k];
    this.sel = -1; this.cur = null; this.a = 0; this.last = performance.now();
    this.hitCtx = document.createElement('canvas').getContext('2d');
    this.buildSheet();
  }

  key(f) { return f[5].toFixed(1) + ',' + f[6].toFixed(1); }
  path(i) { return this.app.R.feature('buildings', i); }
  // Position monde et bâtiment éventuel d'une clé de fiche
  locate(key, d) {
    if (key.startsWith('p:')) {
      const [x, y] = d && d.x != null ? [d.x, d.y] : key.slice(2).split(',').map(Number);
      return { key, i: -1, x, y };
    }
    const i = this.byKey.get(key);
    if (i == null) return null;
    return { key, i, x: this.B[i][5], y: this.B[i][6] };
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.fiches)); } catch {} }

  // ---------- Toucher ----------
  tap(x, y) {
    const v = this.app.view;
    const m = this.markerAt(x, y);
    if (m) { this.openKey(m.key); return; }
    if (v.z < 2) { if (this.cur) this.close(); return; }
    const [wx, wy] = v.toWorld(x, y);
    const tol = 14 / v.s; // tolérance de 14 px autour du doigt
    let best = -1, bd = Infinity;
    for (const c of this.app.R.grid.buildings.visible([wx - tol, wy - tol, wx + tol, wy + tol])) {
      for (const i of c.idx) {
        const f = this.B[i];
        if (wx < f[1] - tol || wx > f[3] + tol || wy < f[2] - tol || wy > f[4] + tol) continue;
        if (this.hitCtx.isPointInPath(this.path(i), wx, wy, 'evenodd')) { best = i; bd = 0; break; }
        const dx = Math.max(f[1] - wx, 0, wx - f[3]), dy = Math.max(f[2] - wy, 0, wy - f[4]);
        const d = Math.hypot(dx, dy);
        if (d < bd) { bd = d; best = i; }
      }
      if (bd === 0) break;
    }
    if (best < 0 || bd > tol) { if (this.cur) this.close(); return; }
    this.open(best);
  }

  // Met le bâtiment en valeur : zoom pour qu'il occupe ~45 % de la largeur,
  // placé dans le tiers haut de l'écran, au-dessus de la fiche.
  open(i, fly = true) {
    this.sel = i;
    this.cur = this.locate(this.key(this.B[i]));
    const f = this.B[i], v = this.app.view;
    if (fly) {
      const size = Math.max(f[3] - f[1], f[4] - f[2], 8);
      const z = clamp(v.W * 0.45 / size / v.fit, Math.max(v.z, 8), 32);
      const s = z * v.fit;
      const cx = (f[1] + f[3]) / 2, cy = (f[2] + f[4]) / 2;
      v.flyTo(cx, cy + (v.H * 0.5 - v.H * 0.28) / s, z, 600);
    }
    this.fill();
    this.app.ui.openSheet('fiche');
    this.app.request();
  }

  openKey(key) {
    const c = this.locate(key, this.fiches[key]);
    if (!c) return;
    if (c.i >= 0) return this.open(c.i);
    this.openPlace(c.x, c.y, key);
  }

  // Lieu libre : appui long n'importe où (ou réouverture d'un lieu existant)
  openPlace(x, y, key) {
    this.sel = -1;
    this.cur = { key: key || 'p:' + x.toFixed(1) + ',' + y.toFixed(1), i: -1, x, y };
    const v = this.app.view, z = Math.max(v.z, 4), s = z * v.fit;
    v.flyTo(x, y + (v.H * 0.5 - v.H * 0.3) / s, z, 500);
    this.fill();
    this.app.ui.openSheet('fiche');
    if (!this.fiches[this.cur.key]) setTimeout(() => this.el.name.focus(), 350);
    this.app.request();
  }

  close() {
    if (!this.cur) return;
    this.sel = -1; this.cur = null;
    this.app.ui.closeSheet();
    this.app.request();
  }

  // ---------- Fiche ----------
  buildSheet() {
    const $ = s => document.querySelector(s);
    this.el = { title: $('#fTitle'), facts: $('#fFacts'), name: $('#fName'), cat: $('#fCat'), addr: $('#fAddr'), notes: $('#fNotes'), icon: $('#fIcon'), grid: $('#fIcons') };
    // Grille des pictogrammes (aucun = bulle avec initiale)
    this.el.grid.innerHTML = `<button data-i="" class="none">Bulle</button>` + ICON_GROUPS.map(([g, list]) =>
      `<h4>${g}</h4>` + list.map(([id, label]) => `<button data-i="${id}" title="${label}" aria-label="${label}">${iconSVG(id, 24)}</button>`).join('')).join('');
    this.el.grid.onclick = e => { const b = e.target.closest('button'); if (!b) return; this.setIcon(b.dataset.i); this.el.grid.hidden = true; };
    this.el.icon.onclick = () => { this.el.grid.hidden = !this.el.grid.hidden; };
    this.el.cat.innerHTML = '<option value="">—</option>' + CATS.map(c => `<option>${c}</option>`).join('');
    $('#fSave').onclick = () => this.commit(true);
    $('#fDel').onclick = () => {
      if (!this.cur) return;
      const k = this.cur.key, place = this.cur.i < 0;
      if (!this.fiches[k] || !confirm('Supprimer cette fiche ?')) return;
      this.fiches[k] = null; this.save(); delete this.fiches[k];
      if (place) this.close(); else this.fill();
      this.app.request();
    };
    $('#fImport').onclick = () => this.app.ui.pickFile(obj => {
      let n = 0;
      for (const [k, d] of Object.entries(obj || {})) if (d && typeof d === 'object' && (k.startsWith('p:') || this.byKey.has(k))) { this.fiches[k] = d; n++; }
      this.save(); this.app.request(); alert(n + ' fiche(s) importée(s).');
    });
    $('#fExport').onclick = () => this.app.ui.download(new Blob([JSON.stringify(this.fiches, null, 1)], { type: 'application/json' }), 'fiches.json');
    // Fermer la fiche désélectionne le bâtiment
    document.querySelector('#fiche .x').addEventListener('click', () => { this.sel = -1; this.cur = null; this.app.request(); });
  }

  fill() {
    if (!this.cur) return;
    const d = this.fiches[this.cur.key] || {};
    if (this.cur.i >= 0) {
      const f = this.B[this.cur.i];
      this.el.title.textContent = d.name || 'Bâtiment';
      this.el.facts.textContent = `≈ ${fmt(this.area(f[0]))} m² au sol · ${fmt(f[8])} × ${fmt(f[9])} m`;
    } else {
      this.el.title.textContent = d.name || 'Nouveau lieu';
      this.el.facts.textContent = 'Lieu libre, posé sur la carte';
    }
    this.el.name.value = d.name || ''; this.el.cat.value = d.cat || '';
    this.el.addr.value = d.addr || ''; this.el.notes.value = d.notes || '';
    this.setIcon(d.icon || ''); this.el.grid.hidden = true;
    document.querySelector('#fDel').hidden = !this.fiches[this.cur.key];
  }

  commit(closeAfter) {
    if (!this.cur) return;
    const k = this.cur.key;
    const d = { name: this.el.name.value.trim(), cat: this.el.cat.value, addr: this.el.addr.value.trim(), notes: this.el.notes.value.trim(), ...(this.icon ? { icon: this.icon } : {}) };
    if (!d.name && !d.cat && !d.addr && !d.notes) { delete this.fiches[k]; this.fiches[k] = null; }
    else this.fiches[k] = { ...d, ...(this.cur.i < 0 ? { x: +this.cur.x.toFixed(1), y: +this.cur.y.toFixed(1) } : {}), t: new Date().toISOString().slice(0, 10) };
    this.save();
    if (this.fiches[k] === null) delete this.fiches[k];
    this.app.request();
    if (closeAfter) this.close(); else this.fill();
  }

  setIcon(id) {
    this.icon = id;
    this.el.icon.innerHTML = id ? iconSVG(id, 22) + `<span>${ICONS.get(id).label}</span>` : '<span>Bulle avec initiale</span>';
    this.el.grid.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.i === id));
  }

  // Surface au sol (formule du lacet) sur l'emprise réelle, trous déduits.
  area(d) {
    let a = 0;
    for (const sub of d.split('M').filter(Boolean)) {
      const n = sub.replace(/Z/g, '').trim().split(/[\s,]+/).map(Number), p = [];
      for (let i = 0; i + 1 < n.length; i += 2) p.push([n[i], n[i + 1]]);
      let s = 0;
      for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; s += x1 * y2 - x2 * y1; }
      a += s / 2;
    }
    return Math.abs(a);
  }

  // Tous les points (fiches) avec leur position, pour la détection d'arrivée
  points() {
    const out = [];
    for (const [k, d] of Object.entries(this.fiches)) { const c = d ? this.locate(k, d) : null; if (c) out.push({ key: k, name: d.name, x: c.x, y: c.y }); }
    return out;
  }

  // Lieux pour la recherche
  places() {
    const out = [];
    for (const [k, d] of Object.entries(this.fiches)) {
      const c = d && d.name ? this.locate(k, d) : null;
      if (!c) continue;
      out.push({ name: d.name, kind: d.cat ? d.cat.toLowerCase() : (c.i < 0 ? 'lieu' : 'fiche'), x: c.x, y: c.y, open: () => this.openKey(k) });
    }
    return out;
  }

  // ---------- Dessin (par-dessus la carte, à chaque image) ----------
  draw(ctx, v, dpr, T, S = () => 1) {
    const now = performance.now(), dt = Math.min(100, now - this.last); this.last = now;
    const target = this.sel >= 0 ? 1 : 0;
    const press = this.drawPress(ctx, v, dpr, now);
    this.a += (target - this.a) * Math.min(1, dt / 160);
    if (Math.abs(target - this.a) < 0.01) this.a = target;
    if (this.sel >= 0) this.shown = this.sel;
    const k = v.s * dpr, W = v.W * dpr, H = v.H * dpr;
    const world = () => ctx.setTransform(k, 0, 0, k, W / 2 - v.cx * k, H / 2 - v.cy * k);
    const accent = T.select?.accent || '#e0a21b';

    // Mise en valeur : voile sur le reste de la carte, liseré doré
    if (this.a > 0 && this.shown >= 0) {
      const f = this.B[this.shown];
      world();
      const x0 = v.cx - W / 2 / k - 10, y0 = v.cy - H / 2 / k - 10, x1 = v.cx + W / 2 / k + 10, y1 = v.cy + H / 2 / k + 10;
      const veil = new Path2D(`M${x0},${y0}H${x1}V${y1}H${x0}Z` + f[0]);
      ctx.fillStyle = `rgba(25,15,6,${0.38 * this.a})`;
      ctx.fill(veil, 'evenodd');
      const p = this.path(this.shown);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = alpha(accent, 0.35 * this.a); ctx.lineWidth = 7 * dpr / k; ctx.stroke(p);
      ctx.strokeStyle = alpha(accent, this.a); ctx.lineWidth = 2.2 * dpr / k; ctx.stroke(p);
    }
    this.haloPx = S('labelHalo');
    const pulsing = this.drawMarkers(ctx, v, dpr, T, now, S('qSize'), S('qLabel'), S('qIcon'));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return this.a !== target || pulsing || press;
  }

  // Relance l'animation des ondes (appelé à chaque mouvement de la carte) ;
  // elle s'arrête ensuite pour ne pas user la batterie carte immobile.
  poke() { this.pulseUntil = performance.now() + 5000; }

  // ---------- Marqueurs de « quête » ----------
  // Taille constante à l'écran, visibles à tous les zooms, au-dessus de tout.
  // Hors champ : flèche au bord de l'écran dans la direction de la maison.
  drawMarkers(ctx, v, dpr, T, now, qs = 12, ql = 10.5, qi = 22) {
    const list = [];
    for (const [key, d] of Object.entries(this.fiches)) {
      const c = d ? this.locate(key, d) : null;
      if (c) list.push([c, d]);
    }
    // lieu en cours de création (pas encore enregistré)
    if (this.cur && this.cur.i < 0 && !this.fiches[this.cur.key]) list.push([this.cur, { name: '', cat: '' }]);
    this.hits = [];
    if (!list.length) return false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const M = 22, inset = { l: M, t: M + 70, r: v.W - M - 56, b: v.H - M - 30 };
    const pulse = now < (this.pulseUntil || 0);
    const ph = (now % 1700) / 1700;
    // les plus au sud dessinés en dernier (recouvrent ceux du nord)
    list.sort((a, b) => a[0].y - b[0].y);
    const curKey = this.cur && this.cur.key;
    for (const [c, d] of list) {
      const isSel = c.key === curKey || c.key === this.here; // sélectionné, ou lieu où l'on se trouve
      const x = (c.x - v.cx) * v.s + v.W / 2, y = (c.y - v.cy) * v.s + v.H / 2;
      const color = (T.quest?.[d.cat] || T.quest?.default || QUEST[d.cat] || QUEST.default);
      const on = x > 0 && x < v.W && y > 0 && y < v.H;
      if (qs < 1) continue;
      if (on && d.icon && ICONS.has(d.icon)) {
        // Pictogramme gravé à la place de la bulle, centré sur le lieu
        const sz = isSel ? qi * 1.15 : qi;
        if (pulse || isSel) {
          const t = isSel ? (now % 1300) / 1300 : ph;
          ctx.strokeStyle = alpha(color, 0.75 * (1 - t)); ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(x, y, sz * 0.62 + t * 14, 0, 7); ctx.stroke();
        }
        drawIcon(ctx, d.icon, x, y, sz, T.text.picto?.color || T.text.marker.color, T.text.halo, Math.max(1.5, this.haloPx || 3));
        const fs = isSel ? Math.max(ql, 11) : ql;
        if (d.name && fs >= 4) {
          ctx.font = fontCSS(T.text.marker, fs); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
          ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
          ctx.strokeStyle = alpha(T.text.halo, 0.95); ctx.strokeText(d.name, x, y + sz / 2 + 3);
          ctx.fillStyle = T.text.marker.color; ctx.fillText(d.name, x, y + sz / 2 + 3);
        }
        this.hits.push({ x, y, key: c.key });
      } else if (on) {
        const r = isSel ? qs * 1.17 : qs;
        if (pulse || isSel) {
          const t = isSel ? (now % 1300) / 1300 : ph;
          ctx.strokeStyle = alpha(color, 0.75 * (1 - t)); ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(x, y - r - 6, r + t * 16, 0, 7); ctx.stroke();
        }
        this.pin(ctx, x, y, r, color, d, T);
        const fs = isSel ? Math.max(ql, 11) : ql;
        if (d.name && fs >= 4) {
          ctx.font = fontCSS(T.text.marker, fs); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
          ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
          ctx.strokeStyle = alpha(T.text.halo, 0.95); ctx.strokeText(d.name, x, y + 5);
          ctx.fillStyle = T.text.marker.color; ctx.fillText(d.name, x, y + 5);
        }
        this.hits.push({ x, y: y - r - 6, key: c.key });
      } else {
        // Flèche de bord : intersection du rayon centre→maison avec le cadre utile
        const cx = (inset.l + inset.r) / 2, cy = (inset.t + inset.b) / 2, dx = x - cx, dy = y - cy;
        const k = Math.min(dx ? ((dx > 0 ? inset.r : inset.l) - cx) / dx : Infinity, dy ? ((dy > 0 ? inset.b : inset.t) - cy) / dy : Infinity);
        const ex = cx + dx * k, ey = cy + dy * k, ang = Math.atan2(dy, dx);
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
        ctx.fillStyle = color; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(6, -6); ctx.lineTo(6, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
        this.disc(ctx, ex, ey, qs * 0.75, color, d, T, qs * 0.9);
        this.hits.push({ x: ex, y: ey, key: c.key, edge: true });
      }
    }
    return pulse || !!this.cur || !!this.here;
  }

  // Anneau qui se remplit sous le doigt pendant l'appui long
  drawPress(ctx, v, dpr, now) {
    const p = this.app.view.press;
    if (!p) return false;
    const t = Math.min(1, (now - p.t - 150) / (p.dur - 150));
    if (t < 0) return true; // pas d'anneau pour un simple tap
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(25,15,6,0.25)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(p.x, p.y - 46, 20, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#f2b632'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(p.x, p.y - 46, 20, -Math.PI / 2, -Math.PI / 2 + t * 2 * Math.PI); ctx.stroke();
    return true;
  }

  // Épingle : médaillon posé au-dessus de la maison, pointe sur le bâtiment
  pin(ctx, x, y, r, color, d, T) {
    const cy = y - r - 6;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(x, y + 1, 5, 2, 0, 0, 7); ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.moveTo(x - 5, cy + r - 2); ctx.lineTo(x, y); ctx.lineTo(x + 5, cy + r - 2); ctx.closePath(); ctx.fill();
    this.disc(ctx, x, cy, r, color, d, T, r * 1.15);
  }

  disc(ctx, x, y, r, color, d, T, size) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 1.5;
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,248,230,0.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r - 2.6, 0, 7); ctx.stroke();
    if (d.icon && ICONS.has(d.icon)) { drawIcon(ctx, d.icon, x, y, r * 1.35, INK, color, 0); return; }
    const letter = initial(d.name || d.cat || '?');
    ctx.fillStyle = INK; ctx.font = fontCSS({ ...T.text.marker, italic: false, caps: 'none' }, size);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(letter, x, y + 1);
  }

  // Toucher un marqueur (ou une flèche de bord) ouvre sa fiche
  markerAt(x, y) {
    let best = null, bd = 26;
    for (const h of this.hits || []) { const d = Math.hypot(h.x - x, h.y - y); if (d < bd) { bd = d; best = h; } }
    return best;
  }
}

// Couleurs des quêtes par catégorie (surchargées par `quest` dans un thème)
const QUEST = {
  default: '#f2b632', Quête: '#f2b632', Habitation: '#e3c189', Commerce: '#7fc25a', Ferme: '#d9894a',
  Monument: '#f4f1e6', 'Équipement': '#5fa8e0', Souvenir: '#e58a9c', 'Point de vue': '#67c6c9', Autre: '#c98be0',
};
