// Noms : placés en coordonnées écran (taille constante, toujours lisibles),
// collisions résolues par priorité avec fondu.
//  - forme (police, graisse, italique, capitales, espacement, couleur) : thème, section « text »
//  - taille et opacité par niveau de zoom : éditeur de zoom (lCommune / lCommuneA, etc.)
import { alpha } from './color.js?v=20261203011908';

export const fontCSS = (f, size) =>
  `${f.italic ? 'italic ' : ''}${f.caps === 'small' ? 'small-caps ' : ''}${f.weight || 400} ${size.toFixed(1)}px "${f.font}", Georgia, serif`;
export const caseOf = (f, s) => f.caps === 'upper' ? s.toLocaleUpperCase('fr') : s;

export class Labels {
  constructor(labels, annotations) {
    this.items = [];
    const chazay = labels.find(l => /^Chazay/.test(l.name));
    for (const l of labels) {
      const kind = l === chazay ? 'chief' : l.kind === 'commune' ? 'commune' : 'place';
      this.items.push({ ...l, kind, prio: kind === 'chief' ? 0 : kind === 'commune' ? 1 : 4, a: 0 });
    }
    this.items.sort((p, q) => p.prio - q.prio);
    this.river = annotations.river ? this.prepRiver(annotations.river) : null;
    this.widths = new Map();
    this.last = performance.now();
  }

  prepRiver(rv) {
    const p = rv.points, acc = [0];
    for (let i = 1; i < p.length; i++) acc.push(acc[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const total = acc[acc.length - 1], anchors = [];
    for (let s = rv.first ?? 900; s < total - 300; s += rv.every ?? 1700) anchors.push({ s, a: 0 });
    return { name: rv.name, p, acc, total, anchors };
  }

  at(R, s) {
    const { p, acc } = R;
    s = Math.max(0, Math.min(R.total, s));
    let lo = 0, hi = acc.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (acc[m] <= s) lo = m; else hi = m; }
    const t = (s - acc[lo]) / Math.max(1e-9, acc[hi] - acc[lo]);
    return [p[lo][0] + (p[hi][0] - p[lo][0]) * t, p[lo][1] + (p[hi][1] - p[lo][1]) * t];
  }

  // Style complet d'une catégorie au zoom courant
  style(kind, T, S) {
    const key = kind === 'chief' ? 'commune' : kind;
    const f = T.text[key], k = { commune: 'lCommune', place: 'lPlace', water: 'lWater' }[key];
    const size = S(k) * (kind === 'chief' ? (T.text.chiefScale || 1) : 1);
    return { f, size, alpha: S(k + 'A'), font: fontCSS(f, size) };
  }

  measure(ctx, text, font) {
    const key = font + '|' + text;
    let w = this.widths.get(key);
    if (!w) { ctx.font = font; w = [...text].map(ch => ctx.measureText(ch).width); this.widths.set(key, w); }
    return w;
  }

  // Dessine tous les noms ; renvoie true si un fondu est en cours.
  draw(ctx, v, dpr, T, S) {
    if (!T.labels.visible) return false;
    const now = performance.now(), dt = Math.min(100, now - this.last); this.last = now;
    const k = Math.min(1, dt / 160), placed = [];
    const hit = b => placed.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    const halo = S('labelHalo');
    let busy = false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';

    const jobs = [];
    for (const l of this.items) {
      const st = this.style(l.kind, T, S);
      let target = 0, box = null;
      const x = (l.x - v.cx) * v.s + v.W / 2, y = (l.y - v.cy) * v.s + v.H / 2;
      const text = caseOf(st.f, l.name);
      if (st.alpha > 0.01 && st.size > 1) {
        const ws = this.measure(ctx, text, st.font);
        const w = ws.reduce((a, b) => a + b, 0) + st.f.tracking * st.size * (ws.length - 1);
        box = [x - w / 2 - 4, y - st.size * 0.6, x + w / 2 + 4, y + st.size * 0.6];
        const onScreen = box[0] > 2 && box[2] < v.W - 2 && box[1] > 2 && box[3] < v.H - 2;
        if (onScreen && !hit(box)) { placed.push(box); target = st.alpha; }
      }
      l.a += (target - l.a) * k;
      if (Math.abs(target - l.a) > 0.01) busy = true; else l.a = target;
      if (l.a > 0.01 && box) jobs.push([l, st, text, x, y]);
    }

    // Rivière : nom répété le long du cours, posé sur la géométrie réelle
    if (this.river) {
      const st = this.style('water', T, S), text = caseOf(st.f, this.river.name);
      const ws = st.alpha > 0.01 && st.size > 1 ? this.measure(ctx, text, st.font) : null;
      const rjobs = [];
      for (const an of this.river.anchors) {
        let target = 0;
        if (ws) {
          const w = ws.reduce((a, b) => a + b, 0) + st.f.tracking * st.size * (ws.length - 1), wl = w / v.s;
          // Choisit, près de l'ancre, le tronçon le plus rectiligne
          let best = an.s, bs = 0;
          for (const d of [0, 120, -120, 260, -260, 420, -420, 600, -600]) {
            const s0 = an.s + d, a = this.at(this.river, s0 - wl / 2), b = this.at(this.river, s0 + wl / 2);
            const q = Math.hypot(b[0] - a[0], b[1] - a[1]) / wl;
            if (q > bs + 0.02) { bs = q; best = s0; }
          }
          if (bs >= 0.86) {
            an.cur = an.cur == null || Math.abs(an.cur - best) > 50 ? best : an.cur;
            const [wx, wy] = this.at(this.river, an.cur);
            const x = (wx - v.cx) * v.s + v.W / 2, y = (wy - v.cy) * v.s + v.H / 2;
            const box = [x - w / 2, y - w / 2.5, x + w / 2, y + w / 2.5];
            if (box[0] > 0 && box[2] < v.W && box[1] > 0 && box[3] < v.H && !hit(box)) { placed.push(box); target = st.alpha; }
            if (target > 0 || an.a > 0.01) rjobs.push([an, ws, w]);
          }
        }
        an.a += (target - an.a) * k;
        if (Math.abs(target - an.a) > 0.01) busy = true; else an.a = target;
      }
      for (const [an, ws, w] of rjobs) if (an.a > 0.01) this.drawRiver(ctx, v, st, text, T, halo, an, ws, w);
    }

    for (const [l, st, text, x, y] of jobs) this.text(ctx, text, x, y, st, l.a, T, halo);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return busy;
  }

  text(ctx, s, x, y, st, a, T, halo) {
    const ws = this.measure(ctx, s, st.font), chars = [...s], tr = st.f.tracking * st.size;
    const w = ws.reduce((p, q) => p + q, 0) + tr * (chars.length - 1);
    ctx.font = st.font; ctx.textAlign = 'left';
    const passes = halo > 0.05 ? ['stroke', 'fill'] : ['fill'];
    ctx.lineWidth = halo; ctx.strokeStyle = alpha(T.text.halo, a * 0.92); ctx.fillStyle = alpha(st.f.color, a);
    for (const pass of passes) {
      let cx = x - w / 2;
      chars.forEach((ch, i) => { ctx[pass + 'Text'](ch, cx, y); cx += ws[i] + tr; });
    }
  }

  drawRiver(ctx, v, st, text, T, halo, an, ws, w) {
    const R = this.river, size = st.size, tr = st.f.tracking * size, wl = w / v.s;
    const p0 = this.at(R, an.cur - wl / 2), p1 = this.at(R, an.cur + wl / 2);
    const flip = p1[0] < p0[0];
    ctx.font = st.font; ctx.textAlign = 'center';
    ctx.lineWidth = halo; ctx.strokeStyle = alpha(T.text.halo, an.a * 0.85); ctx.fillStyle = alpha(st.f.color, an.a);
    const off = size * 0.15;
    for (const pass of halo > 0.05 ? ['stroke', 'fill'] : ['fill']) {
      let d = 0;
      [...text].forEach((ch, i) => {
        const mid = (d + ws[i] / 2) / v.s;
        const s = flip ? an.cur + wl / 2 - mid : an.cur - wl / 2 + mid;
        const e = size * 0.9 / v.s, a = this.at(R, s - e), b = this.at(R, s + e), c = this.at(R, s);
        let ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        if (flip) ang += Math.PI;
        const x = (c[0] - v.cx) * v.s + v.W / 2, y = (c[1] - v.cy) * v.s + v.H / 2;
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        ctx[pass + 'Text'](ch, 0, -off - size * 0.55);
        ctx.restore();
        d += ws[i] + tr;
      });
    }
  }
}
