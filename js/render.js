// Rendu Canvas de la géographie. Aucune donnée n'est modifiée : le thème ne
// fait que décider COMMENT dessiner chaque entité réelle.
import { mix, alpha, shade, rgb } from './color.js?v=20261203000046';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const fade = (z, r) => r ? clamp((z - r[0]) / (r[1] - r[0]), 0, 1) : 1;

function rng(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const hash = i => { let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return (h ^ h >>> 16) >>> 0; };

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

// --- Index spatial : grille de cellules, chaque cellule a sa boîte réelle ---
class Grid {
  constructor(feats, size = 500) {
    this.feats = feats;
    const m = new Map();
    feats.forEach((f, i) => {
      const key = Math.floor((f[1] + f[3]) / 2 / size) + ':' + Math.floor((f[2] + f[4]) / 2 / size);
      let c = m.get(key);
      if (!c) m.set(key, c = { idx: [], bb: [Infinity, Infinity, -Infinity, -Infinity], paths: {} });
      c.idx.push(i);
      c.bb[0] = Math.min(c.bb[0], f[1]); c.bb[1] = Math.min(c.bb[1], f[2]);
      c.bb[2] = Math.max(c.bb[2], f[3]); c.bb[3] = Math.max(c.bb[3], f[4]);
    });
    this.cells = [...m.values()];
  }
  visible(r, pad = 0) {
    return this.cells.filter(c => c.bb[0] - pad < r[2] && c.bb[2] + pad > r[0] && c.bb[1] - pad < r[3] && c.bb[3] + pad > r[1]);
  }
  // Path2D regroupant les entités de la cellule (éventuellement filtrées).
  path(c, key = 'all', keep) {
    let p = c.paths[key];
    if (!p) {
      const ids = keep ? c.idx.filter(keep) : c.idx;
      p = c.paths[key] = ids.length ? new Path2D(ids.map(i => this.feats[i][0]).join('')) : null;
    }
    return p;
  }
}

const inRect = (f, r, pad = 0) => f[1] - pad < r[2] && f[3] + pad > r[0] && f[2] - pad < r[3] && f[4] + pad > r[1];

export class Renderer {
  constructor(geo, annotations) {
    this.geo = geo;
    this.b = geo.meta.bounds;
    this.L = geo.layers;
    this.ann = annotations;
    this.grid = {};
    for (const k in this.L) this.grid[k] = new Grid(this.L[k]);
    this.fpath = new Map();
    // Tons et appartenance au centre historique (dérivés, déterministes)
    const H = annotations.historic;
    const inHist = f => H && ((f[5] - H.cx) / H.rx) ** 2 + ((f[6] - H.cy) / H.ry) ** 2 <= 1;
    this.bHist = this.L.buildings.map(inHist);
    this.patterns = new Map();
  }

  setTheme(theme) { this.T = theme; this.patterns.clear(); }

  feature(layer, i) {
    const key = layer + i;
    let p = this.fpath.get(key);
    if (!p) { p = new Path2D(this.L[layer][i][0]); this.fpath.set(key, p); }
    return p;
  }

  // ------------------------------------------------------------------
  // Dessin complet (générateur : rend la main régulièrement pour ne
  // jamais bloquer le fil principal plus de quelques millisecondes).
  // ctx : contexte cible ; v : {cx, cy, k (px appareil / unité), W, H (px appareil)} ;
  // kFit : échelle « vue d'ensemble » en px appareil, pour le zoom sémantique.
  *draw(ctx, v, kFit) {
    // Chaque rendu a son propre état : plusieurs rendus peuvent s'entrelacer.
    yield* Object.create(this)._draw(ctx, v, kFit);
  }

  *_draw(ctx, v, kFit) {
    const T = this.T, Ly = T.layers, z = v.k / kFit, k = v.k, px = 1 / k;
    const r = [v.cx - v.W / 2 / k, v.cy - v.H / 2 / k, v.cx + v.W / 2 / k, v.cy + v.H / 2 / k];
    const [bx, by, bw, bh] = this.b;
    this.ctx = ctx; this.z = z; this.k = k; this.r = r; this.dpr = v.dpr;
    const S = this.S = this.scales.reader(z); // réglages par niveau de zoom

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = T.paper.table;
    ctx.fillRect(0, 0, v.W, v.H);
    ctx.setTransform(k, 0, 0, k, v.W / 2 - v.cx * k, v.H / 2 - v.cy * k);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    // Feuille : papier + marbrure très légère
    ctx.save();
    ctx.beginPath(); ctx.rect(bx, by, bw, bh); ctx.clip();
    ctx.fillStyle = T.paper.color; ctx.fillRect(bx, by, bw, bh);
    if (T.paper.mottle > 0) {
      ctx.globalAlpha = T.paper.mottle;
      ctx.fillStyle = this.pattern('mottle', 1, () => this.mottleTile(), 1400);
      ctx.fillRect(bx, by, bw, bh);
      ctx.globalAlpha = 1;
    }
    yield;

    // --- Champs : ton légèrement varié par parcelle ---
    const F = Ly.fields;
    if (F.visible) {
      const n = 5;
      for (const c of this.grid.fields.visible(r)) {
        for (let t = 0; t < n; t++) {
          const p = this.grid.fields.path(c, 't' + t, i => hash(i) % n === t);
          if (!p) continue;
          ctx.fillStyle = shade(F.fill, (t - 2) / 2 * F.jitter);
          ctx.fill(p, 'evenodd');
        }
        if (F.width > 0) { ctx.strokeStyle = F.stroke; ctx.lineWidth = F.width * S('outlines') * this.dpr * px; ctx.stroke(this.grid.fields.path(c)); }
        yield;
      }
    }

    // --- Vignes : aplat puis rangs orientés selon la parcelle réelle ---
    const V = Ly.vines;
    if (V.visible) {
      const rows = S('vineRows');
      for (const c of this.grid.vines.visible(r)) {
        const p = this.grid.vines.path(c);
        ctx.fillStyle = V.fill; ctx.fill(p, 'evenodd');
        if (rows > 0) for (const i of c.idx) if (inRect(this.L.vines[i], r)) this.vineRows(i, rows);
        if (V.width > 0) { ctx.strokeStyle = V.stroke; ctx.lineWidth = V.width * S('outlines') * this.dpr * px; ctx.stroke(p); }
        yield;
      }
    }

    // --- Forêts : aplat, frondaisons illustrées, ombre de lisière ---
    const Fo = Ly.forest;
    if (Fo.visible) {
      const trees = S('trees');
      for (const c of this.grid.forest.visible(r)) {
        const p = this.grid.forest.path(c);
        ctx.fillStyle = Fo.fill; ctx.fill(p, 'evenodd');
        if (trees > 0) {
          ctx.globalAlpha = trees;
          ctx.fillStyle = this.treePattern();
          ctx.fill(p, 'evenodd');
          ctx.globalAlpha = 1;
        }
        if (Fo.edge > 0) {
          ctx.save(); ctx.clip(p, 'evenodd');
          ctx.strokeStyle = alpha(Fo.stroke, Fo.edge);
          ctx.lineWidth = Math.max(9, 5 * this.dpr * px); ctx.stroke(p);
          ctx.restore();
        }
        if (Fo.width > 0) { ctx.strokeStyle = Fo.stroke; ctx.lineWidth = Fo.width * S('outlines') * this.dpr * px; ctx.stroke(p); }
        yield;
      }
    }

    // --- Centre historique : lavis doré discret (interprétation, cf. annotations) ---
    const H = this.ann.historic, Hs = T.historic;
    if (H && Hs.visible && Hs.washAlpha > 0) {
      ctx.save();
      ctx.translate(H.cx, H.cy); ctx.scale(1, H.ry / H.rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, H.rx * 1.35);
      g.addColorStop(0, alpha(Hs.wash, Hs.washAlpha));
      g.addColorStop(0.65, alpha(Hs.wash, Hs.washAlpha * 0.6));
      g.addColorStop(1, alpha(Hs.wash, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, H.rx * 1.35, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // --- Eau : plans d'eau avec lignes de rivage gravées ---
    const W = Ly.water;
    if (W.visible) {
      const lining = fade(z, T.lod.waterLining);
      for (const c of this.grid.water.visible(r)) {
        const p = this.grid.water.path(c);
        ctx.fillStyle = W.fill; ctx.fill(p, 'evenodd');
        if (lining > 0) {
          ctx.save(); ctx.clip(p, 'evenodd');
          const t = 0.9 * this.dpr * px;
          for (const d of [14, 8, 4]) {
            const dd = Math.max(d, 4 * this.dpr * px * d / 4);
            ctx.strokeStyle = alpha(W.lines, 0.55 * lining); ctx.lineWidth = dd * 2; ctx.stroke(p);
            ctx.strokeStyle = W.fill; ctx.lineWidth = dd * 2 - t * 2; ctx.stroke(p);
          }
          ctx.restore();
        }
        if (W.width > 0) { ctx.strokeStyle = W.stroke; ctx.lineWidth = W.width * S('outlines') * this.dpr * px; ctx.stroke(p); }
        yield;
      }
    }

    // --- Lignes : cours d'eau, chemins, rail, routes ---
    // Épaisseur : valeur du thème × réglage du niveau de zoom (0 = masqué)
    const lw = (L, key) => { const m = S(key); return m <= 0.001 ? 0 : Math.max(L.width * m, L.minPx * Math.min(1, m) * this.dpr * px); };
    const WL = Ly.waterlines;
    if (WL.visible && lw(WL, 'waterlines') > 0) {
      const w = lw(WL, 'waterlines');
      const cells = this.grid.waterlines.visible(r, w);
      ctx.strokeStyle = WL.stroke; ctx.lineWidth = w + 1.6 * this.dpr * px;
      for (const c of cells) ctx.stroke(this.grid.waterlines.path(c));
      if (w * k > 2.5) {
        ctx.strokeStyle = WL.fill; ctx.lineWidth = w;
        for (const c of cells) ctx.stroke(this.grid.waterlines.path(c));
      }
      yield;
    }

    const P = Ly.paths;
    if (P.visible && lw(P, 'paths') > 0) {
      const a = fade(z, T.lod.paths);
      if (a > 0) {
        ctx.globalAlpha = a;
        ctx.strokeStyle = P.stroke; ctx.lineWidth = lw(P, 'paths');
        ctx.setLineDash(P.dash.map(d => d * this.dpr * px * Math.min(2.2, Math.max(1, z / 6))));
        for (const c of this.grid.paths.visible(r)) ctx.stroke(this.grid.paths.path(c));
        ctx.setLineDash([]); ctx.globalAlpha = 1;
      }
      yield;
    }

    const R = Ly.rail;
    if (R.visible && lw(R, 'rail') > 0) {
      const w = lw(R, 'rail'), cells = this.grid.rail.visible(r, w);
      ctx.strokeStyle = R.stroke; ctx.lineWidth = w;
      for (const c of cells) ctx.stroke(this.grid.rail.path(c));
      if (w * k > 3) {
        ctx.lineCap = 'butt';
        ctx.strokeStyle = R.fill; ctx.lineWidth = w * 0.45;
        ctx.setLineDash([w * 2.2, w * 2.2]);
        for (const c of cells) ctx.stroke(this.grid.rail.path(c));
        ctx.setLineDash([]); ctx.lineCap = 'round';
      }
      yield;
    }

    // Routes : tous les liserés d'abord, puis les chaussées (carrefours propres)
    const roads = ['roads', 'major'].filter(n => Ly[n].visible && lw(Ly[n], n) > 0);
    const cellsOf = {};
    for (const n of roads) cellsOf[n] = this.grid[n].visible(r, lw(Ly[n], n));
    for (const n of roads) {
      const L = Ly[n], w = lw(L, n);
      ctx.strokeStyle = L.stroke; ctx.lineWidth = w + 2 * L.casingPx * this.dpr * px;
      for (const c of cellsOf[n]) ctx.stroke(this.grid[n].path(c));
      yield;
    }
    for (const n of roads) {
      const L = Ly[n], w = lw(L, n);
      if (w * k < 1.2) continue;
      const hist = H && Hs.visible ? Hs.paving : null;
      ctx.strokeStyle = L.fill; ctx.lineWidth = w;
      for (const c of cellsOf[n]) ctx.stroke(this.grid[n].path(c));
      if (hist && n === 'roads' && z > 3) {
        ctx.save(); ctx.beginPath(); ctx.ellipse(H.cx, H.cy, H.rx, H.ry, 0, 0, Math.PI * 2); ctx.clip();
        ctx.strokeStyle = hist; ctx.lineWidth = w * 0.92;
        for (const c of cellsOf[n]) ctx.stroke(this.grid[n].path(c));
        ctx.restore();
      }
      yield;
    }

    // --- Bâtiments ---
    const B = Ly.buildings;
    if (B.visible) {
      const a = S('bOpacity');
      if (a > 0.001) yield* this.buildings(a);
    }

    // Cadre de la feuille (double filet)
    ctx.restore();
    ctx.strokeStyle = T.paper.frame;
    ctx.lineWidth = 1.2 * this.dpr * px;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.lineWidth = 0.6 * this.dpr * px;
    const o = 5 * this.dpr * px;
    ctx.strokeRect(bx - o, by - o, bw + 2 * o, bh + 2 * o);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  *buildings(a) {
    const ctx = this.ctx, T = this.T, B = T.layers.buildings, Hs = T.historic, z = this.z, k = this.k, px = 1 / k, r = this.r;
    const G = this.grid.buildings, hist = this.bHist, histOn = Hs.visible && this.ann.historic;
    const cells = G.visible(r);
    const n = 4;
    const tone = i => hash(i + 7) % n;
    ctx.globalAlpha = a;

    // Ombre portée (lumière nord-ouest, convention des cartes anciennes)
    const S = this.S, sh = S('bShadow');
    if (sh > 0) {
      const [ox, oy] = B.shadowOffset;
      const m = Math.max(1, 1.2 * this.dpr * px / Math.hypot(ox, oy));
      ctx.save(); ctx.translate(ox * m, oy * m);
      ctx.fillStyle = alpha(B.shadow, sh);
      for (const c of cells) ctx.fill(G.path(c), 'evenodd');
      ctx.restore();
      yield;
    }

    // Fusion / arrondi : morphologie sur image, géométrie source intacte
    const dm = S('bMerge') * k, dr = S('bRound') * k;
    if (dm >= 0.75 || dr >= 0.75) {
      ctx.globalAlpha = 1;
      this.morph(cells, a, S('bMerge'), dm, dr, tone, n);
      return;
    }

    for (const c of cells) {
      for (let t = 0; t < n; t++) {
        const p = G.path(c, 't' + t, i => tone(i) === t && !(histOn && hist[i]));
        if (p) { ctx.fillStyle = shade(B.fill, (t - 1.5) / 1.5 * B.jitter); ctx.fill(p, 'evenodd'); }
      }
      if (histOn) {
        const p = G.path(c, 'h', i => hist[i]);
        if (p) { ctx.fillStyle = Hs.roof; ctx.fill(p, 'evenodd'); }
      }
      yield;
    }

    // Toitures : pans dessinés dans le rectangle orienté de chaque emprise
    // réelle, puis découpés par l'emprise elle-même (géométrie intacte).
    const roofs = S('bRoofs');
    if (roofs > 0) {
      const L = this.L.buildings;
      let budget = 0;
      for (const c of cells) {
        for (const i of c.idx) {
          const f = L[i];
          if (!inRect(f, r) || f[10] < 0.72 || f[11] > 16 || f[8] < 3.5) continue;
          this.roof(f, i, roofs, histOn && hist[i]);
          if (++budget % 60 === 0) yield;
        }
      }
    }

    const ol = S('bOutline');
    if (ol > 0 && B.width > 0) {
      ctx.lineWidth = B.width * this.dpr * px * clamp(z / 8, 0.6, 1.4);
      for (const c of cells) {
        const ink = B.stroke;
        ctx.strokeStyle = alpha(ink, ol);
        const p = histOn ? G.path(c, 'nh', i => !hist[i]) : G.path(c);
        if (p) ctx.stroke(p);
        if (histOn) {
          const q = G.path(c, 'h', i => hist[i]);
          if (q) { ctx.strokeStyle = alpha(Hs.ink, ol); ctx.lineWidth *= 1.25; ctx.stroke(q); ctx.lineWidth /= 1.25; }
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  // Fermeture (fusion à distance d) puis ouverture (arrondi r), en pixels :
  //  - dilatation exacte par le tracé vectoriel (trait rond de largeur 2d) ;
  //  - érosion = intersection de copies décalées sur un cercle (destination-in) ;
  //  - dilatation de l'ouverture = union de copies décalées (source-over).
  morph(cells, a, mergeW, dm, dr, tone, n) {
    const ctx = this.ctx, T = this.T, B = T.layers.buildings, Hs = T.historic, G = this.grid.buildings;
    const hist = this.bHist, histOn = Hs.visible && this.ann.historic;
    // Demi-résolution dès que les rayons dépassent quelques pixels :
    // 4× moins de pixels, contours lissés au ré-agrandissement.
    const q = Math.max(dm, dr) > 5 ? 0.5 : 1;
    dm *= q; dr *= q;
    const W = Math.ceil(ctx.canvas.width * q), H = Math.ceil(ctx.canvas.height * q);
    const A = this.surface('mA', W, H), Bc = this.surface('mB', W, H);
    const gA = A.getContext('2d'), gB = Bc.getContext('2d');
    for (const g of [gA, gB]) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, W, H); }
    const m = ctx.getTransform(); gA.setTransform(m.a * q, 0, 0, m.d * q, m.e * q, m.f * q);
    gA.lineJoin = 'round'; gA.lineCap = 'round';
    const paint = (p, color) => {
      gA.fillStyle = color; gA.fill(p, 'evenodd');
      if (dm >= 0.75) { gA.strokeStyle = color; gA.lineWidth = mergeW * 2; gA.stroke(p); }
    };
    for (const c of cells) {
      const p = histOn ? G.path(c, 'nh', i => !hist[i]) : G.path(c);
      if (p) paint(p, B.fill);
      if (histOn) { const h = G.path(c, 'h', i => hist[i]); if (h) paint(h, Hs.roof); }
    }
    gA.setTransform(1, 0, 0, 1, 0, 0);
    const ring = (rad, steps) => Array.from({ length: steps }, (_, i) => [Math.cos(i / steps * 2 * Math.PI) * rad, Math.sin(i / steps * 2 * Math.PI) * rad]);
    const steps = rad => Math.max(8, Math.min(48, Math.round(rad * 2 * Math.PI / 1.5)));
    // src -> dst : érosion (intersection) de rayon rad
    const erode = (src, dst, rad) => {
      const g = dst.getContext('2d');
      g.globalCompositeOperation = 'copy'; g.drawImage(src, 0, 0);
      g.globalCompositeOperation = 'destination-in';
      for (const [dx, dy] of ring(rad, steps(rad))) g.drawImage(src, dx, dy);
      g.globalCompositeOperation = 'source-over';
    };
    // src -> dst : dilatation (union) de rayon rad
    const dilate = (src, dst, rad) => {
      const g = dst.getContext('2d');
      g.globalCompositeOperation = 'copy'; g.drawImage(src, 0, 0);
      g.globalCompositeOperation = 'source-over';
      for (const [dx, dy] of [...ring(rad, steps(rad)), ...ring(rad / 2, 8)]) g.drawImage(src, dx, dy);
    };
    let cur = A, other = Bc;
    if (dm >= 0.75) { erode(cur, other, dm); [cur, other] = [other, cur]; }
    if (dr >= 0.75) {
      erode(cur, other, dr); [cur, other] = [other, cur];
      dilate(cur, other, dr); [cur, other] = [other, cur];
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = a;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(cur, 0, 0, W / q, H / q);
    ctx.restore();
  }

  surface(name, w, h) {
    const root = Object.getPrototypeOf(this), key = name + w + 'x' + h;
    root.surfaces ??= new Map();
    let c = root.surfaces.get(key);
    if (!c) { c = canvas(w, h); root.surfaces.set(key, c); }
    return c;
  }

  roof(f, i, a, isHist) {
    const ctx = this.ctx, B = this.T.layers.buildings;
    const [cx, cy, t, L, W] = [f[5], f[6], f[7], f[8], f[9]];
    const ux = Math.cos(t), uy = Math.sin(t), vx = -uy, vy = ux;
    const P = (u, v) => [cx + ux * u + vx * v, cy + uy * u + vy * v];
    const hl = L / 2, hw = W / 2;
    // Toit à croupes si le plan est trapu, à deux pans s'il est allongé.
    const ridge = L / W < 1.7 ? Math.max(0, hl - hw) : hl;
    const A = P(-hl, -hw), Bq = P(hl, -hw), C = P(hl, hw), D = P(-hl, hw), R1 = P(-ridge, 0), R2 = P(ridge, 0);
    const facets = [[[A, Bq, R2, R1], -vx, -vy], [[D, C, R2, R1], vx, vy]];
    if (ridge < hl) facets.push([[A, D, R1], -ux, -uy], [[Bq, C, R2], ux, uy]);
    const lx = -0.6, ly = -0.8; // vers la lumière (nord-ouest)
    ctx.save();
    ctx.clip(this.feature('buildings', i), 'evenodd');
    for (const [poly, nx, ny] of facets) {
      const d = nx * lx + ny * ly;
      ctx.fillStyle = d > 0 ? alpha(B.roofLight, d * a * B.roofContrast) : alpha(B.roofDark, -d * a * B.roofContrast * 0.85);
      ctx.beginPath(); poly.forEach((p, j) => j ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = alpha(isHist ? this.T.historic.ink : B.stroke, 0.55 * a);
    ctx.lineWidth = 0.45 * this.dpr / this.k * Math.min(2, this.z / 10);
    ctx.beginPath(); ctx.moveTo(...R1); ctx.lineTo(...R2);
    if (ridge < hl) { ctx.moveTo(...A); ctx.lineTo(...R1); ctx.lineTo(...D); ctx.moveTo(...Bq); ctx.lineTo(...R2); ctx.lineTo(...C); }
    ctx.stroke();
    ctx.restore();
  }

  vineRows(i, a) {
    const ctx = this.ctx, V = this.T.layers.vines, f = this.L.vines[i];
    const t = f[5], ux = Math.cos(t), uy = Math.sin(t), nx = -uy, ny = ux;
    const sp = V.spacing;
    const xs = [f[1], f[3]], ys = [f[2], f[4]];
    let n0 = Infinity, n1 = -Infinity, u0 = Infinity, u1 = -Infinity;
    for (const x of xs) for (const y of ys) {
      const n = x * nx + y * ny, u = x * ux + y * uy;
      n0 = Math.min(n0, n); n1 = Math.max(n1, n); u0 = Math.min(u0, u); u1 = Math.max(u1, u);
    }
    ctx.save();
    ctx.clip(this.feature('vines', i), 'evenodd');
    ctx.strokeStyle = alpha(V.rows, a);
    const stocks = this.k * sp > 9;
    ctx.lineWidth = stocks ? 0.9 : Math.min(0.9, sp * 0.4);
    if (stocks) { ctx.setLineDash([0.01, 1.1]); ctx.lineWidth = 0.75; }
    ctx.beginPath();
    for (let n = Math.ceil(n0 / sp) * sp; n <= n1; n += sp) {
      ctx.moveTo(ux * u0 + nx * n, uy * u0 + ny * n);
      ctx.lineTo(ux * u1 + nx * n, uy * u1 + ny * n);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // ------------------------------------------------------------------
  // Motifs (générés une fois par palier de résolution)
  pattern(name, bucket, make, worldSize) {
    const key = name + ':' + bucket;
    let p = this.patterns.get(key);
    if (!p) {
      const tile = make();
      p = this.ctx.createPattern(tile, 'repeat');
      p.setTransform(new DOMMatrix().scale(worldSize / tile.width));
      this.patterns.set(key, p);
    }
    return p;
  }

  treePattern() {
    const Fo = this.T.layers.forest, size = Fo.crown * 9;
    const px = clamp(2 ** Math.ceil(Math.log2(size * this.k)), 32, 512);
    return this.pattern('trees', px, () => this.treeTile(px, size), size);
  }

  treeTile(px, size) {
    const Fo = this.T.layers.forest;
    const c = canvas(px, px), g = c.getContext('2d'), s = px / size, rnd = rng(42);
    const crowns = [];
    // Échantillonnage de type « disque de Poisson » simplifié
    for (let n = 0; n < 400 && crowns.length < 46; n++) {
      const x = rnd() * size, y = rnd() * size, r = Fo.crown * (0.38 + rnd() * 0.3);
      if (crowns.every(q => {
        const dx = Math.min(Math.abs(q[0] - x), size - Math.abs(q[0] - x));
        const dy = Math.min(Math.abs(q[1] - y), size - Math.abs(q[1] - y));
        return Math.hypot(dx, dy) > (q[2] + r) * 0.82;
      })) crowns.push([x, y, r]);
    }
    crowns.sort((a, b) => a[1] - b[1]);
    const each = f => { for (const [x, y, r] of crowns) for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) f(x + ox, y + oy, r); };
    g.scale(s, s);
    g.fillStyle = alpha(Fo.shadow, 0.55);
    each((x, y, r) => { g.beginPath(); g.arc(x + r * 0.35, y + r * 0.45, r * 1.02, 0, 7); g.fill(); });
    each((x, y, r) => {
      g.fillStyle = Fo.canopy; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.fillStyle = alpha(Fo.canopyLight, 0.75); g.beginPath(); g.arc(x - r * 0.28, y - r * 0.3, r * 0.52, 0, 7); g.fill();
      g.strokeStyle = alpha(Fo.shadow, 0.6); g.lineWidth = Math.max(0.12, 0.7 / s); g.beginPath(); g.arc(x, y, r, 0.1, 2.6); g.stroke();
    });
    return c;
  }

  mottleTile() {
    const n = 24, c0 = canvas(n * 3, n * 3), g0 = c0.getContext('2d'), rnd = rng(7);
    const cells = [];
    for (let i = 0; i < n * n; i++) cells.push(rnd());
    for (let ty = 0; ty < 3; ty++) for (let tx = 0; tx < 3; tx++)
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const v = cells[y * n + x];
        g0.fillStyle = `rgba(${v > .5 ? 255 : 90},${v > .5 ? 250 : 70},${v > .5 ? 235 : 40},${Math.abs(v - .5) * 1.6})`;
        g0.fillRect(tx * n + x, ty * n + y, 1, 1);
      }
    const out = canvas(256, 256), g = out.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(c0, n, n, n, n, -256 / n * 0.5, -256 / n * 0.5, 256 + 256 / n, 256 + 256 / n);
    return out;
  }
}

// Grain de papier fixe à l'écran (très léger), partagé par le compositeur.
export function grainTile() {
  const c = canvas(128, 128), g = c.getContext('2d'), d = g.createImageData(128, 128), rnd = rng(3);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = rnd();
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v > 0.5 ? 255 : 40;
    d.data[i + 3] = Math.abs(v - 0.5) * 90;
  }
  g.putImageData(d, 0, 0);
  return c;
}
