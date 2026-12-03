// Itinéraire GPS rose : plus court chemin (A*) sur le réseau réel de la carte
// (axes, rues, chemins). Les voies OSM partagent leurs nœuds aux carrefours :
// des coordonnées identiques (au décimètre) sont donc un même nœud du graphe.
const LAYERS = { major: 1, roads: 1, paths: 1.15 }; // coût relatif (chemins légèrement pénalisés)
const PINK = '#ff2d8f';

export class Router {
  constructor(geo) { this.geo = geo; this.g = null; this.path = null; this.key = ''; this.last = 0; }

  // Construction du graphe, une seule fois, à la première demande
  build() {
    const ids = new Map(), X = [], Y = [], adj = [];
    const node = (x, y) => {
      const k = Math.round(x * 10) + ',' + Math.round(y * 10);
      let i = ids.get(k);
      if (i == null) { i = X.length; ids.set(k, i); X.push(x); Y.push(y); adj.push([]); }
      return i;
    };
    const re = /M|(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g;
    for (const [layer, cost] of Object.entries(LAYERS)) {
      for (const f of this.geo.layers[layer] || []) {
        let prev = -1, m;
        re.lastIndex = 0;
        while ((m = re.exec(f[0]))) {
          if (m[0] === 'M') { prev = -1; continue; }
          const i = node(+m[1], +m[2]);
          if (prev >= 0 && prev !== i) {
            const w = Math.hypot(X[i] - X[prev], Y[i] - Y[prev]) * cost;
            adj[prev].push(i, w); adj[i].push(prev, w);
          }
          prev = i;
        }
      }
    }
    // grille pour trouver le nœud le plus proche
    const cell = 60, grid = new Map();
    for (let i = 0; i < X.length; i++) {
      const k = Math.floor(X[i] / cell) + ':' + Math.floor(Y[i] / cell);
      let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(i);
    }
    this.g = { X, Y, adj, grid, cell };
  }

  nearest(x, y) {
    const { X, Y, grid, cell } = this.g, cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    let best = -1, bd = Infinity;
    for (let r = 0; r < 12 && (best < 0 || r < 2); r++) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        for (const n of grid.get((cx + i) + ':' + (cy + j)) || []) {
          const d = Math.hypot(X[n] - x, Y[n] - y);
          if (d < bd) { bd = d; best = n; }
        }
      }
    }
    return best;
  }

  // A* avec tas binaire ; renvoie la liste des nœuds ou null
  astar(s, t) {
    const { X, Y, adj } = this.g, n = X.length;
    const gs = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), shut = new Uint8Array(n);
    const heap = [], push = (f, i) => { heap.push([f, i]); let c = heap.length - 1; while (c) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
    const h = i => Math.hypot(X[i] - X[t], Y[i] - Y[t]);
    gs[s] = 0; push(h(s), s);
    while (heap.length) {
      const [, i] = pop();
      if (i === t) break;
      if (shut[i]) continue; shut[i] = 1;
      const a = adj[i];
      for (let k = 0; k < a.length; k += 2) {
        const j = a[k], g = gs[i] + a[k + 1];
        if (g < gs[j]) { gs[j] = g; from[j] = i; push(g + h(j), j); }
      }
    }
    if (s !== t && from[t] < 0) return null;
    const out = [t]; let c = t; while (c !== s) { c = from[c]; out.push(c); }
    return out.reverse();
  }

  // Met à jour l'itinéraire si le départ (>8 m) ou l'arrivée ont changé ; au plus toutes les 1,5 s
  update(from, to) {
    if (!from || !to) { this.path = null; this.key = ''; return; }
    const tk = to.x.toFixed(1) + ',' + to.y.toFixed(1), key = Math.round(from.x / 8) + ',' + Math.round(from.y / 8) + '>' + tk;
    if (key === this.key) return;
    // simple déplacement : au plus toutes les 1,5 s ; nouvel objectif : tout de suite
    if (tk === this.tk && this.path && performance.now() - this.last < 1500) return;
    this.key = key; this.tk = tk; this.last = performance.now();
    if (!this.g) this.build();
    const s = this.nearest(from.x, from.y), t = this.nearest(to.x, to.y);
    const nodes = s >= 0 && t >= 0 ? this.astar(s, t) : null;
    if (!nodes) { this.path = null; return; }
    const { X, Y } = this.g;
    const pts = [[from.x, from.y], ...nodes.map(i => [X[i], Y[i]]), [to.x, to.y]];
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    this.path = { pts, len };
  }

  // Tracé : liseré blanc, ligne rose, chevrons qui avancent vers l'objectif
  draw(ctx, v, dpr) {
    const P = this.path; if (!P) return false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const sx = p => (p[0] - v.cx) * v.s + v.W / 2, sy = p => (p[1] - v.cy) * v.s + v.H / 2;
    ctx.beginPath();
    P.pts.forEach((p, i) => i ? ctx.lineTo(sx(p), sy(p)) : ctx.moveTo(sx(p), sy(p)));
    ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 8.5; ctx.stroke();
    ctx.strokeStyle = PINK; ctx.lineWidth = 5; ctx.stroke();
    // flux animé (tirets clairs qui avancent)
    ctx.setLineDash([2, 16]); ctx.lineDashOffset = -(performance.now() / 40) % 18;
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return true;
  }
}

export const fmtDist = d => d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(d / 10) * 10 + ' m';
