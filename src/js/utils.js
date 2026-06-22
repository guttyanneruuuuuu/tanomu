/* ===== VACUUM REAPER — utils.js ===== */
(function (global) {
  "use strict";

  const U = {};

  U.TAU = Math.PI * 2;
  U.clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.rand = (a, b) => a + Math.random() * (b - a);
  U.randInt = (a, b) => Math.floor(U.rand(a, b + 1));
  U.pick = (arr) => arr[(Math.random() * arr.length) | 0];
  U.dist2 = (ax, ay, bx, by) => {
    const dx = ax - bx, dy = ay - by;
    return dx * dx + dy * dy;
  };
  U.dist = (ax, ay, bx, by) => Math.sqrt(U.dist2(ax, ay, bx, by));
  U.angle = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);
  U.angleLerp = (a, b, t) => {
    let d = ((b - a + Math.PI) % U.TAU) - Math.PI;
    if (d < -Math.PI) d += U.TAU;
    return a + d * t;
  };
  U.norm = (x, y) => {
    const l = Math.hypot(x, y) || 1;
    return { x: x / l, y: y / l, len: l };
  };

  // hex -> rgba string
  U.hexToRgba = (hex, a) => {
    const h = hex.replace("#", "");
    const r = parseInt(h.substring(0, 2), 16);
    const g = parseInt(h.substring(2, 4), 16);
    const b = parseInt(h.substring(4, 6), 16);
    return `rgba(${r},${g},${b},${a})`;
  };

  // simple seeded-ish room code
  U.roomCode = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "";
    for (let i = 0; i < 6; i++) s += chars[(Math.random() * chars.length) | 0];
    return s;
  };

  // shake helper container
  U.makeShake = () => {
    let mag = 0, t = 0;
    return {
      add(m) { mag = Math.max(mag, m); t = 1; },
      update(dt) { t = Math.max(0, t - dt * 3); mag *= 0.86; },
      get x() { return t > 0 ? (Math.random() - 0.5) * mag * 2 : 0; },
      get y() { return t > 0 ? (Math.random() - 0.5) * mag * 2 : 0; },
    };
  };

  // object pool
  U.Pool = class {
    constructor(factory) { this.factory = factory; this.free = []; this.active = []; }
    get() {
      const o = this.free.pop() || this.factory();
      o._dead = false;
      this.active.push(o);
      return o;
    }
    reclaim() {
      for (let i = this.active.length - 1; i >= 0; i--) {
        if (this.active[i]._dead) {
          this.free.push(this.active[i]);
          this.active.splice(i, 1);
        }
      }
    }
    clear() {
      this.free.push(...this.active);
      this.active.length = 0;
    }
  };

  global.U = U;
})(window);
