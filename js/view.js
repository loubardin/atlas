// Moteur de navigation : état de la vue + gestes (aucun rendu ici).
// Repère : le monde est en unités cartographiques (≈ mètres), la vue est
// décrite par le centre (cx, cy) et l'échelle s (pixels CSS par unité).

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const easeOut = t => 1 - Math.pow(1 - t, 3);

export class View {
  constructor(el, bounds, opts = {}) {
    this.el = el;
    this.b = bounds; // [x, y, w, h]
    this.minZ = opts.minZ ?? 1;
    this.maxZ = opts.maxZ ?? 32;
    this.onChange = () => {};
    this.pointers = new Map();
    this.samples = [];
    this.anim = null;
    this.inertia = null;
    this.resize();
    this.cx = this.b[0] + this.b[2] / 2;
    this.cy = this.b[1] + this.b[3] / 2;
    this.s = this.fit;
    this._bind();
  }

  resize() {
    const r = this.el.getBoundingClientRect();
    this.W = r.width; this.H = r.height; this.left = r.left; this.top = r.top;
    const z = this.s ? this.z : 1;
    this.fit = Math.min(this.W / this.b[2], this.H / this.b[3]);
    if (this.s) this.s = this.fit * z;
  }

  get z() { return this.s / this.fit; }
  get busy() { return this.pointers.size > 0 || !!this.anim || !!this.inertia; }
  state() { return { cx: this.cx, cy: this.cy, s: this.s, z: this.z, W: this.W, H: this.H, fit: this.fit }; }

  toWorld(x, y) { return [this.cx + (x - this.W / 2) / this.s, this.cy + (y - this.H / 2) / this.s]; }

  _clampCenter() {
    const [x, y, w, h] = this.b;
    this.cx = clamp(this.cx, x, x + w);
    this.cy = clamp(this.cy, y, y + h);
  }

  // Zoom « élastique » au-delà des limites pendant le geste.
  _rubber(s) {
    const lo = this.minZ * this.fit, hi = this.maxZ * this.fit;
    if (s > hi) return hi * Math.pow(s / hi, 0.25);
    if (s < lo) return lo * Math.pow(s / lo, 0.25);
    return s;
  }

  _emit() { this._clampCenter(); this.onChange(); }

  _local(e) { return [e.clientX - this.left, e.clientY - this.top]; }

  _centroid() {
    let x = 0, y = 0, n = 0;
    for (const p of this.pointers.values()) { x += p[0]; y += p[1]; n++; }
    x /= n; y /= n;
    let d = 0;
    if (n >= 2) {
      const a = [...this.pointers.values()];
      d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]);
    }
    return { x, y, d, n };
  }

  // Le point du monde sous le centroïde des doigts reste sous les doigts :
  // déplacement et zoom simultanés, centrés précisément.
  _baseline() {
    const c = this._centroid();
    const [wx, wy] = this.toWorld(c.x, c.y);
    this.g = { wx, wy, d: c.d, s: this.s, rawS: this.s, n: c.n };
  }

  stop() { this.anim = null; this.inertia = null; }

  _bind() {
    const el = this.el;
    el.addEventListener('pointerdown', e => {
      el.setPointerCapture?.(e.pointerId);
      if (this.pointers.size) clearTimeout(this.tapTimer);
      this.stop();
      this.pointers.set(e.pointerId, this._local(e));
      this._baseline();
      this.samples = [];
      const now = performance.now();
      if (this.pointers.size === 1) {
        this.tap = { x: e.clientX, y: e.clientY, t: now, moved: false, n: 1 };
        // Appui long (0,5 s sans bouger) : ajout d'un lieu
        const [lx, ly] = this._local(e);
        this.press = { x: lx, y: ly, t: now, dur: 550 };
        clearTimeout(this.lpTimer);
        this.lpTimer = setTimeout(() => {
          if (!this.press || this.pointers.size !== 1 || !this.tap || this.tap.moved) return;
          this.press = null; this.longFired = true; clearTimeout(this.tapTimer);
          this.onLongPress?.(lx, ly);
        }, 550);
      } else {
        this.press = null; clearTimeout(this.lpTimer);
        if (this.tap && now - this.tap.t < 250) this.tap.n = this.pointers.size;
      }
      this.onChange();
    });
    el.addEventListener('pointermove', e => {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.set(e.pointerId, this._local(e));
      const c = this._centroid();
      if (this.tap && Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) > 10) { this.tap.moved = true; clearTimeout(this.tapTimer); this.press = null; clearTimeout(this.lpTimer); }
      let s = this.g.s;
      if (c.n >= 2 && this.g.d > 0) s = this._rubber(this.g.s * c.d / this.g.d);
      this.s = s;
      this.cx = this.g.wx - (c.x - this.W / 2) / s;
      this.cy = this.g.wy - (c.y - this.H / 2) / s;
      const t = performance.now();
      this.samples.push([t, c.x, c.y, c.n]);
      while (this.samples.length && t - this.samples[0][0] > 100) this.samples.shift();
      this._emit();
    });
    const up = e => {
      if (!this.pointers.has(e.pointerId)) return;
      const wasMulti = this.pointers.size >= 2;
      this.pointers.delete(e.pointerId);
      this.press = null; clearTimeout(this.lpTimer);
      if (this.longFired) {
        if (this.pointers.size === 0) { this.longFired = false; this.tap = null; this.samples = []; }
        this.onChange(); return;
      }
      const now = performance.now();
      if (this.pointers.size > 0) { this._baseline(); this.samples = []; this.onChange(); return; }
      const tap = this.tap; this.tap = null;
      if (tap && !tap.moved && now - tap.t < 300 && e.type === 'pointerup') {
        if (tap.n >= 2) { this.zoomAt(0.5, ...this._local(e), true); return; }
        if (this.lastTap && now - this.lastTap.t < 320 && Math.hypot(e.clientX - this.lastTap.x, e.clientY - this.lastTap.y) < 30) {
          this.lastTap = null; clearTimeout(this.tapTimer); this.zoomAt(2, ...this._local(e), true); return;
        }
        this.lastTap = { x: e.clientX, y: e.clientY, t: now };
        // Tap simple : confirmé seulement si aucun second tap ne suit (double-tap = zoom)
        const [lx, ly] = this._local(e);
        clearTimeout(this.tapTimer);
        this.tapTimer = setTimeout(() => this.onTap?.(lx, ly), 330);
      }
      if (this._settleZoom()) return;
      if (!wasMulti) this._startInertia(now);
      this.onChange();
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);

    el.addEventListener('wheel', e => {
      e.preventDefault();
      this.stop();
      const k = e.deltaMode === 1 ? 16 : 1;
      const f = Math.exp(-e.deltaY * k * (e.ctrlKey ? 0.01 : 0.0018));
      this.zoomAt(f, ...this._local(e), false);
    }, { passive: false });

    // Safari macOS (trackpad) ; sur iOS ces événements doublonnent les pointeurs.
    let gs = null;
    const prevent = e => e.preventDefault();
    document.addEventListener('gesturestart', e => { prevent(e); gs = this.pointers.size ? null : { s: 1 }; });
    document.addEventListener('gesturechange', e => {
      prevent(e);
      if (!gs || this.pointers.size) return;
      this.zoomAt(e.scale / gs.s, ...this._local(e), false); gs.s = e.scale;
    });
    document.addEventListener('gestureend', prevent);
  }

  _startInertia(now) {
    const S = this.samples.filter(p => now - p[0] < 80 && p[3] === 1);
    if (S.length < 2) return;
    const a = S[0], b = S[S.length - 1], dt = Math.max(b[0] - a[0], 8);
    const vx = (b[1] - a[1]) / dt, vy = (b[2] - a[2]) / dt;
    if (Math.hypot(vx, vy) < 0.15) return;
    this.inertia = { vx, vy, t: now };
    this._tick();
  }

  // Retour élastique si le pincement a dépassé les bornes de zoom.
  _settleZoom() {
    const z = this.z;
    if (z <= this.maxZ * 1.001 && z >= this.minZ * 0.999) return false;
    const c = this.g ? [(this.g.wx - this.cx) * this.s + this.W / 2, (this.g.wy - this.cy) * this.s + this.H / 2] : [this.W / 2, this.H / 2];
    this.zoomAt(clamp(z, this.minZ, this.maxZ) / z, c[0], c[1], true, 260);
    return true;
  }

  zoomAt(f, x, y, animated, dur = 320) {
    const target = clamp(this.s * f, this.minZ * this.fit, this.maxZ * this.fit);
    const [wx, wy] = this.toWorld(x, y);
    if (!animated) {
      this.s = target;
      this.cx = wx - (x - this.W / 2) / this.s;
      this.cy = wy - (y - this.H / 2) / this.s;
      this._emit();
      return;
    }
    this._animate({ s0: this.s, s1: target, anchor: [wx, wy, x, y], dur });
  }

  flyTo(wx, wy, z, dur = 650) {
    const s1 = clamp(z * this.fit, this.minZ * this.fit, this.maxZ * this.fit);
    this._animate({ s0: this.s, s1, c0: [this.cx, this.cy], c1: [wx, wy], dur });
  }

  reset() { this.flyTo(this.b[0] + this.b[2] / 2, this.b[1] + this.b[3] / 2, 1); }

  _animate(a) {
    this.stop();
    this.anim = { ...a, t0: performance.now() };
    this._tick();
  }

  _tick() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(now => {
      this._raf = 0;
      const a = this.anim, i = this.inertia;
      if (a) {
        const t = clamp((now - a.t0) / a.dur, 0, 1), e = easeOut(t);
        this.s = Math.exp(Math.log(a.s0) + (Math.log(a.s1) - Math.log(a.s0)) * e);
        if (a.anchor) {
          const [wx, wy, x, y] = a.anchor;
          this.cx = wx - (x - this.W / 2) / this.s;
          this.cy = wy - (y - this.H / 2) / this.s;
        } else {
          this.cx = a.c0[0] + (a.c1[0] - a.c0[0]) * e;
          this.cy = a.c0[1] + (a.c1[1] - a.c0[1]) * e;
        }
        if (t >= 1) this.anim = null;
      } else if (i) {
        const dt = Math.min(now - i.t, 40); i.t = now;
        this.cx -= i.vx * dt / this.s; this.cy -= i.vy * dt / this.s;
        const k = Math.exp(-dt / 325); i.vx *= k; i.vy *= k;
        const before = [this.cx, this.cy]; this._clampCenter();
        if (before[0] !== this.cx) i.vx = 0;
        if (before[1] !== this.cy) i.vy = 0;
        if (Math.hypot(i.vx, i.vy) < 0.02) this.inertia = null;
      }
      this._emit();
      if (this.anim || this.inertia) this._tick();
    });
  }
}
