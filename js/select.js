// Sélection d'un bâtiment + fiche d'informations saisies par l'utilisateur.
// Les fiches sont rattachées au bâtiment par son centre (stable tant que la
// géométrie ne change pas) ; mémorisées sur l'appareil, exportables, et
// complétées par data/fiches.json (fiches publiées dans le dépôt).
import { alpha } from './color.js?v=20261203001205';

const KEY = 'atlas.fiches';
const CATS = ['Habitation', 'Commerce', 'Ferme', 'Monument', 'Équipement', 'Autre'];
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
    this.sel = -1; this.a = 0; this.last = performance.now();
    this.hitCtx = document.createElement('canvas').getContext('2d');
    this.buildSheet();
  }

  key(f) { return f[5].toFixed(1) + ',' + f[6].toFixed(1); }
  path(i) { return this.app.R.feature('buildings', i); }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.fiches)); } catch {} }

  // ---------- Toucher ----------
  tap(x, y) {
    const v = this.app.view;
    if (v.z < 2) { if (this.sel >= 0) this.close(); return; }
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
    if (best < 0 || bd > tol) { if (this.sel >= 0) this.close(); return; }
    this.open(best);
  }

  // Met le bâtiment en valeur : zoom pour qu'il occupe ~45 % de la largeur,
  // placé dans le tiers haut de l'écran, au-dessus de la fiche.
  open(i, fly = true) {
    this.sel = i;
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

  close() {
    if (this.sel < 0) return;
    this.sel = -1;
    this.app.ui.closeSheet();
    this.app.request();
  }

  // ---------- Fiche ----------
  buildSheet() {
    const $ = s => document.querySelector(s);
    this.el = { title: $('#fTitle'), facts: $('#fFacts'), name: $('#fName'), cat: $('#fCat'), addr: $('#fAddr'), notes: $('#fNotes') };
    this.el.cat.innerHTML = '<option value="">—</option>' + CATS.map(c => `<option>${c}</option>`).join('');
    $('#fSave').onclick = () => this.commit(true);
    $('#fDel').onclick = () => {
      const k = this.key(this.B[this.sel]);
      if (!this.fiches[k] || !confirm('Supprimer cette fiche ?')) return;
      this.fiches[k] = null; this.save(); delete this.fiches[k];
      this.fill(); this.app.request();
    };
    $('#fExport').onclick = () => this.app.ui.download(new Blob([JSON.stringify(this.fiches, null, 1)], { type: 'application/json' }), 'fiches.json');
    // Fermer la fiche désélectionne le bâtiment
    document.querySelector('#fiche .x').addEventListener('click', () => { this.sel = -1; this.app.request(); });
  }

  fill() {
    if (this.sel < 0) return;
    const f = this.B[this.sel], d = this.fiches[this.key(f)] || {};
    const area = this.area(f[0]);
    this.el.title.textContent = d.name || 'Bâtiment';
    this.el.facts.textContent = `≈ ${fmt(area)} m² au sol · ${fmt(f[8])} × ${fmt(f[9])} m`;
    this.el.name.value = d.name || ''; this.el.cat.value = d.cat || '';
    this.el.addr.value = d.addr || ''; this.el.notes.value = d.notes || '';
    document.querySelector('#fDel').hidden = !this.fiches[this.key(f)];
  }

  commit(closeAfter) {
    if (this.sel < 0) return;
    const k = this.key(this.B[this.sel]);
    const d = { name: this.el.name.value.trim(), cat: this.el.cat.value, addr: this.el.addr.value.trim(), notes: this.el.notes.value.trim() };
    if (!d.name && !d.cat && !d.addr && !d.notes) { delete this.fiches[k]; this.fiches[k] = null; }
    else this.fiches[k] = { ...d, t: new Date().toISOString().slice(0, 10) };
    this.save();
    if (this.fiches[k] === null) delete this.fiches[k];
    this.app.request();
    if (closeAfter) this.close(); else this.fill();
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

  // Lieux pour la recherche
  places() {
    const out = [];
    for (const [k, d] of Object.entries(this.fiches)) {
      const i = this.byKey.get(k);
      if (i == null || !d || !d.name) continue;
      const f = this.B[i];
      out.push({ name: d.name, kind: d.cat ? d.cat.toLowerCase() : 'fiche', x: f[5], y: f[6], open: () => this.open(i) });
    }
    return out;
  }

  // ---------- Dessin (par-dessus la carte, à chaque image) ----------
  draw(ctx, v, dpr, T) {
    const now = performance.now(), dt = Math.min(100, now - this.last); this.last = now;
    const target = this.sel >= 0 ? 1 : 0;
    this.a += (target - this.a) * Math.min(1, dt / 160);
    if (Math.abs(target - this.a) < 0.01) this.a = target;
    if (this.sel >= 0) this.shown = this.sel;
    const k = v.s * dpr, W = v.W * dpr, H = v.H * dpr;
    const world = () => ctx.setTransform(k, 0, 0, k, W / 2 - v.cx * k, H / 2 - v.cy * k);
    const accent = T.select?.accent || '#e0a21b', ink = T.labels.ink;

    // Repères des bâtiments qui ont une fiche
    if (v.z >= 3) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `italic 12.5px ${T.fonts.serif}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      for (const [key, d] of Object.entries(this.fiches)) {
        const i = this.byKey.get(key);
        if (i == null || !d || i === this.sel) continue;
        const f = this.B[i], x = (f[5] - v.cx) * v.s + v.W / 2, y = (f[6] - v.cy) * v.s + v.H / 2;
        if (x < -40 || y < -20 || x > v.W + 40 || y > v.H + 20) continue;
        ctx.fillStyle = accent; ctx.strokeStyle = ink; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); ctx.stroke();
        if (v.z >= 6 && d.name) {
          ctx.lineWidth = T.labels.haloPx; ctx.strokeStyle = alpha(T.labels.halo, 0.9); ctx.strokeText(d.name, x + 8, y);
          ctx.fillStyle = ink; ctx.fillText(d.name, x + 8, y);
        }
      }
    }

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
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return this.a !== target;
  }
}
