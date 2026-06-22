/* ===== VACUUM REAPER — game.js (core engine) ===== */
(function (global) {
  "use strict";

  const { Player, FieldObject, Projectile, Particle, makeAmmo, ELEMENTS } = global.Ent;

  // Tuning constants
  const CFG = {
    accel: 1400,
    friction: 0.86,
    maxSpeed: 320,
    suckRange: 175,
    suckPull: 900,
    suckCone: Math.PI * 0.7,
    orbitBaseR: 34,
    fireSpeed: 560,
    burstSpeed: 720,
    debrisDmg: 5,
    coreDmg: 9,
    enemyDmg: 26,
    chargedMul: 1.7,
    fieldTarget: 26,
    spawnInterval: 0.55,
    comboWindow: 2.4,
    roundsToWin: 2, // best of 3
  };

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.W = 0; this.H = 0;
      this.running = false;
      this.paused = false;
      this.mode = "ai";
      this.shake = U.makeShake();

      this.players = [];
      this.field = [];
      this.projPool = new U.Pool(() => new Projectile());
      this.particles = new U.Pool(() => new Particle());
      this.spawnT = 0;
      this.lastT = 0;
      this.ai = null;
      this.net = null;
      this.localPlayerIndex = 0; // which player the local input controls (for online)
      this.round = 1;
      this.wins = [0, 0];
      this.state = "play"; // play | roundEnd | matchEnd
      this.stateTimer = 0;
      this.onMatchEnd = null;
      this.onRoundEnd = null;
      this.onHud = null;
      this.bgPhase = 0;
      this.netSendT = 0;
      this.bo = null; // blackout flash effect

      this._loop = this._loop.bind(this);
      this.resize();
      global.addEventListener("resize", () => this.resize());
    }

    resize() {
      const r = this.canvas.getBoundingClientRect();
      this.W = r.width; this.H = r.height;
      this.canvas.width = Math.floor(this.W * this.dpr);
      this.canvas.height = Math.floor(this.H * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    // ---------- Setup ----------
    start(opts) {
      this.mode = opts.mode;
      this.difficulty = opts.difficulty || "normal";
      this.localPlayerIndex = opts.localPlayerIndex != null ? opts.localPlayerIndex : 0;
      this.net = opts.net || null;
      this.onMatchEnd = opts.onMatchEnd;
      this.onRoundEnd = opts.onRoundEnd;
      this.onHud = opts.onHud;
      this.round = 1; this.wins = [0, 0];
      this.twoP = (opts.mode === "local");
      this.solo = (opts.mode === "solo");
      this.online = (opts.mode === "online");
      if (this.mode === "ai") this.ai = new global.AI(this.difficulty);
      this._setupRound();
      this.running = true;
      this.lastT = performance.now();
      requestAnimationFrame(this._loop);
    }

    _setupRound() {
      const W = this.W, H = this.H;
      this.players = [
        new Player(0, W * 0.25, H * 0.5, getCss("--p1") || "#e8855b"),
        new Player(1, W * 0.75, H * 0.5, getCss("--p2") || "#5b8a8f"),
      ];
      this.players[0].aim = 0;
      this.players[1].aim = Math.PI;
      this.field = [];
      this.projPool.clear();
      this.particles.clear();
      // initial field scatter
      for (let i = 0; i < CFG.fieldTarget; i++) this._spawnFieldObject(true);
      this.state = "play";
      this.stateTimer = 0;
      if (this.ai) this.ai = new global.AI(this.difficulty);
    }

    _spawnFieldObject(initial) {
      const W = this.W, H = this.H;
      const kind = Math.random() < 0.22 ? "core" : "debris";
      let x, y, tries = 0;
      do {
        x = U.rand(60, W - 60);
        y = U.rand(80, H - 60);
        tries++;
      } while (tries < 8 && this.players.some((p) => U.dist2(x, y, p.x, p.y) < 130 * 130));
      const o = new FieldObject(x, y, kind);
      if (initial) o.spawnT = 0;
      this.field.push(o);
    }

    // ---------- Input application ----------
    applyInput(playerIdx, inp) {
      const p = this.players[playerIdx];
      if (!p || !p.alive) return;
      this._pendingInput = this._pendingInput || {};
      this._pendingInput[playerIdx] = inp;
    }

    // ---------- Main loop ----------
    _loop(t) {
      if (!this.running) return;
      let dt = (t - this.lastT) / 1000;
      if (dt > 0.05) dt = 0.05;
      this.lastT = t;
      if (!this.paused) this._update(dt);
      this._render();
      requestAnimationFrame(this._loop);
    }

    _update(dt) {
      this.bgPhase += dt * 0.2;
      this.shake.update(dt);
      if (this.bo) { this.bo.t -= dt; if (this.bo.t <= 0) this.bo = null; }

      // state transitions
      if (this.state === "roundEnd") {
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          if (this.wins[0] >= CFG.roundsToWin || this.wins[1] >= CFG.roundsToWin) {
            this.state = "matchEnd";
            this.running = false;
            if (this.onMatchEnd) this.onMatchEnd(this.wins[0] > this.wins[1] ? 0 : 1, this.wins);
            return;
          } else {
            this.round++;
            this._setupRound();
            if (this.onRoundEnd) this.onRoundEnd(this.round);
          }
        }
        // still update particles for nice effect
        this._updateParticles(dt);
        return;
      }

      // gather inputs
      const inputs = this._pendingInput || {};
      this._pendingInput = {};

      // AI input
      if (this.mode === "ai" && this.players[1].alive) {
        inputs[1] = this.ai.think(this.players[1], this.players[0], this.field, this.projPool.active, dt, { W: this.W, H: this.H });
      }

      // apply per player
      for (let i = 0; i < this.players.length; i++) {
        const p = this.players[i];
        if (!p.alive) continue;
        const inp = inputs[i];
        if (inp) this._applyPlayer(p, inp, dt);
        else { p.sucking = false; }
        this._physicsPlayer(p, dt);
      }

      this._updateField(dt);
      this._updateProjectiles(dt);
      this._updateParticles(dt);

      // spawn field over time
      this.spawnT -= dt;
      if (this.spawnT <= 0 && this.field.length < CFG.fieldTarget) {
        this.spawnT = CFG.spawnInterval;
        this._spawnFieldObject(false);
      }

      // combo timers
      for (const p of this.players) {
        if (p.comboTimer > 0) { p.comboTimer -= dt; if (p.comboTimer <= 0) p.combo = 0; }
        if (p.invuln > 0) p.invuln -= dt;
        if (p.stunned > 0) p.stunned -= dt;
        if (p.flash > 0) p.flash -= dt * 4;
        if (p.dashCd > 0) p.dashCd -= dt;
      }

      // death check
      if (this.state === "play") {
        const dead = this.players.findIndex((p) => !p.alive);
        if (dead >= 0 && !this.solo) {
          const winner = dead === 0 ? 1 : 0;
          this.wins[winner]++;
          this.state = "roundEnd";
          this.stateTimer = 2.2;
          this.shake.add(26);
          this._explosion(this.players[dead].x, this.players[dead].y, this.players[dead].color, 60);
          Sfx.bigHit();
        }
      }

      // network sync
      if (this.online && this.net) {
        this.netSendT -= dt;
        if (this.netSendT <= 0) {
          this.netSendT = 1 / 20;
          this._netSyncSend();
        }
      }

      if (this.onHud) this.onHud(this.players, this.round, this.wins);
    }

    _applyPlayer(p, inp, dt) {
      // movement
      const sf = p.speedFactor;
      if (inp.moveX || inp.moveY) {
        const n = U.norm(inp.moveX, inp.moveY);
        p.vx += n.x * CFG.accel * sf * dt;
        p.vy += n.y * CFG.accel * sf * dt;
        if (!inp.sucking) p.angle = Math.atan2(n.y, n.x);
      }
      if (inp.aim != null) p.aim = inp.aim;

      // sucking
      const wasSucking = p.sucking;
      p.sucking = !!inp.sucking && p.orbit.length < p.maxOrbit;
      if (p.sucking && !wasSucking) Sfx.suckStart();
      if (p.sucking) {
        // suckAngle defaults toward aim/move; AI sets it explicitly
        if (inp.suckAngle != null) p.suckAngle = inp.suckAngle;
        else p.suckAngle = p.aim;
        this._performSuck(p, dt);
      }

      // fire (release swipe)
      if (inp.fire) this._fire(p, inp.fire.dir, inp.fire.pattern || "fan");
      if (inp.burst) this._burst(p, inp.aim != null ? inp.aim : p.aim);

      // blackout
      if (inp.blackout && p.gravity >= p.maxGravity) this._blackout(p);
    }

    _physicsPlayer(p, dt) {
      p.vx *= CFG.friction; p.vy *= CFG.friction;
      const sp = Math.hypot(p.vx, p.vy);
      const maxS = CFG.maxSpeed * p.speedFactor;
      if (sp > maxS) { p.vx = p.vx / sp * maxS; p.vy = p.vy / sp * maxS; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      // walls
      const m = p.r;
      if (p.x < m) { p.x = m; p.vx = Math.abs(p.vx) * 0.4; }
      if (p.x > this.W - m) { p.x = this.W - m; p.vx = -Math.abs(p.vx) * 0.4; }
      if (p.y < m) { p.y = m; p.vy = Math.abs(p.vy) * 0.4; }
      if (p.y > this.H - m) { p.y = this.H - m; p.vy = -Math.abs(p.vy) * 0.4; }

      // orbit animation
      const orbR = CFG.orbitBaseR + p.orbit.length * 1.4;
      for (let i = 0; i < p.orbit.length; i++) {
        const o = p.orbit[i];
        o.orbitAngle += dt * (2.4 - p.orbit.length * 0.02);
        o.orbitDist = U.lerp(o.orbitDist, orbR + (i % 3) * 7, 0.15);
      }
    }

    _performSuck(p, dt) {
      // pull field objects within cone & range; capture when close
      const range2 = CFG.suckRange * CFG.suckRange;
      for (let i = this.field.length - 1; i >= 0; i--) {
        const o = this.field[i];
        if (o.spawnT > 0) continue;
        const d2 = U.dist2(p.x, p.y, o.x, o.y);
        if (d2 > range2) continue;
        const a = U.angle(p.x, p.y, o.x, o.y);
        let da = Math.abs(((a - p.suckAngle + Math.PI) % U.TAU) - Math.PI);
        if (da > CFG.suckCone / 2) continue;
        const d = Math.sqrt(d2) || 1;
        const pull = CFG.suckPull / d;
        o.vx += (p.x - o.x) / d * pull * dt * 2.5;
        o.vy += (p.y - o.y) / d * pull * dt * 2.5;
        if (d < p.r + 14 && p.orbit.length < p.maxOrbit) {
          // capture
          const layer = o.kind === "core" ? "core" : "debris";
          const dmg = o.kind === "core" ? CFG.coreDmg : CFG.debrisDmg;
          p.orbit.push(makeAmmo(layer, o.element, o.weight, dmg));
          Sfx.pickup(layer);
          this._spark(o.x, o.y, ELEMENTS[o.element]?.color || "#cdbfb0", 6);
          o._dead = true;
          this.field.splice(i, 1);
        }
      }

      // suck enemy projectiles that are reboundable (counter) or any after bounce
      for (const pr of this.projPool.active) {
        if (pr._dead) continue;
        if (pr.owner === p.id && !pr.suckable) continue; // own un-bounced
        const d2 = U.dist2(p.x, p.y, pr.x, pr.y);
        if (d2 > range2) continue;
        const a = U.angle(p.x, p.y, pr.x, pr.y);
        let da = Math.abs(((a - p.suckAngle + Math.PI) % U.TAU) - Math.PI);
        if (da > CFG.suckCone / 2) continue;
        const d = Math.sqrt(d2) || 1;
        pr.vx += (p.x - pr.x) / d * 1400 / d * dt * 3;
        pr.vy += (p.y - pr.y) / d * 1400 / d * dt * 3;
        if (d < p.r + 12 && p.orbit.length < p.maxOrbit) {
          // capture as charged ammo (rebound combo!)
          const amm = makeAmmo(pr.layer, pr.element, 1.4, pr.damage * 1.15);
          amm.charged = true;
          p.orbit.push(amm);
          // combo up
          p.combo++; p.comboTimer = CFG.comboWindow;
          Sfx.combo(p.combo);
          this._spark(pr.x, pr.y, "#e8c170", 10);
          pr._dead = true;
        }
      }

      // suck a weakened enemy player -> capture as human bomb
      const foe = this.players[p.id === 0 ? 1 : 0];
      if (foe && foe.alive && foe.hp <= 22) {
        const d2 = U.dist2(p.x, p.y, foe.x, foe.y);
        if (d2 < range2 * 0.6) {
          const a = U.angle(p.x, p.y, foe.x, foe.y);
          let da = Math.abs(((a - p.suckAngle + Math.PI) % U.TAU) - Math.PI);
          if (da < CFG.suckCone / 2) {
            const d = Math.sqrt(d2) || 1;
            foe.vx += (p.x - foe.x) / d * 600 * dt * (foe.stunned > 0 ? 3 : 1);
            foe.vy += (p.y - foe.y) / d * 600 * dt * (foe.stunned > 0 ? 3 : 1);
            foe.stunned = 0.4;
            if (d < p.r + 18) {
              // capture enemy as human bomb
              const amm = makeAmmo("enemy", "none", 0.8, CFG.enemyDmg);
              p.orbit.push(amm);
              foe.damage(40);
              foe.x = U.rand(this.W * 0.3, this.W * 0.7); foe.y = U.rand(this.H * 0.3, this.H * 0.7);
              foe.vx = foe.vy = 0;
              this._explosion(p.x, p.y, "#c9586e", 24);
              Sfx.bigHit();
              this.shake.add(14);
            }
          }
        }
      }
    }

    _fire(p, dir, pattern) {
      if (p.orbit.length === 0) return;
      const count = p.orbit.length;
      Sfx.fire(Math.min(8, count));
      this.shake.add(Math.min(8, 2 + count * 0.4));
      const ammos = p.orbit.splice(0, p.orbit.length);
      for (let i = 0; i < ammos.length; i++) {
        const a = ammos[i];
        let ang = dir;
        let speed = CFG.fireSpeed;
        if (pattern === "fan") {
          const spread = Math.min(Math.PI * 0.6, 0.12 * count);
          ang = dir - spread / 2 + (count > 1 ? (i / (count - 1)) * spread : 0);
        } else if (pattern === "line") {
          ang = dir + U.rand(-0.04, 0.04);
          speed += i * 18; // staggered
        } else if (pattern === "spiral") {
          ang = dir + i * 0.5;
          speed = CFG.fireSpeed * (0.7 + (i % 3) * 0.15);
        }
        const dmgBase = a.damage * (a.charged ? CFG.chargedMul : 1) * (1 + p.combo * 0.06);
        const pr = this.projPool.get();
        pr.reset(p.id, p.x + Math.cos(ang) * (p.r + 6), p.y + Math.sin(ang) * (p.r + 6),
          Math.cos(ang) * speed, Math.sin(ang) * speed, a.layer, a.element, dmgBase, a.charged);
        this._spark(pr.x, pr.y, ELEMENTS[a.element]?.color || p.color, 3);
      }
      // recoil
      p.vx -= Math.cos(dir) * 40 * Math.min(4, count);
      p.vy -= Math.sin(dir) * 40 * Math.min(4, count);
    }

    _burst(p, dir) {
      if (p.orbit.length === 0) return;
      const a = p.orbit.shift();
      Sfx.burst();
      const dmg = a.damage * (a.charged ? CFG.chargedMul : 1);
      const pr = this.projPool.get();
      pr.reset(p.id, p.x + Math.cos(dir) * (p.r + 6), p.y + Math.sin(dir) * (p.r + 6),
        Math.cos(dir) * CFG.burstSpeed, Math.sin(dir) * CFG.burstSpeed, a.layer, a.element, dmg, a.charged);
    }

    _blackout(p) {
      p.gravity = 0;
      p.blackoutActive = 1.2;
      Sfx.blackout();
      this.bo = { t: 0.9, x: p.x, y: p.y, owner: p.id };
      this.shake.add(20);
      // pull everything to player then launch a huge projectile toward foe
      const foe = this.players[p.id === 0 ? 1 : 0];
      // vacuum field + enemy projectiles into ammo
      let collected = 0;
      for (const o of this.field) { p.orbit.push(makeAmmo(o.kind === "core" ? "core" : "debris", o.element, o.weight, o.kind === "core" ? CFG.coreDmg : CFG.debrisDmg)); collected++; }
      this.field = [];
      for (const pr of this.projPool.active) { if (!pr._dead && pr.owner !== p.id) { pr._dead = true; collected++; } }
      // launch mega projectile after short delay
      const dir = foe ? U.angle(p.x, p.y, foe.x, foe.y) : p.aim;
      setTimeout(() => {
        if (!this.running) return;
        Sfx.blackoutBoom();
        this.shake.add(28);
        const mega = this.projPool.get();
        const dmg = 34 + collected * 1.6;
        mega.reset(p.id, p.x + Math.cos(dir) * (p.r + 10), p.y + Math.sin(dir) * (p.r + 10),
          Math.cos(dir) * 480, Math.sin(dir) * 480, "core", "fire", dmg, true);
        mega.isBlackout = true;
        mega.r = 40; mega.maxBounces = 0; mega.life = 2.5; mega.scale = 2.4;
        p.orbit = [];
        this._explosion(p.x, p.y, "#f0b15a", 40);
      }, 650);
    }

    _updateField(dt) {
      for (let i = this.field.length - 1; i >= 0; i--) {
        const o = this.field[i];
        if (o.spawnT > 0) { o.spawnT -= dt; }
        o.vx *= 0.92; o.vy *= 0.92;
        o.x += o.vx * dt; o.y += o.vy * dt;
        o.rot += o.rotSpd * dt;
        const m = o.r;
        if (o.x < m) { o.x = m; o.vx *= -0.6; }
        if (o.x > this.W - m) { o.x = this.W - m; o.vx *= -0.6; }
        if (o.y < m) { o.y = m; o.vy *= -0.6; }
        if (o.y > this.H - m) { o.y = this.H - m; o.vy *= -0.6; }
      }
    }

    _updateProjectiles(dt) {
      const arr = this.projPool.active;
      for (const pr of arr) {
        if (pr._dead) continue;
        pr.life -= dt;
        if (pr.life <= 0) { pr._dead = true; continue; }
        // trail
        pr.trail.push(pr.x, pr.y);
        if (pr.trail.length > 10) pr.trail.splice(0, 2);
        pr.x += pr.vx * dt; pr.y += pr.vy * dt;

        // bounce off walls -> becomes suckable (rebound combo)
        const m = pr.r;
        let bounced = false;
        if (pr.x < m) { pr.x = m; pr.vx = Math.abs(pr.vx); bounced = true; }
        if (pr.x > this.W - m) { pr.x = this.W - m; pr.vx = -Math.abs(pr.vx); bounced = true; }
        if (pr.y < m) { pr.y = m; pr.vy = Math.abs(pr.vy); bounced = true; }
        if (pr.y > this.H - m) { pr.y = this.H - m; pr.vy = -Math.abs(pr.vy); bounced = true; }
        if (bounced) {
          pr.bounces++;
          pr.suckable = true; // can now be re-sucked into a charged shot
          Sfx.bounce();
          this._spark(pr.x, pr.y, "#e8c170", 3);
          if (pr.bounces > pr.maxBounces && !pr.isBlackout) { pr._dead = true; }
        }

        // hit players
        for (const p of this.players) {
          if (!p.alive) continue;
          if (pr.owner === p.id && pr.bounces === 0 && !pr.isBlackout) continue; // can't hit self before bounce
          // shield check: orbiting mass blocks
          const dToP = U.dist(pr.x, pr.y, p.x, p.y);
          if (dToP < p.r + pr.r) {
            // shield absorbs if has orbit and hit from sucking side
            if (p.orbit.length > 0 && !pr.isBlackout && Math.random() < Math.min(0.7, p.orbit.length * 0.09)) {
              // shield blocks: consume one orbit, reflect
              p.orbit.pop();
              pr.vx *= -0.7; pr.vy *= -0.7; pr.suckable = true; pr.owner = -1;
              this._spark(pr.x, pr.y, p.color, 6);
              Sfx.bounce();
            } else {
              const did = p.damage(pr.damage);
              if (did) {
                this._applyElement(p, pr.element, pr.damage);
                this._explosion(pr.x, pr.y, ELEMENTS[pr.element]?.color || pr.owner === 0 ? this.players[0].color : "#fff", pr.isBlackout ? 36 : 8);
                this.shake.add(pr.isBlackout ? 22 : Math.min(10, pr.damage * 0.4));
                Sfx.hit();
                // attacker combo
                if (pr.owner === 0 || pr.owner === 1) {
                  const att = this.players[pr.owner];
                  if (att) { att.combo++; att.comboTimer = CFG.comboWindow; att.score += pr.damage; }
                }
              }
              if (!pr.isBlackout) pr._dead = true;
              else pr.damage *= 0.6; // blackout pierces but weakens
            }
            break;
          }
        }
      }
      this.projPool.reclaim();
    }

    _applyElement(p, el, dmg) {
      if (el === "fire") {
        // mini DoT via repeated small damage
        let ticks = 3;
        const iv = setInterval(() => {
          if (!this.running || !p.alive || ticks <= 0) { clearInterval(iv); return; }
          p.hp = Math.max(0, p.hp - 2);
          if (p.hp <= 0) p.alive = false;
          ticks--;
        }, 350);
      } else if (el === "ice") {
        p.stunned = Math.max(p.stunned, 0.7);
      } else if (el === "bolt") {
        // chain: small splash to nearby field as particles (visual chain)
        this._spark(p.x, p.y, "#e8c170", 12);
      }
    }

    // ---------- particles ----------
    _spark(x, y, color, n) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * U.TAU, s = U.rand(40, 200);
        this.particles.get().reset(x, y, Math.cos(a) * s, Math.sin(a) * s, color, U.rand(0.3, 0.7), U.rand(2, 5));
      }
    }
    _explosion(x, y, color, n) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * U.TAU, s = U.rand(60, 360);
        const pt = this.particles.get().reset(x, y, Math.cos(a) * s, Math.sin(a) * s, color, U.rand(0.4, 1.0), U.rand(3, 8));
        pt.grav = 60;
      }
    }
    _updateParticles(dt) {
      for (const pt of this.particles.active) {
        if (pt._dead) continue;
        pt.life -= dt;
        if (pt.life <= 0) { pt._dead = true; continue; }
        pt.vx *= 0.92; pt.vy *= 0.92; pt.vy += pt.grav * dt;
        pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      }
      this.particles.reclaim();
    }

    // ---------- Network ----------
    _netSyncSend() {
      // host is authoritative; sends full state. guest sends only its input (handled in main).
      if (!this.net) return;
      if (this.net.isHost) {
        const snap = {
          t: "state",
          players: this.players.map((p) => ({
            x: p.x, y: p.y, vx: p.vx, vy: p.vy, hp: p.hp, gravity: p.gravity,
            aim: p.aim, angle: p.angle, sucking: p.sucking, suckAngle: p.suckAngle,
            orbit: p.orbit.length, alive: p.alive, combo: p.combo,
          })),
          proj: this.projPool.active.filter((p) => !p._dead).slice(0, 60).map((pr) => ({
            x: pr.x, y: pr.y, r: pr.r, el: pr.element, layer: pr.layer, bo: pr.isBlackout, o: pr.owner,
          })),
          field: this.field.map((o) => ({ x: o.x, y: o.y, r: o.r, k: o.kind, el: o.element })),
          round: this.round, wins: this.wins, state: this.state,
        };
        this.net.send(snap);
      }
    }
    // guest applies snapshot
    applyNetState(snap) {
      if (!snap || snap.t !== "state") return;
      for (let i = 0; i < 2; i++) {
        const sp = snap.players[i]; const p = this.players[i];
        if (!sp || !p) continue;
        p.x = U.lerp(p.x, sp.x, 0.5); p.y = U.lerp(p.y, sp.y, 0.5);
        p.hp = sp.hp; p.gravity = sp.gravity; p.aim = sp.aim; p.angle = sp.angle;
        p.sucking = sp.sucking; p.suckAngle = sp.suckAngle; p.alive = sp.alive; p.combo = sp.combo;
        p._netOrbit = sp.orbit;
      }
      // rebuild projectiles & field visually (guest is non-authoritative)
      this.projPool.clear();
      for (const pj of snap.proj) {
        const pr = this.projPool.get();
        pr.reset(pj.o, pj.x, pj.y, 0, 0, pj.layer, pj.el, 0, false);
        pr.isBlackout = pj.bo; pr.r = pj.r; pr.life = 1;
      }
      this.field = snap.field.map((o) => {
        const f = new FieldObject(o.x, o.y, o.k); f.element = o.el; f.r = o.r; f.spawnT = 0; return f;
      });
      this.round = snap.round; this.wins = snap.wins;
      if (snap.state !== this.state) this.state = snap.state;
      if (this.onHud) this.onHud(this.players, this.round, this.wins);
    }

    stop() { this.running = false; }
    pause(v) { this.paused = v; }

    // ---------- Render ----------
    _render() {
      const ctx = this.ctx, W = this.W, H = this.H;
      ctx.save();
      const sx = this.shake.x, sy = this.shake.y;
      ctx.translate(sx, sy);

      // background — warm gradient (sunset/ceramic, no neon)
      this._drawBackground(ctx, W, H);

      // blackout vignette
      if (this.bo) {
        const a = U.clamp(this.bo.t, 0, 0.9);
        const g = ctx.createRadialGradient(this.bo.x, this.bo.y, 20, this.bo.x, this.bo.y, Math.max(W, H));
        g.addColorStop(0, `rgba(26,18,30,0)`);
        g.addColorStop(1, `rgba(26,18,30,${a * 0.75})`);
        ctx.fillStyle = g; ctx.fillRect(-50, -50, W + 100, H + 100);
      }

      // field objects
      for (const o of this.field) this._drawField(ctx, o);
      // particles
      for (const pt of this.particles.active) {
        if (pt._dead) continue;
        const a = pt.life / pt.maxLife;
        ctx.globalAlpha = a;
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * a, 0, U.TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // projectiles
      for (const pr of this.projPool.active) { if (!pr._dead) this._drawProj(ctx, pr); }
      // players
      for (const p of this.players) this._drawPlayer(ctx, p);

      ctx.restore();
    }

    _drawBackground(ctx, W, H) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#3a2d40");
      g.addColorStop(0.5, "#2c2333");
      g.addColorStop(1, "#241d2b");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // soft warm glow top
      const r = ctx.createRadialGradient(W * 0.5, -H * 0.2, 50, W * 0.5, -H * 0.2, H * 1.1);
      r.addColorStop(0, "rgba(232,133,91,0.18)");
      r.addColorStop(1, "rgba(232,133,91,0)");
      ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
      // subtle dot grid (paper texture feel)
      ctx.fillStyle = "rgba(244,236,224,0.035)";
      const step = 46;
      const off = (this.bgPhase * 10) % step;
      for (let y = -step + off; y < H; y += step) {
        for (let x = -step + off; x < W; x += step) {
          ctx.beginPath(); ctx.arc(x, y, 1.6, 0, U.TAU); ctx.fill();
        }
      }
      // arena border
      ctx.strokeStyle = "rgba(244,236,224,0.12)";
      ctx.lineWidth = 3;
      ctx.strokeRect(6, 6, W - 12, H - 12);
    }

    _drawField(ctx, o) {
      const pop = o.spawnT > 0 ? U.clamp(1 - o.spawnT / 0.6, 0, 1) : 1;
      ctx.save();
      ctx.translate(o.x, o.y); ctx.rotate(o.rot); ctx.scale(pop, pop);
      if (o.kind === "core") {
        const col = ELEMENTS[o.element].color;
        ctx.shadowColor = col; ctx.shadowBlur = 16;
        ctx.fillStyle = col;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * U.TAU;
          const rr = i % 2 === 0 ? o.r : o.r * 0.55;
          ctx[i === 0 ? "moveTo" : "lineTo"](Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath(); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255,255,255,0.5)";
        ctx.beginPath(); ctx.arc(-o.r * 0.2, -o.r * 0.2, o.r * 0.25, 0, U.TAU); ctx.fill();
      } else {
        // debris: warm stone polygon
        ctx.fillStyle = "#a08a72";
        ctx.strokeStyle = "#6f5c4a"; ctx.lineWidth = 2;
        ctx.beginPath();
        const sides = 5 + o.shape;
        for (let i = 0; i < sides; i++) {
          const a = (i / sides) * U.TAU;
          const rr = o.r * (0.8 + ((i * 7) % 3) * 0.1);
          ctx[i === 0 ? "moveTo" : "lineTo"](Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }

    _drawProj(ctx, pr) {
      const col = pr.isBlackout ? "#f0b15a" : (ELEMENTS[pr.element]?.color || "#cdbfb0");
      // trail
      ctx.strokeStyle = U.hexToRgba(col, 0.35);
      ctx.lineWidth = pr.r * 1.2;
      ctx.lineCap = "round";
      if (pr.trail.length >= 4) {
        ctx.beginPath();
        ctx.moveTo(pr.trail[0], pr.trail[1]);
        for (let i = 2; i < pr.trail.length; i += 2) ctx.lineTo(pr.trail[i], pr.trail[i + 1]);
        ctx.stroke();
      }
      ctx.shadowColor = col; ctx.shadowBlur = pr.isBlackout ? 30 : 10;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r, 0, U.TAU); ctx.fill();
      if (pr.charged) {
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r + 3, 0, U.TAU); ctx.stroke();
      }
      ctx.shadowBlur = 0;
    }

    _drawPlayer(ctx, p) {
      if (!p.alive) return;
      ctx.save();
      // suck cone visual
      if (p.sucking) {
        const a = p.suckAngle;
        const g = ctx.createRadialGradient(p.x, p.y, p.r, p.x, p.y, CFG.suckRange);
        g.addColorStop(0, U.hexToRgba(p.color, 0.25));
        g.addColorStop(1, U.hexToRgba(p.color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.arc(p.x, p.y, CFG.suckRange, a - CFG.suckCone / 2, a + CFG.suckCone / 2);
        ctx.closePath(); ctx.fill();
      }
      // orbit shield
      const orbR = CFG.orbitBaseR + p.orbit.length * 1.4;
      for (const o of p.orbit) {
        const ox = p.x + Math.cos(o.orbitAngle) * o.orbitDist;
        const oy = p.y + Math.sin(o.orbitAngle) * o.orbitDist;
        const col = o.layer === "enemy" ? "#c9586e" : (ELEMENTS[o.element]?.color || "#cdbfb0");
        ctx.fillStyle = col;
        if (o.charged) { ctx.shadowColor = "#e8c170"; ctx.shadowBlur = 10; }
        ctx.beginPath(); ctx.arc(ox, oy, o.size * 0.55, 0, U.TAU); ctx.fill();
        ctx.shadowBlur = 0;
      }
      // body
      const flash = p.flash > 0 ? "#ffffff" : p.color;
      ctx.translate(p.x, p.y); ctx.rotate(p.angle);
      // invuln blink
      if (p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0) ctx.globalAlpha = 0.5;
      // shadow
      ctx.shadowColor = p.color; ctx.shadowBlur = 14;
      ctx.fillStyle = flash;
      // ship: rounded triangle (vacuum reaper craft)
      ctx.beginPath();
      ctx.moveTo(p.r * 1.2, 0);
      ctx.lineTo(-p.r * 0.7, -p.r * 0.85);
      ctx.quadraticCurveTo(-p.r * 0.3, 0, -p.r * 0.7, p.r * 0.85);
      ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      // cockpit
      ctx.fillStyle = "rgba(244,236,224,0.85)";
      ctx.beginPath(); ctx.arc(p.r * 0.2, 0, p.r * 0.32, 0, U.TAU); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();

      // aim indicator (subtle)
      ctx.strokeStyle = U.hexToRgba(p.color, 0.5);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(p.aim) * (p.r + 6), p.y + Math.sin(p.aim) * (p.r + 6));
      ctx.lineTo(p.x + Math.cos(p.aim) * (p.r + 24), p.y + Math.sin(p.aim) * (p.r + 24));
      ctx.stroke();
    }
  }

  function getCss(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  global.Game = Game;
  global.GAME_CFG = CFG;
})(window);
