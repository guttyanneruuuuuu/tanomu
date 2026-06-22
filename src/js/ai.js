/* ===== BRAIN JUICE SURGE — ai.js ===== */
(function (global) {
  "use strict";

  class AI {
    constructor(difficulty) {
      this.diff = difficulty || "normal";
      const cfg = {
        easy:   { react: 26, suckTarget: 6,  fireGap: 80, aimErr: 0.45, dodge: 0.4, useOd: 0.3 },
        normal: { react: 16, suckTarget: 10, fireGap: 55, aimErr: 0.25, dodge: 0.65, useOd: 0.6 },
        hard:   { react: 9,  suckTarget: 14, fireGap: 40, aimErr: 0.12, dodge: 0.85, useOd: 0.85 },
        reaper: { react: 4,  suckTarget: 18, fireGap: 28, aimErr: 0.04, dodge: 0.97, useOd: 1.0 },
      }[this.diff] || {};
      this.cfg = cfg;
      this.t = 0;
      this.mode = "gather";
      this.fireTimer = 0;
      this.releaseNow = false;
    }

    think(me, foe, orbs, bullets, w, h) {
      const out = { mx: 0, my: 0, suck: false, fire: null, od: false, aim: me.facing };
      this.t++;
      this.fireTimer++;
      const c = this.cfg;

      // threat: incoming bullets
      let nearestThreat = null, threatDist = Infinity;
      for (const b of bullets) {
        if (b.owner === me) continue;
        const d = Utils.dist(b.x, b.y, me.x, me.y);
        // is it heading toward me?
        const toMe = Utils.angle(b.x, b.y, me.x, me.y);
        const head = Math.atan2(b.vy, b.vx);
        if (Math.abs(Utils.angleDiff(toMe, head)) < 0.6 && d < threatDist) {
          threatDist = d; nearestThreat = b;
        }
      }

      // dodge
      if (nearestThreat && threatDist < 170 && Math.random() < c.dodge) {
        const perp = Math.atan2(nearestThreat.vy, nearestThreat.vx) + Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1);
        out.mx = Math.cos(perp); out.my = Math.sin(perp);
      }

      // overdrive
      if (me.odReady() && Math.random() < c.useOd && foe && Utils.dist(me.x, me.y, foe.x, foe.y) < 400) {
        out.od = true;
      }

      // decide gather vs fire
      if (me.charge.length >= c.suckTarget) this.mode = "fire";
      else if (me.charge.length === 0) this.mode = "gather";

      if (this.mode === "gather") {
        out.suck = true;
        // move toward nearest orb
        let no = null, nd = Infinity;
        for (const o of orbs) {
          const d = Utils.dist(o.x, o.y, me.x, me.y);
          if (d < nd) { nd = d; no = o; }
        }
        if (no && nd > me.suckRadius * 0.6 && !out.mx && !out.my) {
          const a = Utils.angle(me.x, me.y, no.x, no.y);
          out.mx = Math.cos(a) * 0.8; out.my = Math.sin(a) * 0.8;
        }
      } else {
        // aim at foe with lead
        if (foe) {
          const lead = 12;
          const px = foe.x + foe.vx * lead;
          const py = foe.y + foe.vy * lead;
          let a = Utils.angle(me.x, me.y, px, py);
          a += Utils.rand(-c.aimErr, c.aimErr);
          out.aim = a;
          if (this.fireTimer > c.fireGap) {
            this.fireTimer = 0;
            const d = Utils.dist(me.x, me.y, foe.x, foe.y);
            out.fire = { dir: a, pattern: d > 300 ? "fan" : "spread", count: me.charge.length };
            this.mode = "gather";
          } else {
            out.suck = true; // keep charging while aiming
          }
        }
      }
      return out;
    }
  }

  global.AI = AI;
})(window);
