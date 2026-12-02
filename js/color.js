// Petits utilitaires de couleur (aucune dépendance).
const cache = new Map();

export function rgb(c) {
  if (cache.has(c)) return cache.get(c);
  let r = 0, g = 0, b = 0, a = 1, m;
  if (c[0] === '#') {
    let h = c.slice(1);
    if (h.length === 3) h = h.split('').map(x => x + x).join('');
    r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
    if (h.length === 8) a = parseInt(h.slice(6, 8), 16) / 255;
  } else if ((m = c.match(/rgba?\(([^)]+)\)/))) {
    [r, g, b, a = 1] = m[1].split(',').map(Number);
  }
  const v = [r, g, b, a];
  cache.set(c, v);
  return v;
}

export function css([r, g, b, a = 1]) {
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${+a.toFixed(3)})`;
}

export function mix(c1, c2, t) {
  const a = rgb(c1), b = rgb(c2);
  return css(a.map((v, i) => v + (b[i] - v) * t));
}

export function alpha(c, a) { const v = rgb(c); return css([v[0], v[1], v[2], v[3] * a]); }

// Variation de ton : t ∈ [-1, 1] (négatif = plus sombre)
export function shade(c, t) { return t < 0 ? mix(c, '#000000', -t) : mix(c, '#ffffff', t); }
