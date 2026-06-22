/* ===== VACUUM REAPER — ui.js (screen flow + HUD) ===== */
(function (global) {
  "use strict";

  const screens = {
    title: "screenTitle",
    modes: "screenModes",
    diff: "screenDiff",
    online: "screenOnline",
    howto: "screenHow",
    result: "screenResult",
    pause: "screenPause",
  };

  const UI = {
    show(name) {
      Object.values(screens).forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.classList.add("hidden");
      });
      if (screens[name]) document.getElementById(screens[name]).classList.remove("hidden");
      this.current = name;
    },
    hideAll() {
      Object.values(screens).forEach((id) => document.getElementById(id).classList.add("hidden"));
      this.current = null;
    },
    showGameUI(show) {
      document.getElementById("hud").classList.toggle("hidden", !show);
      document.getElementById("pauseBtn").classList.toggle("hidden", !show);
      const tc = document.getElementById("touchControls");
      tc.classList.toggle("hidden", !show);
      if (show) {
        // re-trigger hint animation
        const hint = document.getElementById("tcHintP1");
        hint.style.animation = "none"; hint.offsetHeight; hint.style.animation = "";
      }
    },

    setNames(n1, n2) {
      document.getElementById("hudNameP1").textContent = n1;
      document.getElementById("hudNameP2").textContent = n2;
    },

    updateHud(players, round, wins) {
      const p1 = players[0], p2 = players[1];
      this._bar("hpP1", p1.hp / p1.maxHp);
      this._bar("hpP2", p2.hp / p2.maxHp);
      this._bar("gravP1", p1.gravity / p1.maxGravity);
      this._bar("gravP2", p2.gravity / p2.maxGravity);
      document.getElementById("ammoP1").textContent = "AMMO " + (p1._netOrbit != null ? p1._netOrbit : p1.orbit.length);
      document.getElementById("ammoP2").textContent = "AMMO " + (p2._netOrbit != null ? p2._netOrbit : p2.orbit.length);
      document.querySelector(".bar.grav").classList.toggle("ready", p1.gravity >= p1.maxGravity);
      // combo
      const ct = document.getElementById("comboTag");
      const showP = p1.combo > 1 ? p1 : (p2.combo > 1 ? p2 : null);
      if (showP) { ct.textContent = showP.combo + " COMBO!"; ct.classList.add("show"); }
      else ct.classList.remove("show");
      // round
      document.getElementById("roundTag").textContent = `R${round}  ${wins[0]} - ${wins[1]}`;
    },

    _bar(id, frac) {
      const el = document.getElementById(id);
      if (el) el.style.transform = `scaleX(${U.clamp(frac, 0, 1)})`;
    },

    flashCombo(n) {
      const ct = document.getElementById("comboTag");
      ct.textContent = n + " COMBO!";
      ct.classList.add("show");
    },

    countdown(cb) {
      const el = document.getElementById("countdown");
      el.classList.remove("hidden");
      const seq = ["3", "2", "1", "GO!"];
      let i = 0;
      const tick = () => {
        if (i >= seq.length) { el.classList.add("hidden"); el.innerHTML = ""; cb && cb(); return; }
        el.innerHTML = `<span>${seq[i]}</span>`;
        if (seq[i] === "GO!") Sfx.go(); else Sfx.countdown();
        i++;
        setTimeout(tick, 800);
      };
      tick();
    },

    showResult(youWin, wins, mode) {
      const t = document.getElementById("resultTitle");
      const stats = document.getElementById("resultStats");
      if (mode === "local" || mode === "online") {
        t.textContent = (youWin ? "P1" : "P2") + " WIN";
        t.classList.remove("lose");
      } else {
        t.textContent = youWin ? "YOU WIN" : "DEFEAT";
        t.classList.toggle("lose", !youWin);
      }
      stats.innerHTML = `
        <div><b>${wins[0]}</b>P1 ラウンド</div>
        <div><b>${wins[1]}</b>P2 ラウンド</div>`;
      this.show("result");
    },

    roundBanner(round) {
      const tag = document.getElementById("roundTag");
      tag.textContent = `ROUND ${round}`;
    },
  };

  global.UI = UI;
})(window);
