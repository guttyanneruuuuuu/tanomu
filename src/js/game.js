/* ===== BRAIN JUICE SURGE — game.js ===== */
(function (global) {
  "use strict";

  const P1_COLOR = { core: "#bfe8ff", glow: "#2b8fd6", r: 90, g: 209, b: 255 };
  const P2_COLOR = { core: "#ffc4cc", glow: "#e0455c", r: 255, g: 122, b: 138 };

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.resize();
      global.addEventListener("resize", () => this.resize());

      this.state = "idle";
      this.mode = null;
      this.difficulty = null;
      this.players = [];
      this.orbs = [];
      this.bullets = [];
      this.fx = new Effects();
      this.ai = null;
      this.net = null;
      this.netRole = null;        // "host" | "guest"
      this.remoteInput = { mx: 0, my: 0, suck: false, fire: null, od: false };
      this.localInput = { mx: 0, my: 0, suck: false, fire: null, od: false, aim: 0 };

      this.time = 0;
      this.maxTime = 120;          // seconds
      this.last = 0;
      this.acc = 0;
      this.stepMs = 1000 / 60;
      this.running = false;

      this.stars = [];
      this.initStars();

      this.onEnd = null;           // callback(winnerIdx)
      this.onHud = null;           // callback(state)
    }

    resize() {
      this.w = global.innerWidth;
      this.h = global.innerHeight;
      this.canvas.width = this.w * this.dpr;
      this.canvas.height = this.h * this.dpr;
      this.canvas.style.width = this.w + "px";
      this.canvas.style.height = this.h + "px";
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    initStars() {
      this.stars = [];
      for (let i = 0; i < 90; i++) {
        this.stars.push({
          x: Math.random(), y: Math.random(),
          z: Utils.rand(0.2, 1), s: Utils.rand(0.5, 2.2),
          tw: Math.random() * Math.PI * 2,
        });
      }
    }

    start(mode, difficulty, netInfo) {
      this.mode = mode;
      this.difficulty = difficulty;
      this.state = "countdown";
      this.time = 0;
      this.orbs = [];
      this.bullets = [];
      this.fx.clear();

      const y = this.h / 2;
      const p1 = new Player(this.w * 0.25, y, 0, P1_COLOR);
      const p2 = new Player(this.w * 0.75, y, 1, P2_COLOR);
      this.players = mode === "solo" ? [p1] : [p1, p2];

      if (mode === "ai") this.ai = new AI(difficulty);
      else this.ai = null;

      if (netInfo) { this.net = netInfo.net; this.netRole = netInfo.role; }
      else { this.net = null; this.netRole = null; }

      this.spawnOrbs(30);

      // network wiring
      if (this.net) {
        if (this.netRole === "host") {
          this.net.onInput = (i) => { this.remoteInput = i; };
        } else {
          this.net.onState = (s) => { this.applyState(s); };
        }
      }
    }

    beginPlay() {
      this.state = "playing";
      this.running = true;
      this.last = Utils.now();
      this.acc = 0;
      requestAnimationFrame((t) => this.loop(t));
    }

    spawnOrbs(n) {
      for (let i = 0; i < n; i++) {
        const type = Math.random() < 0.7 ? "white" : (Math.random() < 0.5 ? "fire" : "ice");
        this.orbs.push(new Orb(Utils.rand(40, this.w - 40), Utils.rand(40, this.h - 40), type));
      }
    }

    setLocalInput(inp) { Object.assign(this.localInput, inp); }

    // ===== Loop =====
    loop(t) {
      if (!this.running) return;
      let dt = t - this.last;
      this.last = t;
      if (dt > 100) dt = 100;

      // host-or-local: simulate with fixed timestep
      if (!(this.net && this.netRole === "guest")) {
        // hitstop freeze
        if (this.fx.hitstop > 0) {
          this.fx.update();
        } else {
          const speed = this.fx.slowmo > 0 ? 0.4 : 1;
          this.acc += dt * speed;
          let steps = 0;
          while (this.acc >= this.stepMs && steps < 5) {
            this.step();
            this.acc -= this.stepMs;
            steps++;
          }
        }
      } else {
        // guest: just interpolate effects locally
        this.fx.update();
      }

      this.render();

      // host broadcasts state
      if (this.net && this.netRole === "host" && this.state === "playing") {
        this._netTick = (this._netTick || 0) + 1;
        if (this._netTick % 2 === 0) this.net.sendState(this.serialize());
      }
      // guest sends input
      if (this.net && this.netRole === "guest" && this.state === "playing") {
        this.net.sendInput(this.localInput);
      }

      requestAnimationFrame((tt) => this.loop(tt));
    }

    step() {
      if (this.state !== "playing") { this.fx.update(); return; }
      this.time += this.stepMs / 1000;

      // inputs per player
      const inputs = [];
      // P1 = local (host or solo or local-p1)
      inputs[0] = this.localInput;
      // P2
      if (this.players[1]) {
        if (this.mode === "ai" && this.ai) {
          inputs[1] = this.ai.think(this.players[1], this.players[0], this.orbs, this.bullets, this.w, this.h);
        } else if (this.mode === "online") {
          inputs[1] = this.remoteInput;
        } else if (this.mode === "local") {
          inputs[1] = this.localInput2 || { mx: 0, my: 0, suck: false, fire: null, od: false };
        } else {
          inputs[1] = { mx: 0, my: 0, suck: false, fire: null, od: false };
        }
      }

      // update players + handle actions
      for (let i = 0; i < this.players.length; i++) {
        const p = this.players[i];
        const inp = inputs[i] || {};
        if (inp.aim != null && Math.abs(inp.mx) + Math.abs(inp.my) < 0.05) p.facing = inp.aim;

        // suck
        if (inp.suck && !p.dead) {
          this.doSuck(p);
        }
        // fire (release)
        if (inp.fire && !p.dead) {
          this.doFire(p, inp.fire);
          inp.fire = null;
        }
        // overdrive
        if (inp.od && p.odReady() && !p.dead) {
          this.doOverdrive(p);
        }
        p.update(inp, this.w, this.h);
      }

      // bullets
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        const alive = b.update(this.w, this.h);
        if (!alive) { this.bullets.splice(i, 1); continue; }
        // hit players
        for (const p of this.players) {
          if (b.owner === p || p.dead) continue;
          if (Utils.dist(b.x, b.y, p.x, p.y) < b.radius + p.radius) {
            this.hitPlayer(p, b);
            this.bullets.splice(i, 1);
            break;
          }
        }
      }

      // orbs gentle drift
      for (const o of this.orbs) o.update(this.w, this.h);
      // replenish
      if (this.orbs.length < 24 && this.time % 1 < 0.02) this.spawnOrbs(4);

      this.fx.update();

      // win check
      if (this.players[1]) {
        if (this.players[0].dead) return this.finish(1);
        if (this.players[1].dead) return this.finish(0);
        if (this.time >= this.maxTime) {
          return this.finish(this.players[0].hp >= this.players[1].hp ? 0 : 1);
        }
      } else {
        if (this.time >= this.maxTime) return this.finish(0);
      }

      // HUD
      if (this.onHud) this.onHud(this.hudData());
    }

    doSuck(p) {
      let sucked = 0;
      // orbs
      for (let i = this.orbs.length - 1; i >= 0; i--) {
        const o = this.orbs[i];
        const d = Utils.dist(o.x, o.y, p.x, p.y);
        if (d < p.suckRadius) {
          // pull
          const a = Utils.angle(o.x, o.y, p.x, p.y);
          const force = (1 - d / p.suckRadius) * 1.6;
          o.x += Math.cos(a) * force * 3;
          o.y += Math.sin(a) * force * 3;
          this.fx.suckStream(p.x, p.y, o.x, o.y, o.pal);
          if (d < p.radius + 14) {
            if (p.addCharge(o.pal === Utils.PALETTE.fire ? Utils.PALETTE.fire :
                            o.pal === Utils.PALETTE.ice ? Utils.PALETTE.ice : Utils.PALETTE.white)) {
              o._type = o.type;
              p.charge[p.charge.length - 1].type = o.type;
              this.orbs.splice(i, 1);
              sucked++;
              if (Sfx) Sfx.charge(p.charge.length);
            }
          }
        }
      }
      // own bounced bullets can be re-sucked -> enhanced combo
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        if (b.owner !== p || !b.canSuck) continue;
        const d = Utils.dist(b.x, b.y, p.x, p.y);
        if (d < p.suckRadius) {
          const a = Utils.angle(b.x, b.y, p.x, p.y);
          const force = (1 - d / p.suckRadius) * 2;
          b.vx += Math.cos(a) * force; b.vy += Math.sin(a) * force;
          if (d < p.radius + 14) {
            const c = p.charge[p.charge.length] || {};
            if (p.addCharge(b.pal)) {
              p.charge[p.charge.length - 1].enhanced = true;
              p.charge[p.charge.length - 1].type = b.type;
              this.bullets.splice(i, 1);
              p.addCombo();
              this.fx.text(p.x, p.y - 30, "COMBO x" + p.combo, "#ffcf6b", 24 + Math.min(p.combo, 10) * 2);
              if (Sfx) Sfx.combo(p.combo);
            }
          }
        }
      }
      if (sucked && Math.random() < 0.3 && Sfx) Sfx.suckTick();
    }

    doFire(p, fire) {
      const n = p.charge.length;
      if (n === 0) return;
      const dir = fire.dir != null ? fire.dir : p.facing;
      const pattern = fire.pattern || "spread";
      const baseSpeed = 13;
      const spreadAng = pattern === "fan" ? 1.0 : pattern === "spread" ? 0.55 : 0.18;

      for (let i = 0; i < n; i++) {
        const ch = p.charge[i];
        const tt = n > 1 ? (i / (n - 1) - 0.5) : 0;
        const a = dir + tt * spreadAng + Utils.rand(-0.05, 0.05);
        const sp = baseSpeed + Utils.rand(-1.5, 2.5) + (ch.enhanced ? 4 : 0);
        const pal = ch.type === "fire" ? Utils.PALETTE.fire : ch.type === "ice" ? Utils.PALETTE.ice : Utils.PALETTE.white;
        let dmg = ch.enhanced ? 9 : 5;
        const b = new Bullet(
          p.x + Math.cos(a) * (p.radius + 6),
          p.y + Math.sin(a) * (p.radius + 6),
          Math.cos(a) * sp, Math.sin(a) * sp,
          p, pal, dmg, ch.type
        );
        b.enhanced = ch.enhanced;
        this.bullets.push(b);
      }
      this.fx.directional(p.x, p.y, dir, Math.min(n * 2, 30), Utils.PALETTE.fire, spreadAng);
      this.fx.ring(p.x, p.y, p.color, 60);
      // recoil
      p.vx -= Math.cos(dir) * Math.min(n, 14) * 0.35;
      p.vy -= Math.sin(dir) * Math.min(n, 14) * 0.35;
      p.charge = [];
      if (Sfx) Sfx.fire(n);
    }

    doOverdrive(p) {
      p.od = 0;
      p.odCooldown = 240;
      // pull everything toward p, then explode mega bullets
      for (const o of this.orbs) {
        const a = Utils.angle(o.x, o.y, p.x, p.y);
        o.vx += Math.cos(a) * 6; o.vy += Math.sin(a) * 6;
      }
      const foe = this.players.find((q) => q !== p);
      const dir = foe ? Utils.angle(p.x, p.y, foe.x, foe.y) : p.facing;
      const count = 18;
      for (let i = 0; i < count; i++) {
        const a = dir + (i / (count - 1) - 0.5) * 1.4;
        const sp = 11 + Utils.rand(0, 4);
        const b = new Bullet(p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp, p, Utils.PALETTE.fire, 11, "fire");
        b.radius = 12; b.enhanced = true; b.maxBounces = 3;
        this.bullets.push(b);
      }
      // one mega orb
      const mega = new Bullet(p.x, p.y, Math.cos(dir) * 8, Math.sin(dir) * 8, p, p.color, 28, "white");
      mega.radius = 30; mega.maxBounces = 4; mega.life = 360; mega.enhanced = true;
      this.bullets.push(mega);
      this.fx.overdrive(p.x, p.y, Utils.PALETTE.fire);
      this.fx.text(p.x, p.y - 50, "OVERDRIVE!", "#ffcf6b", 40);
      if (Sfx) Sfx.overdrive();
    }

    hitPlayer(p, b) {
      let dmg = b.dmg;
      p.takeDamage(dmg);
      // attribute effects
      if (b.type === "ice") p.slow = 70;
      if (b.type === "fire") {
        // small splash
        this.fx.burst(p.x, p.y, 10, Utils.PALETTE.fire, 6);
      }
      const big = dmg >= 11 || b.radius > 20;
      this.fx.hit(b.x, b.y, b.pal, big);
      this.fx.text(b.x, b.y - 16, "-" + dmg, big ? "#ff7a8a" : "#ffffff", big ? 30 : 20);
      if (Sfx) Sfx.hit();
    }

    finish(winner) {
      if (this.state === "finished") return;
      this.state = "finished";
      this.running = false;
      if (this.onEnd) this.onEnd(winner);
    }

    pause() { if (this.state === "playing") { this.state = "paused"; this.running = false; } }
    resume() { if (this.state === "paused") { this.state = "playing"; this.running = true; this.last = Utils.now(); this.acc = 0; requestAnimationFrame((t) => this.loop(t)); } }
    stop() { this.running = false; this.state = "idle"; if (this.net) this.net.close(); }

    hudData() {
      const p1 = this.players[0], p2 = this.players[1];
      return {
        p1hp: p1 ? p1.hp / p1.maxHp : 0,
        p2hp: p2 ? p2.hp / p2.maxHp : 1,
        p1od: p1 ? p1.od / p1.maxOd : 0,
        p2od: p2 ? p2.od / p2.maxOd : 0,
        combo: p1 ? p1.combo : 0,
        time: Math.max(0, this.maxTime - this.time),
        charge: p1 ? p1.charge.length : 0,
        odReady: p1 ? p1.odReady() : false,
      };
    }

    // ===== Networking serialize =====
    serialize() {
      return {
        t: this.time,
        st: this.state,
        pl: this.players.map((p) => ({
          x: p.x, y: p.y, hp: p.hp, od: p.od, f: p.facing,
          ch: p.charge.length, sp: p.spin, su: p.sucking, sl: p.slow,
        })),
        bu: this.bullets.map((b) => ({ x: b.x, y: b.y, r: b.radius, ty: b.type, e: b.enhanced })),
        or: this.orbs.map((o) => ({ x: o.x, y: o.y, ty: o.type })),
      };
    }

    applyState(s) {
      // guest reconstructs view from host
      this.time = s.t;
      if (s.st === "finished" && this.state !== "finished") {
        // determine winner from hp
      }
      if (!this._gPlayers || this._gPlayers.length !== s.pl.length) {
        this._gPlayers = s.pl.map((d, i) => new Player(d.x, d.y, i, i === 0 ? P1_COLOR : P2_COLOR));
      }
      s.pl.forEach((d, i) => {
        const p = this._gPlayers[i];
        p.x = Utils.lerp(p.x, d.x, 0.5); p.y = Utils.lerp(p.y, d.y, 0.5);
        p.hp = d.hp; p.od = d.od; p.facing = d.f; p.sucking = d.su; p.slow = d.sl;
        p.charge = new Array(d.ch).fill(0).map(() => ({ pal: Utils.PALETTE.white, a: Math.random() * 6 }));
        p.spin = d.sp;
      });
      this.players = this._gPlayers;
      this.bullets = s.bu.map((d) => {
        const b = new Bullet(d.x, d.y, 0, 0, null,
          d.ty === "fire" ? Utils.PALETTE.fire : d.ty === "ice" ? Utils.PALETTE.ice : Utils.PALETTE.white, 0, d.ty);
        b.radius = d.r; b.enhanced = d.e; return b;
      });
      this.orbs = s.or.map((d) => new Orb(d.x, d.y, d.ty));
      if (this.onHud) this.onHud(this.hudData());
    }

    // ===== Render =====
    render() {
      const ctx = this.ctx, w = this.w, h = this.h;
      // background gradient (deep space, non-neon)
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#070a1f");
      bg.addColorStop(0.5, "#0d1233");
      bg.addColorStop(1, "#161c45");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // parallax nebula glows
      const t = this.time;
      const ng1 = ctx.createRadialGradient(w * 0.3, h * 0.25, 0, w * 0.3, h * 0.25, w * 0.5);
      ng1.addColorStop(0, "rgba(90,140,255,0.10)");
      ng1.addColorStop(1, "rgba(90,140,255,0)");
      ctx.fillStyle = ng1; ctx.fillRect(0, 0, w, h);
      const ng2 = ctx.createRadialGradient(w * 0.75, h * 0.8, 0, w * 0.75, h * 0.8, w * 0.5);
      ng2.addColorStop(0, "rgba(255,159,67,0.08)");
      ng2.addColorStop(1, "rgba(255,159,67,0)");
      ctx.fillStyle = ng2; ctx.fillRect(0, 0, w, h);

      // stars
      for (const s of this.stars) {
        s.tw += 0.03;
        const a = 0.3 + Math.sin(s.tw) * 0.3;
        ctx.fillStyle = `rgba(255,255,255,${a * s.z})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.s * s.z, 0, Math.PI * 2);
        ctx.fill();
      }

      // floor grid (perspective-ish for 3D feel)
      ctx.strokeStyle = "rgba(120,150,255,0.06)";
      ctx.lineWidth = 1;
      const horizon = h * 0.5;
      for (let i = 1; i <= 14; i++) {
        const yy = horizon + Math.pow(i / 14, 2) * (h - horizon);
        ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(w, yy); ctx.stroke();
      }
      for (let i = -7; i <= 7; i++) {
        ctx.beginPath();
        ctx.moveTo(w / 2 + i * 30, horizon);
        ctx.lineTo(w / 2 + i * 120, h);
        ctx.stroke();
      }

      ctx.save();
      this.fx.preDraw(ctx);

      // orbs
      for (const o of this.orbs) o.draw(ctx);
      // bullets
      for (const b of this.bullets) b.draw(ctx);
      // players
      for (const p of this.players) p.draw(ctx);
      // particles/text/rings
      this.fx.draw(ctx);

      ctx.restore();

      // flash overlay
      this.fx.drawFlash(ctx, w, h);
    }
  }

  global.Game = Game;
})(window);
