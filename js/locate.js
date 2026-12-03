// Position en direct : GPS du téléphone -> coordonnées carte grâce à
// data/georef.json (calage calculé par tools/georef.py via GitHub Actions).
const R = 6378137;

export class Locator {
  constructor(app, georef) {
    this.app = app;
    this.g = georef && !georef.error && georef.x ? georef : null;
    this.pos = null; this.watch = null; this.follow = false; this.quiet = false; this.waiters = [];
    this.toastEl = document.getElementById('toast');
  }

  get ready() { return !!this.g; }

  toMap(lon, lat) {
    const p = this.g.projection;
    const u = R * (lon - p.lon0) * Math.PI / 180 * Math.cos(p.lat0 * Math.PI / 180) / 1000;
    const v = R * (lat - p.lat0) * Math.PI / 180 / 1000;
    const t = [1, u, v, u * u, u * v, v * v];
    const dot = c => c.reduce((s, a, i) => s + a * t[i], 0);
    return [dot(this.g.x), dot(this.g.y)];
  }

  // Lance le suivi sans bouger la carte ; résout à la première position (ou null)
  start(timeout = 6000) {
    if (!this.ready || !navigator.geolocation) return Promise.resolve(null);
    if (this.pos) return Promise.resolve(this.pos);
    this.quiet = true;
    if (this.watch == null) this.watch = navigator.geolocation.watchPosition(p => this.update(p), e => this.fail(e),
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
    return new Promise(res => { this.waiters.push(res); setTimeout(() => res(this.pos), timeout); });
  }

  // Onde de choc rose sur la position (effet d'arrivée)
  pulse() { this.fx = performance.now(); this.app.request(); }

  // Bouton : 1er appui = démarrer et centrer ; ensuite = recentrer et suivre
  press() {
    if (!this.ready) return this.toast('Calage GPS de la carte pas encore disponible.');
    if (!navigator.geolocation) return this.toast('Localisation non disponible sur cet appareil.');
    this.follow = true;
    if (this.pos) { this.center(true); return; }
    if (this.watch == null) {
      this.toast('Recherche de ta position…');
      this.watch = navigator.geolocation.watchPosition(p => this.update(p), e => this.fail(e),
        { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
    }
    this.app.request();
  }

  update(p) {
    const c = p.coords;
    let [x, y] = this.toMap(c.longitude, c.latitude);
    const first = !this.pos;
    // Arrivée sur un lieu : à moins du rayon réglé d'une fiche, on est « dans » le lieu.
    // Marge de sortie (×1,5) pour ne pas clignoter quand le GPS hésite.
    const radius = this.radius(), pts = radius > 0 ? (this.app.points?.() || []) : [];
    let near = null, nd = Infinity;
    for (const q of pts) { const d = Math.hypot(q.x - x, q.y - y); if (d < nd) { nd = d; near = q; } }
    const keep = this.snap && near && near.key === this.snap.key && nd < radius * 1.5;
    const snap = keep ? near : (near && nd < radius ? near : null);
    if (snap && (!this.snap || this.snap.key !== snap.key)) this.toast(`Tu es ${snap.name ? 'à « ' + snap.name + ' »' : 'arrivé'}.` + (snap.goal ? ` Objectif : ${snap.goal}` : ''));
    if (snap && (!this.snap || this.snap.key !== snap.key) && snap.goal) this.app.onArrive?.(snap.key);
    this.snap = snap;
    this.app.setHere?.(snap ? snap.key : null);
    const raw = [x, y];
    if (snap) [x, y] = [snap.x, snap.y];
    this.pos = { x, y, raw, snapped: !!snap, acc: c.accuracy, heading: c.heading, speed: c.speed, t: Date.now() };
    try { localStorage.setItem('atlas.gps', '1'); } catch {}
    if (first) { this.waiters.forEach(w => w(this.pos)); this.waiters = []; }
    const [bx, by, bw, bh] = this.app.geo.meta.bounds;
    if (x < bx || y < by || x > bx + bw || y > by + bh) {
      const dx = Math.max(bx - x, 0, x - bx - bw), dy = Math.max(by - y, 0, y - by - bh);
      if (first) this.toast(`Tu es hors de la carte, à ${(Math.hypot(dx, dy) / 1000).toFixed(1).replace('.', ',')} km du bord.`);
      this.follow = false;
    } else if (first && !this.snap) this.toast('');
    if (this.follow) this.center(first);
    this.app.request();
  }

  radius() { try { const v = localStorage.getItem('atlas.arrive'); return v == null ? 25 : +v; } catch { return 25; } }

  center(zoom) {
    const v = this.app.view;
    v.flyTo(this.pos.x, this.pos.y, zoom ? Math.max(v.z, 8) : v.z, zoom ? 700 : 350);
  }

  fail(e) {
    if (this.quiet && e.code !== 1) return; // démarrage : pas de message pour un simple délai
    const msg = { 1: 'Localisation refusée : autorise-la pour Safari (Réglages › Confidentialité › Service de localisation).',
      2: 'Position introuvable pour le moment.', 3: 'La localisation met trop de temps à répondre.' }[e.code] || 'Erreur de localisation.';
    this.toast(msg);
    if (e.code === 1) { navigator.geolocation.clearWatch(this.watch); this.watch = null; }
  }

  toast(msg) {
    const el = this.toastEl;
    if (!el) return;
    clearTimeout(this._t);
    el.textContent = msg; el.classList.toggle('on', !!msg);
    if (msg) this._t = setTimeout(() => el.classList.remove('on'), 4500);
  }

  // Marqueur du joueur : point blanc cerné, flèche de cap en mouvement, cercle de précision
  draw(ctx, v, dpr) {
    if (!this.pos) return false;
    const { x: wx, y: wy, acc, heading, speed } = this.pos;
    let busy = false;
    if (this.fx) {
      const t = (performance.now() - this.fx) / 1600;
      if (t >= 1) this.fx = 0;
      else {
        busy = true;
        const sx = (wx - v.cx) * v.s + v.W / 2, sy = (wy - v.cy) * v.s + v.H / 2;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        for (const d of [0, 0.18, 0.36]) {
          const u = Math.max(0, Math.min(1, (t - d) / 0.64));
          if (u <= 0 || u >= 1) continue;
          const e = 1 - Math.pow(1 - u, 3);
          ctx.strokeStyle = `rgba(255,61,154,${0.85 * (1 - u)})`; ctx.lineWidth = 4 * (1 - u) + 1;
          ctx.beginPath(); ctx.arc(sx, sy, 10 + e * 90, 0, 7); ctx.stroke();
        }
        ctx.fillStyle = `rgba(255,61,154,${0.25 * (1 - t)})`;
        ctx.beginPath(); ctx.arc(sx, sy, 10 + t * 40, 0, 7); ctx.fill();
      }
    }
    const x = (wx - v.cx) * v.s + v.W / 2, y = (wy - v.cy) * v.s + v.H / 2;
    if (x < -200 || y < -200 || x > v.W + 200 || y > v.H + 200) return false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const r = Math.max(acc * v.s, 0);
    if (r > 10 && !this.pos.snapped) {
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
    }
    const age = (Date.now() - this.pos.t) / 1000;
    ctx.globalAlpha = age > 30 ? 0.5 : 1; // position ancienne : atténuée
    if (heading != null && !isNaN(heading) && speed > 0.6) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(heading * Math.PI / 180);
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(9, 9); ctx.lineTo(0, 4); ctx.lineTo(-9, 9); ctx.closePath();
      ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 4; ctx.fill(); ctx.shadowBlur = 0; ctx.stroke();
      ctx.restore();
    } else {
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 4;
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill(); ctx.restore();
      ctx.strokeStyle = '#141414'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.stroke();
      ctx.fillStyle = '#141414'; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    return busy;
  }
}
