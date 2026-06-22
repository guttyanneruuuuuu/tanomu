/* ===== BRAIN JUICE SURGE — input.js (touch + keyboard) ===== */
(function (global) {
  "use strict";

  class Input {
    constructor(game) {
      this.game = game;
      this.stickZone = document.getElementById("stickZone");
      this.stickBase = document.getElementById("stickBase");
      this.stickKnob = document.getElementById("stickKnob");
      this.suckBtn = document.getElementById("suckBtn");
      this.suckCharge = document.getElementById("suckCharge");
      this.odBtn = document.getElementById("odBtn");

      this.stickId = null;
      this.suckId = null;
      this.stickStart = { x: 0, y: 0 };
      this.suckStart = { x: 0, y: 0 };
      this.suckLast = { x: 0, y: 0 };
      this.aim = 0;
      this.charging = false;

      this.state = { mx: 0, my: 0, suck: false, fire: null, od: false, aim: 0 };

      // P2 (local 2-player) uses keyboard or split — for simplicity local uses keyboard W/A/S/D + space, arrows + enter
      this.keys = {};
      this.bindTouch();
      this.bindKeys();
    }

    bindTouch() {
      const sz = this.stickZone;
      sz.addEventListener("touchstart", (e) => this.stickDown(e), { passive: false });
      sz.addEventListener("touchmove", (e) => this.stickMove(e), { passive: false });
      sz.addEventListener("touchend", (e) => this.stickUp(e), { passive: false });
      sz.addEventListener("touchcancel", (e) => this.stickUp(e), { passive: false });

      const sb = this.suckBtn;
      sb.addEventListener("touchstart", (e) => this.suckDown(e), { passive: false });
      sb.addEventListener("touchmove", (e) => this.suckMove(e), { passive: false });
      sb.addEventListener("touchend", (e) => this.suckRelease(e), { passive: false });
      sb.addEventListener("touchcancel", (e) => this.suckRelease(e), { passive: false });

      this.odBtn.addEventListener("touchstart", (e) => { e.preventDefault(); this.state.od = true; }, { passive: false });

      // mouse fallback (desktop test)
      this.bindMouse();
    }

    bindMouse() {
      let mouseStick = false, mouseSuck = false;
      this.stickZone.addEventListener("mousedown", (e) => {
        mouseStick = true; this.stickStart = { x: e.clientX, y: e.clientY };
        this.stickBase.classList.add("active");
        this.stickBase.style.left = e.clientX + "px"; this.stickBase.style.top = e.clientY + "px";
      });
      global.addEventListener("mousemove", (e) => {
        if (mouseStick) this.updateStick(e.clientX, e.clientY);
        if (mouseSuck) { this.suckLast = { x: e.clientX, y: e.clientY }; this.updateAim(); }
      });
      global.addEventListener("mouseup", () => {
        if (mouseStick) { mouseStick = false; this.resetStick(); }
        if (mouseSuck) { mouseSuck = false; this.fireFromAim(); }
      });
      this.suckBtn.addEventListener("mousedown", (e) => {
        e.preventDefault(); mouseSuck = true; this.charging = true; this.state.suck = true;
        this.suckStart = { x: e.clientX, y: e.clientY }; this.suckLast = { ...this.suckStart };
        this.suckBtn.classList.add("active");
      });
    }

    // ===== Stick =====
    stickDown(e) {
      e.preventDefault();
      const t = e.changedTouches[0];
      this.stickId = t.identifier;
      this.stickStart = { x: t.clientX, y: t.clientY };
      this.stickBase.classList.add("active");
      this.stickBase.style.left = t.clientX + "px";
      this.stickBase.style.top = t.clientY + "px";
      this.updateStick(t.clientX, t.clientY);
    }
    stickMove(e) {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === this.stickId) this.updateStick(t.clientX, t.clientY);
      }
    }
    stickUp(e) {
      for (const t of e.changedTouches) {
        if (t.identifier === this.stickId) { this.stickId = null; this.resetStick(); }
      }
    }
    updateStick(x, y) {
      const dx = x - this.stickStart.x, dy = y - this.stickStart.y;
      const max = 55;
      const d = Math.hypot(dx, dy);
      const cl = Math.min(d, max);
      const a = Math.atan2(dy, dx);
      const kx = Math.cos(a) * cl, ky = Math.sin(a) * cl;
      this.stickKnob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
      const power = cl / max;
      this.state.mx = Math.cos(a) * power;
      this.state.my = Math.sin(a) * power;
    }
    resetStick() {
      this.stickBase.classList.remove("active");
      this.stickKnob.style.transform = "translate(-50%,-50%)";
      this.state.mx = 0; this.state.my = 0;
    }

    // ===== Suck / Fire =====
    suckDown(e) {
      e.preventDefault();
      const t = e.changedTouches[0];
      this.suckId = t.identifier;
      this.charging = true;
      this.state.suck = true;
      this.suckStart = { x: t.clientX, y: t.clientY };
      this.suckLast = { ...this.suckStart };
      this.suckBtn.classList.add("active");
    }
    suckMove(e) {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === this.suckId) {
          this.suckLast = { x: t.clientX, y: t.clientY };
          this.updateAim();
        }
      }
    }
    suckRelease(e) {
      for (const t of e.changedTouches) {
        if (t.identifier === this.suckId) {
          this.suckId = null;
          this.fireFromAim();
        }
      }
    }
    updateAim() {
      const dx = this.suckLast.x - this.suckStart.x;
      const dy = this.suckLast.y - this.suckStart.y;
      if (Math.hypot(dx, dy) > 12) {
        // swipe direction = aim (away from start is shooting direction)
        this.aim = Math.atan2(dy, dx);
        this.state.aim = this.aim;
      }
    }
    fireFromAim() {
      this.suckBtn.classList.remove("active");
      this.charging = false;
      this.state.suck = false;
      const charge = this.game.players[0] ? this.game.players[0].charge.length : 0;
      const dx = this.suckLast.x - this.suckStart.x;
      const dy = this.suckLast.y - this.suckStart.y;
      const swipeLen = Math.hypot(dx, dy);
      // aim: swipe direction, else toward opponent, else facing
      let dir;
      if (swipeLen > 12) dir = Math.atan2(dy, dx);
      else if (this.game.players[1]) dir = Utils.angle(this.game.players[0].x, this.game.players[0].y, this.game.players[1].x, this.game.players[1].y);
      else dir = this.game.players[0] ? this.game.players[0].facing : 0;
      const pattern = swipeLen > 120 ? "fan" : swipeLen > 40 ? "spread" : "line";
      this.state.fire = { dir, pattern, count: charge };
    }

    // ===== Keyboard (P1 WASD+J, P2 arrows+L for local) =====
    bindKeys() {
      global.addEventListener("keydown", (e) => {
        this.keys[e.key.toLowerCase()] = true;
        if (e.key === " ") e.preventDefault();
      });
      global.addEventListener("keyup", (e) => { this.keys[e.key.toLowerCase()] = false; });
    }

    pollKeyboard() {
      const k = this.keys;
      // P1
      let mx = 0, my = 0;
      if (k["a"]) mx -= 1; if (k["d"]) mx += 1;
      if (k["w"]) my -= 1; if (k["s"]) my += 1;
      if (mx || my) { const a = Math.atan2(my, mx); this.state.mx = Math.cos(a); this.state.my = Math.sin(a); }
      else if (this.stickId === null && !this._mouseStick) { /* keep touch value */ }
      const suckKey = k["j"] || k["shift"];
      if (suckKey && !this._kbSuck) { this._kbSuck = true; this.state.suck = true; }
      if (!suckKey && this._kbSuck) {
        this._kbSuck = false; this.state.suck = false;
        const p = this.game.players[0];
        let dir = p ? p.facing : 0;
        if (this.game.players[1]) dir = Utils.angle(p.x, p.y, this.game.players[1].x, this.game.players[1].y);
        this.state.fire = { dir, pattern: "spread", count: p ? p.charge.length : 0 };
      }
      if (k["k"]) this.state.od = true;

      // P2 local
      if (this.game.mode === "local") {
        const i2 = this.game.localInput2 || (this.game.localInput2 = { mx: 0, my: 0, suck: false, fire: null, od: false });
        let x2 = 0, y2 = 0;
        if (k["arrowleft"]) x2 -= 1; if (k["arrowright"]) x2 += 1;
        if (k["arrowup"]) y2 -= 1; if (k["arrowdown"]) y2 += 1;
        if (x2 || y2) { const a = Math.atan2(y2, x2); i2.mx = Math.cos(a); i2.my = Math.sin(a); } else { i2.mx = 0; i2.my = 0; }
        const sk2 = k["l"] || k["enter"];
        if (sk2 && !this._kb2) { this._kb2 = true; i2.suck = true; }
        if (!sk2 && this._kb2) {
          this._kb2 = false; i2.suck = false;
          const p2 = this.game.players[1];
          let dir = p2 ? Utils.angle(p2.x, p2.y, this.game.players[0].x, this.game.players[0].y) : Math.PI;
          i2.fire = { dir, pattern: "spread", count: p2 ? p2.charge.length : 0 };
        }
      }
    }

    update() {
      this.pollKeyboard();
      // charge ring feedback
      const p = this.game.players[0];
      if (p && this.charging) {
        const pct = Math.min(p.charge.length / p.maxCharge, 1);
        this.suckCharge.style.opacity = "0.9";
        this.suckCharge.style.transform = `scale(${0.6 + pct * 0.5})`;
      } else {
        this.suckCharge.style.opacity = "0";
        this.suckCharge.style.transform = "scale(0.6)";
      }
      // push to game
      this.game.setLocalInput({
        mx: this.state.mx, my: this.state.my,
        suck: this.state.suck,
        fire: this.state.fire,
        od: this.state.od,
        aim: this.state.aim,
      });
      this.state.fire = null;
      this.state.od = false;
    }

    startLoop() {
      this._raf = () => { this.update(); requestAnimationFrame(this._raf); };
      requestAnimationFrame(this._raf);
    }

    setOdReady(ready) {
      this.odBtn.classList.toggle("ready", ready);
    }
  }

  global.Input = Input;
})(window);
