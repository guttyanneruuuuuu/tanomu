/* ===== VACUUM REAPER — entities.js ===== */
(function (global) {
  "use strict";

  const ELEMENTS = {
    none: { color: "#cdbfb0", name: "" },
    fire: { color: "#e8704a", name: "炎" },
    ice:  { color: "#7fb0c9", name: "氷" },
    bolt: { color: "#e8c170", name: "雷" },
  };

  // ---- Player ----
  class Player {
    constructor(id, x, y, color) {
      this.id = id;
      this.x = x; this.y = y;
      this.vx = 0; this.vy = 0;
      this.r = 20;
      this.color = color;
      this.angle = -Math.PI / 2;     // facing
      this.aim = -Math.PI / 2;       // aim direction
      this.hp = 100; this.maxHp = 100;
      this.gravity = 0;              // 0..100 -> blackout
      this.maxGravity = 100;
      this.orbit = [];               // captured objects orbiting (ammo)
      this.maxOrbit = 14;
      this.sucking = false;
      this.suckAngle = -Math.PI / 2; // direction the vacuum mouth points
      this.alive = true;
      this.combo = 0;
      this.comboTimer = 0;
      this.invuln = 0;
      this.dashCd = 0;
      this.blackoutActive = 0;
      this.facingScale = 1;
      this.score = 0;
      this.stunned = 0;
      this.flash = 0;
    }

    get mass() {
      // base + per orbit weight
      let w = 0;
      for (const o of this.orbit) w += o.weight;
      return 1 + w;
    }
    get speedFactor() {
      // heavier => slower; sucking => slower
      let f = 1 / (1 + (this.mass - 1) * 0.10);
      if (this.sucking) f *= 0.55;
      if (this.stunned > 0) f *= 0.2;
      return f;
    }
    get turnFactor() {
      return 1 / (1 + (this.mass - 1) * 0.14);
    }
    addAmmo(obj) {
      if (this.orbit.length >= this.maxOrbit) {
        // overflow: replace lightest debris if incoming is better
        return false;
      }
      this.orbit.push(obj);
      return true;
    }
    damage(amount) {
      if (this.invuln > 0) return false;
      this.hp = Math.max(0, this.hp - amount);
      this.gravity = Math.min(this.maxGravity, this.gravity + amount * 0.85);
      this.invuln = 0.35;
      this.flash = 1;
      if (this.hp <= 0) this.alive = false;
      return true;
    }
  }

  // ---- Floating ammo object captured in orbit (visual + stats) ----
  function makeAmmo(layer, element, weight, damage) {
    return {
      layer, element, weight, damage,
      orbitAngle: Math.random() * Math.PI * 2,
      orbitDist: 0,
      size: layer === "core" ? 11 : layer === "enemy" ? 16 : 8,
      charged: false,
    };
  }

  // ---- Debris / Core scattered on the field ----
  class FieldObject {
    constructor(x, y, kind) {
      this.x = x; this.y = y;
      this.vx = U.rand(-8, 8); this.vy = U.rand(-8, 8);
      this.kind = kind; // "debris" | "core"
      this.element = kind === "core" ? U.pick(["fire", "ice", "bolt"]) : "none";
      this.r = kind === "core" ? 13 : U.rand(8, 12);
      this.weight = kind === "core" ? 2.2 : 1;
      this.rot = Math.random() * Math.PI * 2;
      this.rotSpd = U.rand(-2, 2);
      this.shape = U.randInt(0, 3);
      this._dead = false;
      this.spawnT = 0.6; // pop-in
    }
  }

  // ---- Projectile (shot pellet) ----
  class Projectile {
    reset(owner, x, y, vx, vy, layer, element, damage, charged) {
      this.owner = owner;
      this.x = x; this.y = y; this.vx = vx; this.vy = vy;
      this.layer = layer; this.element = element;
      this.damage = damage;
      this.r = layer === "enemy" ? 18 : layer === "core" ? 8 : 6;
      this.life = 3.2;
      this.bounces = 0;
      this.maxBounces = 2;
      this.charged = !!charged;
      this.suckable = false; // becomes true after first bounce (rebound combo)
      this.trail = [];
      this._dead = false;
      this.isBlackout = false;
      this.scale = 1;
      return this;
    }
  }

  // ---- Particle ----
  class Particle {
    reset(x, y, vx, vy, color, life, size) {
      this.x = x; this.y = y; this.vx = vx; this.vy = vy;
      this.color = color; this.life = life; this.maxLife = life;
      this.size = size; this._dead = false;
      this.grav = 0;
      return this;
    }
  }

  global.Ent = { Player, FieldObject, Projectile, Particle, makeAmmo, ELEMENTS };
})(window);
