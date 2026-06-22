/* ===== BRAIN JUICE SURGE — utils.js ===== */
(function (global) {
  "use strict";

  const Utils = {
    rand(min, max) { return Math.random() * (max - min) + min; },
    randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; },
    clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; },
    lerp(a, b, t) { return a + (b - a) * t; },
    dist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); },
    dist2(x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1; return dx * dx + dy * dy; },
    angle(x1, y1, x2, y2) { return Math.atan2(y2 - y1, x2 - x1); },
    angleDiff(a, b) {
      let d = b - a;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return d;
    },
    id() { return Math.random().toString(36).slice(2, 10); },
    roomCode() {
      const c = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      let s = "";
      for (let i = 0; i < 6; i++) s += c[Math.floor(Math.random() * c.length)];
      return s;
    },
    // smooth color blend "rgba" helper
    rgba(r, g, b, a) { return `rgba(${r|0},${g|0},${b|0},${a})`; },
    pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; },
    now() { return (global.performance && performance.now) ? performance.now() : Date.now(); },
  };

  // Orb / projectile color palette (NON-neon, rich glassy)
  Utils.PALETTE = {
    white:  { core: "#ffffff", glow: "#cdd8ff", r: 205, g: 216, b: 255 },
    fire:   { core: "#ffd27a", glow: "#ff8a3d", r: 255, g: 138, b: 61 },
    ice:    { core: "#bfe8ff", glow: "#5ad1ff", r: 90,  g: 209, b: 255 },
  };

  global.Utils = Utils;
})(window);
