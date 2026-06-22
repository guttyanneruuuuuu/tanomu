/* ===== BRAIN JUICE SURGE — main.js (bootstrap & flow) ===== */
(function (global) {
  "use strict";

  document.addEventListener("DOMContentLoaded", () => {
    const canvas = document.getElementById("game");
    const game = new Game(canvas);
    const ui = new UI();
    const input = new Input(game);
    input.startLoop();

    let pendingMode = null;
    let net = null;
    let muted = false;

    Sfx.init();

    // HUD + OD button feedback
    game.onHud = (d) => {
      ui.updateHud(d);
      input.setOdReady(d.odReady);
    };

    game.onEnd = (winner) => {
      ui.showGameUI(false);
      let win;
      if (game.mode === "online") {
        win = (game.netRole === "host") ? winner === 0 : winner === 1;
      } else {
        win = winner === 0;
      }
      const p1 = game.players[0], p2 = game.players[1];
      const stats = p2
        ? `あなた HP: ${Math.round(p1.hp)} / 100<br>相手 HP: ${Math.round(p2.hp)} / 100`
        : `練習終了`;
      setTimeout(() => ui.showResult(win, stats), 600);
    };

    // ===== Navigation =====
    function go(name) {
      Sfx.resume(); Sfx.click();
      if (name === "title") { ui.showGameUI(false); game.stop(); }
      ui.show(name);
    }

    document.querySelectorAll("[data-go]").forEach((b) => {
      b.addEventListener("click", () => go(b.getAttribute("data-go")));
    });

    document.querySelectorAll(".mode-card").forEach((c) => {
      c.addEventListener("click", () => {
        Sfx.resume(); Sfx.click();
        const mode = c.getAttribute("data-mode");
        pendingMode = mode;
        if (mode === "ai") ui.show("diff");
        else if (mode === "online") ui.show("online");
        else launch(mode, null);
      });
    });

    document.querySelectorAll(".btn.diff").forEach((b) => {
      b.addEventListener("click", () => {
        Sfx.click();
        launch("ai", b.getAttribute("data-diff"));
      });
    });

    // ===== Launch a match =====
    async function launch(mode, difficulty, netInfo) {
      ui.hideAll();
      ui.showGameUI(true);
      const names = {
        ai: ["YOU", "CPU"], local: ["P1", "P2"],
        online: netInfo && netInfo.role === "guest" ? ["FRIEND", "YOU"] : ["YOU", "FRIEND"],
        solo: ["YOU", ""],
      }[mode] || ["YOU", "CPU"];
      ui.setNames(names[0], names[1] || "—");

      game.start(mode, difficulty, netInfo);
      await ui.runCountdown();
      game.beginPlay();
    }

    // ===== Pause =====
    const pauseBtn = document.getElementById("pauseBtn");
    pauseBtn.addEventListener("click", () => {
      if (game.state === "playing") { game.pause(); ui.show("pause"); ui.screens.pause.classList.remove("hidden"); }
    });
    document.getElementById("btnResume").addEventListener("click", () => {
      Sfx.click(); ui.screens.pause.classList.add("hidden"); game.resume();
    });
    document.getElementById("btnQuit").addEventListener("click", () => {
      Sfx.click(); ui.screens.pause.classList.add("hidden"); ui.showGameUI(false); game.stop(); go("modes");
    });
    document.getElementById("btnMute").addEventListener("click", (e) => {
      muted = Sfx.toggleMute();
      e.target.textContent = "サウンド: " + (muted ? "OFF" : "ON");
    });

    // ===== Rematch =====
    document.getElementById("btnRematch").addEventListener("click", () => {
      Sfx.click();
      if (game.mode === "online") { go("modes"); return; } // simple: rematch online -> back to lobby
      launch(game.mode, game.difficulty);
    });

    // ===== Online =====
    const hostArea = document.getElementById("hostArea");
    const joinArea = document.getElementById("joinArea");
    const roomCodeEl = document.getElementById("roomCode");
    const hostStatus = document.getElementById("hostStatus");
    const joinStatus = document.getElementById("joinStatus");

    document.getElementById("btnHost").addEventListener("click", async () => {
      Sfx.resume(); Sfx.click();
      hostArea.classList.remove("hidden"); joinArea.classList.add("hidden");
      const code = Utils.roomCode();
      roomCodeEl.textContent = code;
      hostStatus.textContent = "接続準備中…";
      net = new Net();
      try {
        await net.host(code);
        hostStatus.textContent = "相手の接続を待っています…";
        net.onOpen = () => {
          hostStatus.textContent = "接続成功！開始します";
          setTimeout(() => launch("online", null, { net, role: "host" }), 600);
        };
      } catch (e) {
        hostStatus.textContent = "エラー: " + (e.message || "接続失敗");
      }
    });

    document.getElementById("btnJoin").addEventListener("click", () => {
      Sfx.resume(); Sfx.click();
      joinArea.classList.remove("hidden"); hostArea.classList.add("hidden");
      joinStatus.textContent = "";
    });

    document.getElementById("btnConnect").addEventListener("click", async () => {
      Sfx.click();
      const code = document.getElementById("joinInput").value.trim().toUpperCase();
      if (code.length < 4) { joinStatus.textContent = "合言葉を入力してください"; return; }
      joinStatus.textContent = "接続中…";
      net = new Net();
      try {
        await net.join(code);
        joinStatus.textContent = "接続成功！開始します";
        setTimeout(() => launch("online", null, { net, role: "guest" }), 600);
      } catch (e) {
        joinStatus.textContent = "接続失敗: 合言葉を確認してね";
      }
    });

    // expose for debugging
    global.__game = game;
  });
})(window);
