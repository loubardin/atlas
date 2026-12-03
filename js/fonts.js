// Catalogue de polices (Google Fonts, chargées seulement si utilisées)
export const FONTS = [
  ['Atlas ancien', ['IM Fell English', 'IM Fell English SC', 'IM Fell DW Pica', 'Cormorant Garamond', 'EB Garamond', 'Libre Baskerville', 'Playfair Display', 'Cinzel', 'Cinzel Decorative']],
  ['Western / RDR', ['Rye', 'Smokum', 'Sancreek', 'Ewert', 'Pirata One', 'UnifrakturMaguntia']],
  ['Machine à écrire', ['Special Elite', 'Courier Prime']],
  ['Moderne / GTA', ['Oswald', 'Bebas Neue', 'Barlow Condensed', 'Roboto Condensed', 'Anton', 'Inter']],
  ['Système', ['Georgia', 'Helvetica Neue']],
];
const SYSTEM = new Set(['Georgia', 'Helvetica Neue']);

// Ajoute la feuille de style Google Fonts de chaque police utilisée par le thème,
// puis attend leur chargement. `done` est rappelé quand les polices sont prêtes.
export function loadThemeFonts(T, done) {
  const f = Object.values(T.text || {}).filter(x => x && x.font);
  for (const { font } of f) {
    if (SYSTEM.has(font)) continue;
    const href = 'https://fonts.googleapis.com/css2?family=' + font.replace(/ /g, '+') + '&display=swap';
    if (!document.querySelector(`link[href="${href}"]`)) {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href;
      l.onload = () => wait(); document.head.append(l);
    }
  }
  const wait = () => Promise.all(f.map(x => document.fonts?.load(`${x.italic ? 'italic ' : ''}${x.weight || 400} 16px "${x.font}"`)))
    .then(done).catch(done);
  wait();
}
