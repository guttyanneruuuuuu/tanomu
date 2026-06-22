/* ===== BRAIN JUICE SURGE — ui.js ===== */
(function (global) {
  "use strict";

  class UI {
    constructor() {
      this.screens = {
        title: document.getElementById("screenTitle"),
        modes: document.getElementById("screenModes"),
        diff: document.getElementById("screenDiff"),
        online: document.getElementById("screenOnline"),
        how: document.getElementById("screenHow"),
        result: document.getElementById("screenResult"),
        pause: document.getElementById("screenPause"),
      };
      this.hud = document.getElementById("hud");
      this.touch = document.getElementById("touchControls");
      this.pauseBtn = document.getElementById("pauseBtn");
      this.countdown = document.getElementById("countdown");

      this.el = {
        p1hp: document.getElementById("p1hp"),
        p2hp: document.getElementById("p2hp"),
        p1od: document.getElementById("p1od"),
        p2od: document.getElementById("p2od"),
        p1name: document.getElementById("p1name"),
        p2name: document.getElementById("p2name"),
        combo: document.getElementById("comboDisp"),
        timer: document.getElementById("gameTimer"),
      };
    }

    show(name) {
      for (const k in this.screens) this.screens[k].classList.add("hidden");
      if (this.screens[name]) this.screens[name].classList.remove("hidden");
    }

    hideAll() { for (const k in this.screens) this.screens[k].classList.add("hidden"); }

    showGameUI(on) {
      this.hud.classList.toggle("hidden", !on);
      this.touch.classList.toggle("hidden", !on);
      this.pauseBtn.classList.toggle("hidden", !on);
    }

    setNames(p1, p2) {
      this.el.p1name.textContent = p1;
      this.el.p2name.textContent = p2;
    }

    updateHud(d) {
      this.el.p1hp.style.width = (d.p1hp * 100) + "%";
      this.el.p2hp.style.width = (d.p2hp * 100) + "%";
      this.el.p1od.style.width = (d.p1od * 100) + "%";
      this.el.p2od.style.width = (d.p2od * 100) + "%";
      const m = Math.floor(d.time / 60), s = Math.floor(d.time % 60);
      this.el.timer.textContent = `${m}:${s.toString().padStart(2, "0")}`;
      if (d.combo > 1) {
        this.el.combo.textContent = "x" + d.combo;
        this.el.combo.style.transform = "scale(" + (1 + Math.min(d.combo, 12) * 0.04) + ")";
      } else {
        this.el.combo.textContent = "";
      }
    }

    async runCountdown() {
      this.countdown.classList.remove("hidden");
      const seq = ["3", "2", "1", "GO!"];
      for (const s of seq) {
        this.countdown.innerHTML = `<span>${s}</span>`;
        if (s === "GO!") { if (global.Sfx) Sfx.go(); } else { if (global.Sfx) Sfx.countdown(); }
        await new Promise((r) => setTimeout(r, 700));
      }
      this.countdown.classList.add("hidden");
    }

    showResult(win, stats) {
      const t = document.getElementById("resultTitle");
      t.textContent = win ? "WIN!" : "LOSE";
      t.className = "result-title " + (win ? "win" : "lose");
      document.getElementById("resultStats").innerHTML = stats || "";
      this.show("result");
      if (global.Sfx) win ? Sfx.win() : Sfx.lose();
    }
  }

  global.UI = UI;
})(window);
