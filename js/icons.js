// Pictogrammes des fiches : tracés vectoriels sur une grille de 24 × 24,
// dessinés au trait (style gravure). Le même tracé sert pour la carte (Path2D)
// et pour le sélecteur de la fiche (SVG).
export const ICON_GROUPS = [
  ['Patrimoine', [
    ['eglise', 'Église', 'M12 2v4M10 4h4M7 11l5-5 5 5M7 11v10h10V11M10 21v-5a2 2 0 0 1 4 0v5M4 21h16'],
    ['chapelle', 'Chapelle', 'M12 3v5M10 5h4M8 12l4-4 4 4M8 12v9h8v-9M11 21v-3h2v3'],
    ['croix', 'Croix', 'M12 3v15M8 7h8M9 21h6M10 18h4'],
    ['chateau', 'Château', 'M4 21V9h3v2h2V9h2v2h2V9h2v2h2V9h3v12M4 21h16M10 21v-4a2 2 0 0 1 4 0v4M5 9V5l1.5-1L8 5v4M16 9V5l1.5-1L19 5v4'],
    ['tour', 'Tour', 'M8 21V8h8v13M7 8V5h2v1.5h2V5h2v1.5h2V5h2v3M11 21v-3h2v3M11 11h2v2h-2z'],
    ['porte', 'Porte fortifiée', 'M4 21V7h16v14M4 7l1-3h14l1 3M8 21v-6a4 4 0 0 1 8 0v6M4 11h3M17 11h3'],
    ['monument', 'Monument', 'M10.5 19l.7-13L12 4l.8 2 .7 13M7 21h10M8.5 19h7'],
    ['statue', 'Statue', 'M12 3.5a1.8 1.8 0 1 0 .01 0M10 8h4l-.8 6h-2.4zM11 14v3M13 14v3M8 17h8v4H8z'],
    ['ruine', 'Ruine', 'M3 21h18M5 21v-8l2 2v-5M10 21v-5h3v2M16 21v-10l3 3v7'],
    ['cimetiere', 'Cimetière', 'M8 21v-9a4 4 0 0 1 8 0v9M12 10v6M10 12h4M4 21h16'],
    ['lavoir', 'Lavoir', 'M3 10l9-6 9 6M5 9v5M19 9v5M4 14h16M4 17.5c1.5 1.2 2.5-1.2 4 0s2.5 1.2 4 0 2.5-1.2 4 0 2.5 1.2 4 0M4 20.5c1.5 1.2 2.5-1.2 4 0s2.5 1.2 4 0 2.5-1.2 4 0 2.5 1.2 4 0'],
    ['fontaine', 'Fontaine', 'M12 3v6M9 5.5c0-2 6-2 6 0M7 12c0-1.5 2.2-2.5 5-2.5s5 1 5 2.5zM5 14h14v3a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM8 19v2M16 19v2'],
    ['pont', 'Pont', 'M2 11h20M2 14h20M3 19c1.5-3.5 5.5-3.5 7 0M10 19c1.5-3.5 5.5-3.5 7 0M17 19c1-2 3.5-2.5 5-1M5 11V9M9 11V9M13 11V9M17 11V9M21 11V9'],
  ]],
  ['Services', [
    ['mairie', 'Mairie', 'M3 21h18M5 21V10M19 21V10M3 10l9-5 9 5zM9 21v-6h6v6M12 5V2l3 1-3 1'],
    ['ecole', 'École', 'M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z'],
    ['poste', 'Poste', 'M3 6h18v12H3zM3 6l9 7 9-7'],
    ['sante', 'Santé', 'M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5z'],
    ['pharmacie', 'Pharmacie', 'M12 7v10M7 12h10M12 3a9 9 0 1 0 .01 0'],
    ['gare', 'Gare', 'M7 3h10a3 3 0 0 1 3 3v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3zM4 10h16M8 17l-2.5 4M16 17l2.5 4M8 13.5h.01M16 13.5h.01'],
    ['bus', 'Arrêt de bus', 'M5 4h14v13H5zM5 11h14M7 17v3M17 17v3M8 14h.01M16 14h.01'],
    ['parking', 'Parking', 'M5 3h14v18H5zM10 17V7h3a3 3 0 0 1 0 6h-3'],
    ['carburant', 'Carburant', 'M5 21V5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v16M3 21h13M5 10h9M14 8l3 3v7a1.5 1.5 0 0 0 3 0V9l-3-3'],
  ]],
  ['Commerces', [
    ['boulangerie', 'Boulangerie', 'M3 15c0-5 4-8.5 9-8.5s9 3.5 9 8.5c-2 0-3-2-4.5-2S15 15 12 15s-3-2-4.5-2S5 15 3 15zM8 9.5l1.2 3.5M12 7.5v4.5M16 9.5l-1.2 3.5'],
    ['cafe', 'Café, bar', 'M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M7 3c0 2 2 2 2 4M11 3c0 2 2 2 2 4M3 21h14'],
    ['restaurant', 'Restaurant', 'M6 3v7a2 2 0 0 0 4 0V3M8 3v18M17 21V3c-2 1-3.5 4-3.5 8H17'],
    ['magasin', 'Magasin', 'M5 8h14l-1 13H6zM9 8V6.5a3 3 0 0 1 6 0V8'],
    ['marche', 'Marché', 'M3 10l2-6h14l2 6zM3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M5 13v8h14v-8M10 21v-5h4v5'],
  ]],
  ['Soirée et snack', [
    ['cigarette', 'Cigarettes', 'M2 14h14v4H2zM16 14h4v4h-4M6 14v4M18.5 11c0-1.5-1.5-1.5-1.5-3s1.5-1.5 1.5-3M21.5 11c0-1.5-1.5-1.5-1.5-3s1.5-1.5 1.5-3'],
    ['pochon', 'Pochon', 'M6 5h12v15a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1zM6 8.5h12M5 5h14M9.5 13h.01M12.5 15h.01M15 12.5h.01M11 11.5h.01M14 16.5h.01M10 17h.01'],
    ['biere', 'Bière', 'M5 9h10v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM15 11h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2M5 9c-.5-3 2-4.5 4-3.5.8-2 4.2-2 5 0 2-.8 3.2 1.5 1 3.5M8 12.5v5.5M12 12.5v5.5'],
    ['champagne', 'Champagne', 'M10 2h4v4c0 2 3 3 3 7v8a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-8c0-4 3-5 3-7zM7.4 13h9.2M7 17.5h10'],
    ['cocktail', 'Cocktail', 'M4 4h16l-8 9zM12 13v7M8 21h8M15 4l3.5-3M7 7h10'],
    ['vin', 'Vin', 'M8 3h8v5a4 4 0 0 1-8 0zM8 6.5h8M12 12v8M8 21h8'],
    ['tacos', 'Tacos', 'M3 18a9 9 0 0 1 18 0zM5.5 13.5c1.2-.8 2 .3 3.2-.5s2 .3 3.3-.5 2 .3 3.3-.5 2 .2 3.2.8M8 15.5h.01M12 14.5h.01M16 15.5h.01'],
    ['burger', 'Burger, fast-food', 'M4 10c0-4 4-6 8-6s8 2 8 6zM3 13h18M4 16h16M5 16v1a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-1M9 7h.01M12 6h.01M15 7h.01'],
    ['frites', 'Frites', 'M6 10l1.5 11h9L18 10zM8 10V3.5M10.5 10V2M13 10V3M15.5 10V4.5M6 10h12M9 14c1.5 1.5 4.5 1.5 6 0'],
    ['pizza', 'Pizza', 'M12 21L3 6c6-3 12-3 18 0zM5 9c5-2 9-2 14 0M10 11.5h.01M14 12.5h.01M12 16h.01'],
    ['kebab', 'Kebab', 'M12 2v20M8 5h8l-1 3H9zM7 8h10l-1 3H8zM8 11h8l-1 3H9zM9 14h6l-1 3h-4z'],
  ]],
  ['Nature et loisirs', [
    ['parc', 'Parc, arbre', 'M12 21v-6M12 15c-4 0-7-2-7-5 0-2 1.5-3 3-3 0-3 2-5 4-5s4 2 4 5c1.5 0 3 1 3 3 0 3-3 5-7 5zM8 21h8'],
    ['sapin', 'Bois', 'M12 2l5 7h-3l4 6h-4l3 5H7l3-5H6l4-6H7zM12 20v2'],
    ['vue', 'Point de vue', 'M3.5 15a3 3 0 1 0 6 0 3 3 0 1 0-6 0M14.5 15a3 3 0 1 0 6 0 3 3 0 1 0-6 0M5 12.5l2-7.5h3l.8 7M19 12.5l-2-7.5h-3l-.8 7M9.5 15h5'],
    ['sport', 'Sport', 'M12 3a9 9 0 1 0 .01 0M12 7.5l3.8 2.8-1.4 4.4H9.6l-1.4-4.4zM12 3v4.5M20.6 9.6l-4.8.7M3.4 9.6l4.8.7M7 19.5l2.6-4.8M17 19.5l-2.6-4.8'],
    ['jeux', 'Aire de jeux', 'M3 21L7 4M21 21L17 4M5 4h14M10 4v9M14 4v9M9 13h6v2H9z'],
    ['piquenique', 'Pique-nique', 'M4 9h16M7.5 9L4 21M16.5 9L20 21M5.5 15h13M9 5.5h6'],
    ['rando', 'Randonnée', 'M13 3.5a1.6 1.6 0 1 0 .01 0M10 21l2-6 2 2v4M12 15l-1-5 3-2 2 4 3 1M11 10l-3 2v3M18 7l1.5 14'],
    ['peche', 'Pêche', 'M3 12c3-4 9-5 13-1-4 4-10 3-13 1zM16 11l5-3.5v8zM7 11.5h.01'],
    ['etang', 'Étang', 'M3 9c1.5 1.2 2.5-1.2 4 0s2.5 1.2 4 0 2.5-1.2 4 0 2.5 1.2 4 0 1.5 1 2 0M3 14c1.5 1.2 2.5-1.2 4 0s2.5 1.2 4 0 2.5-1.2 4 0 2.5 1.2 4 0 1.5 1 2 0M3 19c1.5 1.2 2.5-1.2 4 0s2.5 1.2 4 0 2.5-1.2 4 0 2.5 1.2 4 0 1.5 1 2 0'],
    ['vigne', 'Vigne, cave', 'M12 2.5v3M12 5.5c2-2 5-2 6 0M7 7.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 7.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M10 11.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 15.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 15.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M10 19.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0'],
    ['ferme', 'Ferme', 'M3 21V10l9-7 9 7v11zM3 21h18M8 21v-7h8v7M8 14l8 7M16 14l-8 7M10 8h4'],
    ['cheval', 'Cheval, haras', 'M5 20l1-7c-1-1-2-3-1-5l3 1 2-4 1 3c3 0 6 2 7 6l1 6M10 13h6M8 20l1-5M17 20l-1-4M8.5 9h.01'],
  ]],
  ['Personnel', [
    ['maison', 'Maison', 'M3 11l9-8 9 8M5 9.5V21h14V9.5M10 21v-6h4v6'],
    ['coeur', 'Cœur', 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z'],
    ['etoile', 'Étoile', 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z'],
    ['tresor', 'Trésor', 'M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10H4zM4 12h16M10.5 11h3v3.5h-3z'],
    ['drapeau', 'Drapeau', 'M5 21V3M5 4h12l-2.5 4L17 12H5'],
    ['danger', 'Danger', 'M12 3l10 18H2zM12 10v5M12 18h.01'],
    ['mystere', 'Mystère', 'M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .9-1 1.7V15M12 18h.01M12 2a10 10 0 1 0 .01 0'],
    ['tente', 'Campement', 'M3 20L12 4l9 16zM12 4v16M9 20l3-6 3 6'],
    ['feu', 'Feu de camp', 'M12 2.5c2 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-8zM5 21l14-3M5 18l14 3'],
    ['photo', 'Photo', 'M3 7h4l2-3h6l2 3h4v12H3zM12 9.5a3.5 3.5 0 1 0 .01 0'],
  ]],
];

export const ICONS = new Map(ICON_GROUPS.flatMap(([, list]) => list.map(([id, label, d]) => [id, { id, label, d }])));
const cache = new Map();
export const iconPath = id => { let p = cache.get(id); if (!p && ICONS.has(id)) cache.set(id, p = new Path2D(ICONS.get(id).d)); return p; };
export const iconSVG = (id, size = 26) => ICONS.has(id)
  ? `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS.get(id).d}"/></svg>` : '';

// Dessin sur la carte : halo couleur papier puis trait d'encre, centré en (x, y)
export function drawIcon(ctx, id, x, y, size, ink, halo, haloPx = 3) {
  const p = iconPath(id);
  if (!p) return false;
  const k = size / 24;
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2); ctx.scale(k, k);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (haloPx > 0) { ctx.strokeStyle = halo; ctx.lineWidth = 1.8 + haloPx * 2 / k; ctx.stroke(p); }
  ctx.strokeStyle = ink; ctx.lineWidth = 1.8; ctx.stroke(p);
  ctx.restore();
  return true;
}
