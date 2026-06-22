/* ===== BRAIN JUICE SURGE — entities.js ===== */
(function (global) {
  "use strict";

  const PAL = Utils.PALETTE;

  // ===== Player (the "vacuum ship") =====
  class Player {
    constructor(x, y, idx, color) {
      this.idx = idx;
      this.x = x; this.y = y;
      this.vx = 0; this.vy = 0;
      this.radius = 26;
      this.maxHp = 100;
      this.hp = 100;
      this.color = color;           // {core, glow, r,g,b}
      this.facing = idx === 0 ? 0 : Math.PI;

      this.sucking = false;
      this.suckRadius = 190;
      this.charge = [];             // array of {pal} captured orbs
      this.maxCharge = 26;

      this.od = 0;                  // overdrive gauge 0..100
      this.maxOd = 100;
      this.odCooldown = 0;

      this.combo = 0;
      this.comboTimer = 0;

      this.hitFlash = 0;
      this.slow = 0;                // ice slow frames
      this.dead = false;
      this.spin = 0;
      this.speed = 0.85;            // accel factor
      this.bob = Math.random() * Math.PI * 2;
    }

    update(input, w, h) {
      this.bob += 0.08;
      // movement
      const mv = this.slow > 0 ? 0.45 : 1;
      const accel = this.speed * mv;
      this.vx += (input.mx || 0) * accel;
      this.vy += (input.my || 0) * accel;
      // weight from charge (more orbs = heavier but capped for snappiness)
      const weight = 1 + Math.min(this.charge.length, this.maxCharge) * 0.018;
      const fr = 0.86;
      this.vx *= fr; this.vy *= fr;
      this.x += this.vx / weight;
      this.y += this.vy / weight;
      // bounds
      const m = this.radius;
      if (this.x < m) { this.x = m; this.vx *= -0.4; }
      if (this.x > w - m) { this.x = w - m; this.vx *= -0.4; }
      if (this.y < m) { this.y = m; this.vy *= -0.4; }
      if (this.y > h - m) { this.y = h - m; this.vy *= -0.4; }

      if (Math.abs(this.vx) + Math.abs(this.vy) > 0.5)
        this.facing = Math.atan2(this.vy, this.vx);

      this.sucking = !!input.suck;
      this.spin += this.sucking ? 0.28 : 0.08;

      if (this.hitFlash > 0) this.hitFlash--;
      if (this.slow > 0) this.slow--;
      if (this.odCooldown > 0) this.odCooldown--;
      if (this.comboTimer > 0) { this.comboTimer--; if (this.comboTimer === 0) this.combo = 0; }
    }

    addCharge(pal) {
      if (this.charge.length < this.maxCharge) {
        this.charge.push({ pal, a: Math.random() * Math.PI * 2 });
        return true;
      }
      return false;
    }

    takeDamage(dmg) {
      this.hp -= dmg;
      this.hitFlash = 10;
      this.od = Utils.clamp(this.od + dmg * 0.9, 0, this.maxOd);
      if (this.hp <= 0) { this.hp = 0; this.dead = true; }
    }

    addCombo() {
      this.combo++;
      this.comboTimer = 110;
    }

    odReady() { return this.od >= this.maxOd && this.odCooldown === 0; }

    draw(ctx) {
      const breathe = Math.sin(this.bob) * 2;
      const r = this.radius + breathe;
      const c = this.color;

      // orbiting charge orbs (shield)
      const n = this.charge.length;
      for (let i = 0; i < n; i++) {
        const o = this.charge[i];
        const orbit = r + 16 + (i % 3) * 7;
        const a = this.spin * 0.9 + (i / n) * Math.PI * 2;
        const ox = this.x + Math.cos(a) * orbit;
        const oy = this.y + Math.sin(a) * orbit;
        drawOrb(ctx, ox, oy, 5, o.pal);
      }

      // drop shadow (fake 3D ground)
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.ellipse(this.x, this.y + r + 10, r * 0.9, r * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // suck field
      if (this.sucking) {
        const pulse = (Math.sin(this.bob * 3) + 1) * 0.5;
        const g = ctx.createRadialGradient(this.x, this.y, r, this.x, this.y, this.suckRadius);
        g.addColorStop(0, Utils.rgba(c.r, c.g, c.b, 0.18 + pulse * 0.06));
        g.addColorStop(1, Utils.rgba(c.r, c.g, c.b, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(this.x, this.y, this.suckRadius, 0, Math.PI * 2); ctx.fill();
        // swirl ring
        ctx.save();
        ctx.translate(this.x, this.y); ctx.rotate(this.spin);
        ctx.strokeStyle = Utils.rgba(c.r, c.g, c.b, 0.35);
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 60; i++) {
          const t = i / 60 * Math.PI * 4;
          const rr = 30 + t * 11;
          const px = Math.cos(t) * rr, py = Math.sin(t) * rr;
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }

      // body — glassy 3D sphere
      const bg = ctx.createRadialGradient(this.x - r * 0.35, this.y - r * 0.4, r * 0.1, this.x, this.y, r);
      bg.addColorStop(0, "#ffffff");
      bg.addColorStop(0.35, c.core);
      bg.addColorStop(1, c.glow);
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(this.x, this.y, r, 0, Math.PI * 2); ctx.fill();

      // rim light
      ctx.strokeStyle = Utils.rgba(255, 255, 255, 0.5);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(this.x, this.y, r - 1, -2.4, -0.6); ctx.stroke();

      // glossy highlight
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.beginPath();
      ctx.ellipse(this.x - r * 0.32, this.y - r * 0.38, r * 0.22, r * 0.13, -0.6, 0, Math.PI * 2);
      ctx.fill();

      // facing eye / cannon
      const ex = this.x + Math.cos(this.facing) * r * 0.5;
      const ey = this.y + Math.sin(this.facing) * r * 0.5;
      ctx.fillStyle = "rgba(20,24,55,0.9)";
      ctx.beginPath(); ctx.arc(ex, ey, r * 0.28, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c.core;
      ctx.beginPath(); ctx.arc(ex, ey, r * 0.12, 0, Math.PI * 2); ctx.fill();

      // hit flash
      if (this.hitFlash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${this.hitFlash / 10 * 0.6})`;
        ctx.beginPath(); ctx.arc(this.x, this.y, r, 0, Math.PI * 2); ctx.fill();
      }

      // OD ready aura
      if (this.odReady()) {
        ctx.strokeStyle = `rgba(255,207,107,${0.4 + Math.sin(this.bob * 4) * 0.3})`;
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(this.x, this.y, r + 10, 0, Math.PI * 2); ctx.stroke();
      }

      // ice slow
      if (this.slow > 0) {
        ctx.strokeStyle = `rgba(140,220,255,${0.5})`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(this.x, this.y, r + 4, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  // ===== Orb (floating ammo) =====
  class Orb {
    constructor(x, y, type) {
      this.id = Utils.id();
      this.x = x; this.y = y;
      this.vx = Utils.rand(-0.6, 0.6);
      this.vy = Utils.rand(-0.6, 0.6);
      this.type = type || "white";
      this.pal = PAL[this.type];
      this.radius = type === "white" ? 7 : 8;
      this.phase = Math.random() * Math.PI * 2;
    }
    update(w, h) {
      this.phase += 0.05;
      this.x += this.vx; this.y += this.vy;
      this.vx *= 0.99; this.vy *= 0.99;
      if (this.x < 10 || this.x > w - 10) this.vx *= -1;
      if (this.y < 10 || this.y > h - 10) this.vy *= -1;
      this.x = Utils.clamp(this.x, 10, w - 10);
      this.y = Utils.clamp(this.y, 10, h - 10);
    }
    draw(ctx) {
      const r = this.radius + Math.sin(this.phase) * 1.2;
      drawOrb(ctx, this.x, this.y, r, this.pal);
    }
  }

  // ===== Bullet (fired projectile) =====
  class Bullet {
    constructor(x, y, vx, vy, owner, pal, dmg, type) {
      this.id = Utils.id();
      this.x = x; this.y = y; this.vx = vx; this.vy = vy;
      this.owner = owner;
      this.pal = pal;
      this.type = type || "white";
      this.dmg = dmg;
      this.radius = 7 + Math.min(dmg, 18) * 0.4;
      this.life = 240;
      this.bounces = 0;
      this.maxBounces = 2;
      this.enhanced = false;
      this.trail = [];
    }
    update(w, h) {
      this.trail.push({ x: this.x, y: this.y });
      if (this.trail.length > 7) this.trail.shift();
      this.x += this.vx; this.y += this.vy;
      this.life--;
      const m = this.radius;
      let bounced = false;
      if (this.x < m) { this.x = m; this.vx = Math.abs(this.vx) * 0.92; bounced = true; }
      if (this.x > w - m) { this.x = w - m; this.vx = -Math.abs(this.vx) * 0.92; bounced = true; }
      if (this.y < m) { this.y = m; this.vy = Math.abs(this.vy) * 0.92; bounced = true; }
      if (this.y > h - m) { this.y = h - m; this.vy = -Math.abs(this.vy) * 0.92; bounced = true; }
      if (bounced) { this.bounces++; this.canSuck = true; if (Sfx) Sfx.bounce(); }
      return this.life > 0 && this.bounces <= this.maxBounces;
    }
    draw(ctx) {
      // trail
      for (let i = 0; i < this.trail.length; i++) {
        const t = this.trail[i];
        const a = (i / this.trail.length) * 0.4;
        ctx.fillStyle = Utils.rgba(this.pal.r, this.pal.g, this.pal.b, a);
        ctx.beginPath(); ctx.arc(t.x, t.y, this.radius * (i / this.trail.length), 0, Math.PI * 2); ctx.fill();
      }
      drawOrb(ctx, this.x, this.y, this.radius, this.pal, this.enhanced);
      if (this.enhanced) {
        ctx.strokeStyle = "rgba(255,207,107,0.8)";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(this.x, this.y, this.radius + 3, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  // shared glassy orb renderer
  function drawOrb(ctx, x, y, r, pal, enhanced) {
    // glow
    const gl = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
    gl.addColorStop(0, Utils.rgba(pal.r, pal.g, pal.b, 0.5));
    gl.addColorStop(1, Utils.rgba(pal.r, pal.g, pal.b, 0));
    ctx.fillStyle = gl;
    ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, Math.PI * 2); ctx.fill();
    // body
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.4, pal.core);
    g.addColorStop(1, pal.glow);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    // highlight
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.28, 0, Math.PI * 2); ctx.fill();
  }

  global.Player = Player;
  global.Orb = Orb;
  global.Bullet = Bullet;
  global.drawOrb = drawOrb;
})(window);
