/* ===== VACUUM REAPER — ai.js (adaptive-ish opponent) ===== */
(function (global) {
  "use strict";

  const PROFILES = {
    easy:   { react: 0.55, aim: 0.55, aggression: 0.4, suckUrge: 0.6, blackoutSmart: 0.2, lead: 0.3, learnRate: 0.02 },
    normal: { react: 0.30, aim: 0.78, aggression: 0.6, suckUrge: 0.8, blackoutSmart: 0.5, lead: 0.7, learnRate: 0.05 },
    hard:   { react: 0.16, aim: 0.9,  aggression: 0.8, suckUrge: 1.0, blackoutSmart: 0.8, lead: 0.95, learnRate: 0.08 },
    reaper: { react: 0.07, aim: 0.98, aggression: 0.95, suckUrge: 1.2, blackoutSmart: 1.0, lead: 1.0, learnRate: 0.12 },
  };

  class AI {
    constructor(diff) {
      this.p = PROFILES[diff] || PROFILES.normal;
      this.timer = 0;
      this.decision = "gather";
      this.targetX = 0; this.targetY = 0;
      this.suckT = 0;
      this.reactClock = 0;
      // "learning": track opponent fire timing to anticipate
      this.oppFireHist = [];
      this.dodgeBias = 0;
    }

    // called by game each frame; returns an input object identical to human input
    think(self, foe, field, projectiles, dt, arena) {
      const inp = { moveX: 0, moveY: 0, sucking: false, fire: null, burst: false, blackout: false, aim: self.aim };
      this.reactClock -= dt;
      this.suckT -= dt;

      // -- threat detection: incoming projectiles --
      let threat = null, threatD = 1e9;
      for (const pr of projectiles) {
        if (pr.owner === self.id || pr._dead) continue;
        const d = U.dist(self.x, self.y, pr.x, pr.y);
        // is it heading toward us?
        const toMe = U.norm(self.x - pr.x, self.y - pr.y);
        const dot = toMe.x * pr.vx + toMe.y * pr.vy;
        if (dot > 0 && d < 260 && d < threatD) { threat = pr; threatD = d; }
      }

      // -- decision cadence --
      if (this.reactClock <= 0) {
        this.reactClock = this.p.react + U.rand(0, 0.12);
        this._decide(self, foe, field, projectiles);
      }

      const aggro = this.p.aggression;

      // ===== Dodge incoming =====
      if (threat) {
        // strafe perpendicular to threat velocity
        const perp = { x: -threat.vy, y: threat.vx };
        const side = (this.dodgeBias = this.dodgeBias || (Math.random() < 0.5 ? 1 : -1));
        const n = U.norm(perp.x * side, perp.y * side);
        inp.moveX = n.x; inp.moveY = n.y;
        // option to counter-suck the projectile if smart & close
        if (threatD < 130 && this.p.suckUrge > 0.7 && self.orbit.length < self.maxOrbit) {
          inp.sucking = true;
          self.suckAngle = U.angle(self.x, self.y, threat.x, threat.y);
        }
      } else {
        // ===== Behaviour by decision =====
        if (this.decision === "gather") {
          // go to nearest field object & suck
          let best = null, bd = 1e9;
          for (const o of field) {
            const d = U.dist2(self.x, self.y, o.x, o.y);
            if (d < bd) { bd = d; best = o; }
          }
          if (best) {
            const a = U.angle(self.x, self.y, best.x, best.y);
            inp.moveX = Math.cos(a); inp.moveY = Math.sin(a);
            if (Math.sqrt(bd) < 150 && self.orbit.length < self.maxOrbit) {
              inp.sucking = true;
              self.suckAngle = a;
            }
          } else {
            // wander
            inp.moveX = Math.cos(this.timer); inp.moveY = Math.sin(this.timer * 1.3);
          }
        } else if (this.decision === "attack") {
          // keep medium distance, aim at predicted foe position
          const d = U.dist(self.x, self.y, foe.x, foe.y);
          const ideal = 260;
          const a2foe = U.angle(self.x, self.y, foe.x, foe.y);
          if (d < ideal - 40) { inp.moveX = -Math.cos(a2foe); inp.moveY = -Math.sin(a2foe); }
          else if (d > ideal + 60) { inp.moveX = Math.cos(a2foe); inp.moveY = Math.sin(a2foe); }
          else {
            // strafe
            inp.moveX = -Math.sin(a2foe) * 0.6; inp.moveY = Math.cos(a2foe) * 0.6;
          }
          // aim with lead
          const lead = this.p.lead;
          const tx = foe.x + foe.vx * lead * 0.5;
          const ty = foe.y + foe.vy * lead * 0.5;
          const aimWant = U.angle(self.x, self.y, tx, ty);
          self.aim = U.angleLerp(self.aim, aimWant, this.p.aim);
          inp.aim = self.aim;

          // fire if we have ammo
          if (self.orbit.length > 0 && this.reactClock < 0.05 && Math.random() < aggro) {
            // choose pattern
            const pat = self.orbit.length > 6 ? "fan" : (self.orbit.length > 3 ? "line" : "spiral");
            inp.fire = { dir: self.aim, pattern: pat };
          } else if (self.orbit.length === 0) {
            this.decision = "gather";
          }
        }
      }

      // ===== Blackout decision =====
      if (self.gravity >= self.maxGravity && Math.random() < this.p.blackoutSmart) {
        const d = U.dist(self.x, self.y, foe.x, foe.y);
        if (d < 420 || self.hp < 30) inp.blackout = true;
      }

      this.timer += dt;
      return inp;
    }

    _decide(self, foe) {
      if (self.orbit.length < 3) this.decision = "gather";
      else if (self.orbit.length >= 3 && Math.random() < this.p.aggression) this.decision = "attack";
      else if (Math.random() < 0.4) this.decision = "gather";
      else this.decision = "attack";
    }
  }

  global.AI = AI;
})(window);
