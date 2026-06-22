/* ===== BRAIN JUICE SURGE — effects.js ===== */
(function (global) {
  "use strict";

  class Particle {
    constructor(x, y, vx, vy, r, g, b, life, size, grav) {
      this.x = x; this.y = y; this.vx = vx; this.vy = vy;
      this.r = r; this.g = g; this.b = b;
      this.life = life; this.maxLife = life;
      this.size = size; this.grav = grav || 0;
    }
    update() {
      this.x += this.vx; this.y += this.vy;
      this.vy += this.grav; this.vx *= 0.97; this.vy *= 0.97;
      this.life--;
    }
    draw(ctx) {
      const a = this.life / this.maxLife;
      ctx.fillStyle = Utils.rgba(this.r, this.g, this.b, a);
      ctx.beginPath(); ctx.arc(this.x, this.y, this.size * a, 0, Math.PI * 2); ctx.fill();
    }
  }

  class Effects {
    constructor() {
      this.particles = [];
      this.texts = [];
      this.rings = [];
      this.shake = 0; this.shakeMag = 0;
      this.hitstop = 0;        // frames to freeze
      this.slowmo = 0;         // frames of slow-motion
      this.flash = 0;          // white flash 0..1
    }

    burst(x, y, n, pal, spd, life) {
      spd = spd || 5; life = life || 36;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = Utils.rand(spd * 0.3, spd);
        this.particles.push(new Particle(x, y, Math.cos(a) * s, Math.sin(a) * s,
          pal.r, pal.g, pal.b, Utils.rand(life * 0.6, life), Utils.rand(2, 5), 0.08));
      }
    }

    directional(x, y, dir, n, pal, spread) {
      spread = spread || 0.5;
      for (let i = 0; i < n; i++) {
        const a = dir + Utils.rand(-spread, spread);
        const s = Utils.rand(3, 9);
        this.particles.push(new Particle(x, y, Math.cos(a) * s, Math.sin(a) * s,
          pal.r, pal.g, pal.b, Utils.rand(18, 40), Utils.rand(2, 5), 0));
      }
    }

    suckStream(x, y, tx, ty, pal) {
      const a = Utils.angle(tx, ty, x, y) + Utils.rand(-0.4, 0.4);
      const d = Utils.rand(40, 90);
      const sx = tx + Math.cos(a) * d, sy = ty + Math.sin(a) * d;
      const vx = (tx - sx) * 0.07, vy = (ty - sy) * 0.07;
      this.particles.push(new Particle(sx, sy, vx, vy, pal.r, pal.g, pal.b, 30, Utils.rand(2, 4), 0));
    }

    ring(x, y, pal, max, w) {
      this.rings.push({ x, y, r: 4, max: max || 80, life: 26, maxLife: 26, pal, w: w || 4 });
    }

    text(x, y, str, color, size) {
      this.texts.push({ x, y, str, color: color || "#ffcf6b", size: size || 22, life: 50, maxLife: 50, vy: -1.1 });
    }

    hit(x, y, pal, big) {
      this.burst(x, y, big ? 26 : 14, pal, big ? 8 : 5);
      this.ring(x, y, pal, big ? 120 : 70);
      this.shake = big ? 16 : 9; this.shakeMag = big ? 7 : 4;
      this.hitstop = big ? 5 : 2;
      if (big) { this.flash = 0.5; this.slowmo = 14; }
    }

    overdrive(x, y, pal) {
      for (let i = 0; i < 50; i++) {
        const a = (i / 50) * Math.PI * 2;
        const s = Utils.rand(5, 12);
        this.particles.push(new Particle(x, y, Math.cos(a) * s, Math.sin(a) * s, pal.r, pal.g, pal.b, Utils.rand(40, 80), Utils.rand(3, 7), 0));
      }
      this.ring(x, y, pal, 260, 8);
      this.ring(x, y, pal, 180, 6);
      this.shake = 28; this.shakeMag = 12;
      this.flash = 0.8; this.slowmo = 30; this.hitstop = 8;
    }

    update() {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        this.particles[i].update();
        if (this.particles[i].life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.r += (r.max - r.r) * 0.22; r.life--;
        if (r.life <= 0) this.rings.splice(i, 1);
      }
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.y += t.vy; t.vy *= 0.96; t.life--;
        if (t.life <= 0) this.texts.splice(i, 1);
      }
      if (this.shake > 0) this.shake--;
      if (this.hitstop > 0) this.hitstop--;
      if (this.slowmo > 0) this.slowmo--;
      if (this.flash > 0) this.flash = Math.max(0, this.flash - 0.06);
    }

    preDraw(ctx) {
      if (this.shake > 0) {
        const m = this.shakeMag * (this.shake / 16);
        ctx.translate(Utils.rand(-m, m), Utils.rand(-m, m));
      }
    }

    draw(ctx) {
      for (const r of this.rings) {
        const a = r.life / r.maxLife;
        ctx.strokeStyle = Utils.rgba(r.pal.r, r.pal.g, r.pal.b, a * 0.8);
        ctx.lineWidth = r.w * a;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
      }
      for (const p of this.particles) p.draw(ctx);
      ctx.textAlign = "center";
      ctx.font = "900 1px 'Saira Condensed'";
      for (const t of this.texts) {
        const a = Math.min(1, t.life / t.maxLife * 1.5);
        ctx.font = `900 ${t.size}px 'Saira Condensed', sans-serif`;
        ctx.fillStyle = t.color.startsWith("#") ? t.color : t.color;
        ctx.globalAlpha = a;
        ctx.fillText(t.str, t.x, t.y);
        ctx.globalAlpha = 1;
      }
    }

    drawFlash(ctx, w, h) {
      if (this.flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${this.flash})`;
        ctx.fillRect(0, 0, w, h);
      }
    }

    clear() {
      this.particles = []; this.texts = []; this.rings = [];
      this.shake = 0; this.hitstop = 0; this.slowmo = 0; this.flash = 0;
    }
  }

  global.Effects = Effects;
})(window);
