// Réglages par niveau de zoom (« généralisation »), communs à tous les thèmes.
// Chaque paramètre a une valeur par niveau ; entre deux niveaux, la valeur
// est interpolée linéairement en log2(zoom), donc sans saut.
export const LEVELS = [1, 2, 4, 8, 16, 32];

// clé, libellé, groupe, min, max, pas, unité
export const PARAMS = [
  ['bOpacity', 'Opacité', 'Bâtiments', 0, 1, 0.05, ''],
  ['bMerge', 'Fusion (distance)', 'Bâtiments', 0, 30, 0.5, ' m'],
  ['bRound', 'Arrondi des angles', 'Bâtiments', 0, 12, 0.25, ' m'],
  ['bShadow', 'Ombre portée', 'Bâtiments', 0, 1, 0.05, ''],
  ['bRoofs', 'Pans de toiture', 'Bâtiments', 0, 1, 0.05, ''],
  ['bOutline', 'Contour', 'Bâtiments', 0, 1, 0.05, ''],
  ['major', 'Axes principaux', 'Réseaux (épaisseur)', 0, 4, 0.05, '×'],
  ['roads', 'Rues', 'Réseaux (épaisseur)', 0, 4, 0.05, '×'],
  ['paths', 'Chemins', 'Réseaux (épaisseur)', 0, 4, 0.05, '×'],
  ['rail', 'Rail', 'Réseaux (épaisseur)', 0, 4, 0.05, '×'],
  ['waterlines', 'Rivières', 'Réseaux (épaisseur)', 0, 4, 0.05, '×'],
  ['outlines', 'Contours des surfaces', 'Surfaces', 0, 4, 0.05, '×'],
  ['trees', 'Arbres dessinés', 'Surfaces', 0, 1, 0.05, ''],
  ['vineRows', 'Rangs de vigne', 'Surfaces', 0, 1, 0.05, ''],
  ['lCommune', 'Communes', 'Textes (taille, 0 = masqué)', 0, 3, 0.05, '×'],
  ['lPlace', 'Lieux-dits', 'Textes (taille, 0 = masqué)', 0, 3, 0.05, '×'],
  ['lWater', 'Cours d’eau', 'Textes (taille, 0 = masqué)', 0, 3, 0.05, '×'],
  ['lAnnotation', 'Repères', 'Textes (taille, 0 = masqué)', 0, 3, 0.05, '×'],
];

const KEY = 'atlas.scales';

export class Scales {
  constructor(defaults) {
    this.defaults = defaults.values;
    this.values = JSON.parse(JSON.stringify(defaults.values));
    try { Object.assign(this.values, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
    for (const [k] of PARAMS) this.values[k] ??= LEVELS.map(() => 1);
  }

  at(key, z) {
    const v = this.values[key];
    const t = Math.log2(Math.max(LEVELS[0], Math.min(LEVELS.at(-1), z)));
    const i = Math.min(LEVELS.length - 2, Math.floor(t));
    const f = t - i;
    return v[i] + (v[i + 1] - v[i]) * f;
  }

  // Fonction de lecture figée à un zoom donné (utilisée par le rendu).
  reader(z) { return key => this.at(key, z); }

  set(key, level, value) { this.values[key][level] = value; this.save(); }
  copyLevel(from) { for (const k in this.values) this.values[k] = this.values[k].map(() => this.values[k][from]); this.save(); }
  resetLevel(level) { for (const k in this.values) this.values[k][level] = (this.defaults[k] ?? LEVELS.map(() => 1))[level]; this.save(); }
  resetAll() { this.values = JSON.parse(JSON.stringify(this.defaults)); for (const [k] of PARAMS) this.values[k] ??= LEVELS.map(() => 1); this.save(); }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.values)); } catch {} }
  exportJSON() { return JSON.stringify({ levels: LEVELS, values: this.values }, null, 1); }
}
