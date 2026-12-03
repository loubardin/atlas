// Réglages par niveau de zoom (« généralisation »), communs à tous les thèmes.
// Chaque paramètre a une valeur par niveau ; entre deux niveaux, la valeur
// est interpolée linéairement en log2(zoom), donc sans saut.
export const LEVELS = [1, 2, 4, 8, 16, 32];

// clé, libellé, groupe, min, max, pas, unité
// clé, libellé, groupe, min, max, pas, unité — valeurs ABSOLUES (ce qu'on règle = ce qu'on voit)
export const PARAMS = [
  ['bOpacity', 'Opacité', 'Bâtiments', 0, 1, 0.05, ''],
  ['bJitter', 'Variation de teinte', 'Bâtiments', 0, 0.4, 0.01, ''],
  ['bRound', 'Arrondi des angles', 'Bâtiments', 0, 4, 0.1, ' m'],
  ['bMerge', 'Fusion (écart comblé)', 'Bâtiments', 0, 30, 0.5, ' m'],
  ['bOutline', 'Contour', 'Bâtiments', 0, 4, 0.05, ' px'],
  ['bShadow', 'Ombre portée (opacité)', 'Bâtiments', 0, 1, 0.02, ''],
  ['bShadowLen', 'Longueur de l’ombre', 'Bâtiments', 0, 15, 0.1, ' m'],
  ['bRoofs', 'Pans de toiture', 'Bâtiments', 0, 1, 0.05, ''],
  ['major', 'Axes principaux', 'Réseaux (épaisseur à l’écran)', 0, 40, 0.1, ' px'],
  ['roads', 'Rues', 'Réseaux (épaisseur à l’écran)', 0, 40, 0.1, ' px'],
  ['paths', 'Chemins', 'Réseaux (épaisseur à l’écran)', 0, 20, 0.1, ' px'],
  ['rail', 'Rail', 'Réseaux (épaisseur à l’écran)', 0, 20, 0.1, ' px'],
  ['waterlines', 'Rivières', 'Réseaux (épaisseur à l’écran)', 0, 40, 0.1, ' px'],
  ['casing', 'Liserés des routes', 'Réseaux (épaisseur à l’écran)', 0, 5, 0.05, ' px'],
  ['surfaces', 'Opacité des surfaces', 'Surfaces', 0, 1, 0.05, ''],
  ['fieldJitter', 'Variation des parcelles', 'Surfaces', 0, 0.4, 0.005, ''],
  ['outlines', 'Contours des surfaces', 'Surfaces', 0, 4, 0.05, ' px'],
  ['trees', 'Arbres dessinés', 'Surfaces', 0, 1, 0.05, ''],
  ['treeSize', 'Taille des arbres', 'Surfaces', 1, 25, 0.5, ' m'],
  ['forestEdge', 'Ombre des lisières', 'Surfaces', 0, 1, 0.02, ''],
  ['vineRows', 'Rangs de vigne', 'Surfaces', 0, 1, 0.05, ''],
  ['waterLining', 'Lignes de rivage', 'Surfaces', 0, 1, 0.05, ''],
  ['lCommuneA', 'Communes — opacité', 'Noms et repères', 0, 1, 0.05, ''],
  ['lCommune', 'Communes — taille', 'Noms et repères', 6, 40, 0.5, ' px'],
  ['lPlaceA', 'Lieux-dits — opacité', 'Noms et repères', 0, 1, 0.05, ''],
  ['lPlace', 'Lieux-dits — taille', 'Noms et repères', 6, 40, 0.5, ' px'],
  ['lWaterA', 'Cours d’eau — opacité', 'Noms et repères', 0, 1, 0.05, ''],
  ['lWater', 'Cours d’eau — taille', 'Noms et repères', 6, 40, 0.5, ' px'],
  ['labelHalo', 'Halo des noms', 'Noms et repères', 0, 8, 0.25, ' px'],
  ['qSize', 'Marqueurs des fiches', 'Noms et repères', 0, 30, 0.5, ' px'],
  ['qLabel', 'Noms des fiches — taille', 'Noms et repères', 0, 30, 0.5, ' px'],
  ['qIcon', 'Pictogrammes — taille', 'Noms et repères', 0, 60, 1, ' px'],
];

// v2 : valeurs absolues (l'ancien format à multiplicateurs n'est pas relu)
const KEY = 'atlas.scales2';

// Valeurs par défaut de la toute première version : sert de référence pour les
// réglages enregistrés avant l'adoption automatique (ancien format).
const LEGACY = {
  bOpacity: [0.2, 1, 1, 1, 1, 1], trees: [0, 0, 0.6, 1, 1, 1], vineRows: [0, 0, 0, 1, 1, 1],
  bMerge: [0, 0, 0, 0, 0, 0], bRound: [0, 0, 0, 0, 0, 0], bShadow: [0, 0, 0, 0, 0, 0],
  bRoofs: [0, 0, 0, 0, 0, 0], bOutline: [0, 0, 0, 0, 0, 0],
};
const ones = () => LEVELS.map(() => 1);
const clone = o => JSON.parse(JSON.stringify(o));

export class Scales {
  // Chaque valeur locale est mémorisée avec la valeur par défaut sur laquelle
  // elle reposait (« base »). Au chargement, toute valeur jamais retouchée
  // (égale à sa base) suit la nouvelle valeur par défaut du dépôt ; seules
  // les valeurs modifiées par l'utilisateur sont conservées.
  constructor(defaults) {
    this.defaults = defaults.values;
    for (const [k] of PARAMS) this.defaults[k] ??= ones();
    this.values = clone(this.defaults);
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
    if (saved) {
      const legacy = !saved.values;
      const vals = legacy ? saved : saved.values;
      const base = legacy ? {} : saved.base || {};
      for (const [k] of PARAMS) {
        if (!vals[k]) continue;
        const b = base[k] || LEGACY[k] || ones();
        this.values[k] = vals[k].map((v, i) => Math.abs(v - b[i]) < 1e-9 ? this.defaults[k][i] : v);
      }
    }
    this.save();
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
  resetLevel(level) { for (const k in this.values) this.values[k][level] = this.defaults[k][level]; this.save(); }
  resetAll() { this.values = clone(this.defaults); this.save(); }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ values: this.values, base: this.defaults })); } catch {} }
  // Import d'un fichier exporté (mêmes clés, 6 valeurs par réglage)
  importJSON(obj) {
    const vals = obj && obj.values;
    if (!vals) throw new Error('Ce fichier ne contient pas de réglages de zoom.');
    let n = 0;
    for (const [k] of PARAMS) if (Array.isArray(vals[k]) && vals[k].length === LEVELS.length && vals[k].every(Number.isFinite)) { this.values[k] = vals[k].slice(); n++; }
    if (!n) throw new Error('Aucun réglage reconnu (fichier d’une ancienne version ?).');
    this.save();
    return n;
  }
  exportJSON() { return JSON.stringify({ levels: LEVELS, values: this.values }, null, 1); }
}
