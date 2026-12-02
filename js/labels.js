// Étiquettes : placées en coordonnées écran (taille constante, toujours
// lisibles), apparition/disparition progressive selon le zoom, collisions
// résolues par priorité avec fondu.
import { fade } from './render.js?v=20261203005753';
import { alpha } from './color.js?v=20261203005753';

const lerp = (a, b, t) => a + (b - a) * t;

export class Labels {
  constructor(labels, annotations) {
    this.items = [];
    const chazay = labels.find(l => /^Chazay/.test(l.name));
    for (const l of labels) {
      const kind = l === chazay ? 'chief' : l.kind === 'commune' ? 'commune' : 'place';
      this.items.push({ ...l, kind, prio: kind === 'chief' ? 0 : kind === 'commune' ? 1 : 4, a: 0 });
    }
    for (const n of annotations.labels || [])
      this.items.push({ ...n, kind: 'annotation', prio: 3, a: 0 });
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

  style(kind, T) {
    const S = T.labels, F = T.fonts;
    return {
      chief: { ...S.commune, family: F.sc, scale: S.chiefScale },
      commune: { ...S.commune, family: F.sc, scale: 1 },
      place: { ...S.place, family: F.serif, italic: true, scale: 1 },
      annotation: { ...S.annotation, family: F.sc, scale: 1 },
      water: { ...S.water, family: F.serif, italic: true, scale: 1 },
    }[kind === 'chief' ? 'chief' : kind];
  }

  font(st, size) { return `${st.italic ? 'italic ' : ''}${st.weight ? st.weight + ' ' : ''}${size.toFixed(1)}px ${st.family}`; }

  measure(ctx, text, font) {
    const key = font + '|' + text;
    let w = this.widths.get(key);
    if (!w) { ctx.font = font; w = [...text].map(ch => ctx.measureText(ch).width); this.widths.set(key, w); }
    return w;
  }

  // Dessine toutes les étiquettes ; renvoie true si un fondu est en cours.
  draw(ctx, v, dpr, T, S = () => 1) {
    this.S = S;
    const SK = { chief: 'lCommune', commune: 'lCommune', place: 'lPlace', annotation: 'lAnnotation', water: 'lWater' };
    if (!T.labels.visible) return false;
    const now = performance.now(), dt = Math.min(100, now - this.last); this.last = now;
    const k = Math.min(1, dt / 160), z = v.z, placed = [];
    const hit = b => placed.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    let busy = false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';

    const jobs = [];
    const rule = (kind) => kind === 'chief' || kind === 'commune' ? T.labels.commune : kind === 'place' ? T.labels.place : T.labels[kind];
    for (const l of this.items) {
      const R = rule(l.kind), st = this.style(l.kind, T);
      let za = fade(z, R.in) * (R.out ? 1 - fade(z, R.out) : 1);
      if (l.kind === 'chief' && R.chiefOut) za = 1 - fade(z, R.chiefOut);
      const m = S(SK[l.kind]);
      if (m < 0.05) za = 0;
      let target = 0, box = null, size = 0;
      const x = (l.x - v.cx) * v.s + v.W / 2, y = (l.y - v.cy) * v.s + v.H / 2;
      if (za > 0.01) {
        size = lerp(st.size[0], st.size[1], fade(z, R.grow)) * st.scale * m;
        const ws = this.measure(ctx, l.name, this.font(st, size));
        const w = ws.reduce((a, b) => a + b, 0) + st.tracking * size * (ws.length - 1);
        box = [x - w / 2 - 4, y - size * 0.6, x + w / 2 + 4, y + size * 0.6];
        const onScreen = box[0] > 2 && box[2] < v.W - 2 && box[1] > 2 && box[3] < v.H - 2;
        if (onScreen && !hit(box)) { placed.push(box); target = za; }
      }
      l.a += (target - l.a) * k;
      if (Math.abs(target - l.a) > 0.01) busy = true; else l.a = target;
      if (l.a > 0.01 && box) jobs.push([l, st, size, x, y]);
    }

    // Rivière : nom répété le long du cours, posé sur la géométrie réelle
    const rjobs = [];
    if (this.river && T.labels.water) {
      const R = T.labels.water, st = this.style('water', T);
      const mw = S('lWater'), za = mw < 0.05 ? 0 : fade(z, R.in) * (1 - fade(z, R.out));
      const size = lerp(st.size[0], st.size[1], fade(z, R.grow)) * mw;
      const ws = za > 0.01 ? this.measure(ctx, this.river.name, this.font(st, size)) : null;
      for (const an of this.river.anchors) {
        let target = 0;
        if (ws) {
          // Choisit, près de l'ancre, le tronçon le plus rectiligne
          const wl = (ws.reduce((a, b) => a + b, 0) + st.tracking * size * (ws.length - 1)) / v.s;
          let best = an.s, bs = 0;
          for (const d of [0, 120, -120, 260, -260, 420, -420, 600, -600]) {
            const s0 = an.s + d, a = this.at(this.river, s0 - wl / 2), b = this.at(this.river, s0 + wl / 2);
            const q = Math.hypot(b[0] - a[0], b[1] - a[1]) / wl;
            if (q > bs + 0.02) { bs = q; best = s0; }
          }
          if (bs < 0.86) { an.a += (0 - an.a) * k; if (an.a > 0.01) busy = true; continue; }
          an.cur = an.cur == null || Math.abs(an.cur - best) > 50 ? best : an.cur;
          const [wx, wy] = this.at(this.river, an.cur);
          const x = (wx - v.cx) * v.s + v.W / 2, y = (wy - v.cy) * v.s + v.H / 2;
          const w = ws.reduce((a, b) => a + b, 0) + st.tracking * size * (ws.length - 1);
          const box = [x - w / 2, y - w / 2.5, x + w / 2, y + w / 2.5];
          if (box[0] > 0 && box[2] < v.W && box[1] > 0 && box[3] < v.H && !hit(box)) { placed.push(box); target = za; rjobs.push([an, ws, w, size]); }
          else if (an.a > 0.01) rjobs.push([an, ws, w, size]);
        }
        an.a += (target - an.a) * k;
        if (Math.abs(target - an.a) > 0.01) busy = true; else an.a = target;
      }
      for (const [an, ws, w, size] of rjobs) if (an.a > 0.01) this.drawRiver(ctx, v, st, T, an, ws, w, size);
    }

    for (const [l, st, size, x, y] of jobs) {
      const ws = this.measure(ctx, l.name, this.font(st, size));
      this.text(ctx, l.name, ws, x, y, st, size, l.a, T, l.kind === 'chief' || l.kind === 'commune' ? T.labels.ink : st.color);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return busy;
  }

  text(ctx, s, ws, x, y, st, size, a, T, color) {
    const chars = [...s], tr = st.tracking * size;
    const w = ws.reduce((p, q) => p + q, 0) + tr * (chars.length - 1);
    ctx.font = this.font(st, size);
    ctx.textAlign = 'left';
    ctx.lineWidth = T.labels.haloPx * (this.S ? this.S('labelHalo') : 1);
    ctx.strokeStyle = alpha(T.labels.halo, a * 0.92);
    ctx.fillStyle = alpha(color, a);
    for (const pass of ['stroke', 'fill']) {
      let cx = x - w / 2;
      chars.forEach((ch, i) => { ctx[pass + 'Text'](ch, cx, y); cx += ws[i] + tr; });
    }
  }

  drawRiver(ctx, v, st, T, an, ws, w, size) {
    const R = this.river, tr = st.tracking * size, wl = w / v.s; // longueur en unités monde
    const p0 = this.at(R, an.cur - wl / 2), p1 = this.at(R, an.cur + wl / 2);
    const flip = p1[0] < p0[0];
    ctx.font = this.font(st, size); ctx.textAlign = 'center';
    ctx.lineWidth = T.labels.haloPx * (this.S ? this.S('labelHalo') : 1);
    ctx.strokeStyle = alpha(T.labels.halo, an.a * 0.85);
    ctx.fillStyle = alpha(st.color, an.a);
    const off = size * 0.15;
    for (const pass of ['stroke', 'fill']) {
      let d = 0;
      [...R.name].forEach((ch, i) => {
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
