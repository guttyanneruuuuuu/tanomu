/* ===== VACUUM REAPER — main.js (input + glue) ===== */
(function (global) {
  "use strict";

  const canvas = document.getElementById("game");
  const game = new global.Game(canvas);
  let currentMode = null;
  let roomCode = null;
  let muted = false;

  // ---------- Input state ----------
  // Player 0 (local primary). Player 1 used for local 2P (keyboard / right-half touch).
  const input = [makeInput(), makeInput()];
  function makeInput() {
    return {
      moveX: 0, moveY: 0, sucking: false, aim: 0, suckAngle: 0,
      fire: null, burst: false, blackout: false,
      // touch tracking
      touchId: null, startX: 0, startY: 0, curX: 0, curY: 0,
      pressT: 0, moved: false,
      keys: {},
    };
  }

  // ============ TOUCH ============
  // Left half of screen controls P1, right half controls P2 (in local 2P).
  // In single-player modes, anywhere controls P1.
  function touchStart(e) {
    Sfx.resume();
    for (const t of e.changedTouches) {
      const idx = pickPlayerForTouch(t.clientX);
      const inp = input[idx];
      if (inp.touchId != null) continue;
      inp.touchId = t.identifier;
      inp.startX = t.clientX; inp.startY = t.clientY;
      inp.curX = t.clientX; inp.curY = t.clientY;
      inp.pressT = performance.now();
      inp.moved = false;
      inp.sucking = true; // long-press = suck
    }
    e.preventDefault();
  }
  function touchMove(e) {
    for (const t of e.changedTouches) {
      const inp = findByTouch(t.identifier);
      if (!inp) continue;
      inp.curX = t.clientX; inp.curY = t.clientY;
      const dx = t.clientX - inp.startX, dy = t.clientY - inp.startY;
      if (Math.hypot(dx, dy) > 12) inp.moved = true;
      // aim & move toward drag direction while sucking
      const a = Math.atan2(dy, dx);
      inp.aim = a; inp.suckAngle = a;
      // move toward drag (analog-ish)
      const mag = Math.min(1, Math.hypot(dx, dy) / 70);
      inp.moveX = Math.cos(a) * mag;
      inp.moveY = Math.sin(a) * mag;
    }
    e.preventDefault();
  }
  function touchEnd(e) {
    for (const t of e.changedTouches) {
      const inp = findByTouch(t.identifier);
      if (!inp) continue;
      const held = performance.now() - inp.pressT;
      const dx = inp.curX - inp.startX, dy = inp.curY - inp.startY;
      const dragLen = Math.hypot(dx, dy);
      const idx = input.indexOf(inp);
      if (dragLen > 30) {
        // swipe release -> fire in swipe direction
        const dir = Math.atan2(dy, dx);
        const pattern = dragLen > 130 ? "fan" : (Math.abs(dx) > Math.abs(dy) * 2 ? "line" : "spiral");
        inp.fire = { dir, pattern };
        inp.aim = dir;
      } else if (held < 220 && !inp.moved) {
        // quick tap -> burst
        inp.burst = true;
      }
      // reset
      inp.touchId = null; inp.sucking = false; inp.moveX = 0; inp.moveY = 0;
    }
    e.preventDefault();
  }
  function pickPlayerForTouch(clientX) {
    if (currentMode === "local") return clientX < global.innerWidth / 2 ? 0 : 1;
    return 0;
  }
  function findByTouch(id) {
    return input.find((i) => i.touchId === id) || null;
  }

  canvas.addEventListener("touchstart", touchStart, { passive: false });
  canvas.addEventListener("touchmove", touchMove, { passive: false });
  canvas.addEventListener("touchend", touchEnd, { passive: false });
  canvas.addEventListener("touchcancel", touchEnd, { passive: false });

  // ============ MOUSE (PC) ============
  let mouseDown = false;
  canvas.addEventListener("mousedown", (e) => {
    Sfx.resume();
    if (e.button === 2) { // right click = blackout
      input[0].blackout = true; e.preventDefault(); return;
    }
    mouseDown = true;
    const inp = input[0];
    inp.startX = e.clientX; inp.startY = e.clientY;
    inp.curX = e.clientX; inp.curY = e.clientY;
    inp.pressT = performance.now();
    inp.moved = false;
    inp.sucking = true;
    const p = game.players[0];
    if (p) { const a = U.angle(p.x, p.y, e.clientX, e.clientY); inp.aim = a; inp.suckAngle = a; }
  });
  canvas.addEventListener("mousemove", (e) => {
    const inp = input[0];
    inp.curX = e.clientX; inp.curY = e.clientY;
    const p = game.players[0];
    if (p) { const a = U.angle(p.x, p.y, e.clientX, e.clientY); inp.aim = a; if (mouseDown) inp.suckAngle = a; }
    if (mouseDown && Math.hypot(e.clientX - inp.startX, e.clientY - inp.startY) > 10) inp.moved = true;
  });
  global.addEventListener("mouseup", (e) => {
    if (e.button === 2) return;
    if (!mouseDown) return;
    mouseDown = false;
    const inp = input[0];
    const dx = inp.curX - inp.startX, dy = inp.curY - inp.startY;
    const held = performance.now() - inp.pressT;
    const dragLen = Math.hypot(dx, dy);
    if (held < 200 && dragLen < 16) {
      inp.burst = true;
    } else {
      // fire toward mouse (aim), pattern by drag length
      const p = game.players[0];
      const dir = p ? U.angle(p.x, p.y, inp.curX, inp.curY) : inp.aim;
      const pattern = dragLen > 120 ? "fan" : (dragLen > 50 ? "line" : "spiral");
      inp.fire = { dir, pattern };
    }
    inp.sucking = false;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // ============ KEYBOARD ============
  // P1: WASD move, mouse aim/fire. (Also arrows.)
  // P2 (local 2P): IJKL move, Space=suck, Enter=fire toward aim, B=blackout, arrows aim
  const keyState = {};
  global.addEventListener("keydown", (e) => {
    Sfx.resume();
    keyState[e.key.toLowerCase()] = true;
    if (e.key === " ") e.preventDefault();
    if (e.key.toLowerCase() === "p" && currentMode) togglePause();
  });
  global.addEventListener("keyup", (e) => { keyState[e.key.toLowerCase()] = false; });

  function pollKeyboard() {
    // P1 movement (WASD + arrows)
    const i0 = input[0];
    let mx = 0, my = 0;
    if (keyState["w"] || keyState["arrowup"]) my -= 1;
    if (keyState["s"] || keyState["arrowdown"]) my += 1;
    if (keyState["a"] || keyState["arrowleft"]) mx -= 1;
    if (keyState["d"] || keyState["arrowright"]) mx += 1;
    // only override touch/mouse move if keys pressed
    if (mx || my) { i0.moveX = mx; i0.moveY = my; }
    else if (!mouseDown && i0.touchId == null) { i0.moveX = 0; i0.moveY = 0; }

    if (currentMode === "local") {
      const i1 = input[1];
      let m2x = 0, m2y = 0;
      if (keyState["i"]) m2y -= 1;
      if (keyState["k"]) m2y += 1;
      if (keyState["j"]) m2x -= 1;
      if (keyState["l"]) m2x += 1;
      // P2 keyboard only used if not using right-half touch
      if (i1.touchId == null) {
        i1.moveX = m2x; i1.moveY = m2y;
        i1.sucking = !!keyState["f"] || !!keyState["shift"];
        if (m2x || m2y) i1.aim = Math.atan2(m2y, m2x), i1.suckAngle = i1.aim;
        if (keyState["g"] && !i1._firePrev) { i1.fire = { dir: i1.aim, pattern: "fan" }; }
        i1._firePrev = !!keyState["g"];
        if (keyState["h"]) i1.blackout = true;
      }
    }
  }

  // ============ Per-frame input dispatch ============
  function dispatchInputs() {
    pollKeyboard();
    // Player 0 always local
    sendPlayerInput(0, input[0]);
    consumeOneShots(input[0]);

    if (currentMode === "local") {
      sendPlayerInput(1, input[1]);
      consumeOneShots(input[1]);
    } else if (currentMode === "online") {
      // local controls game.localPlayerIndex; send its input over net
      // (handled below in net path)
    }
  }
  function sendPlayerInput(idx, inp) {
    game.applyInput(idx, {
      moveX: inp.moveX, moveY: inp.moveY, sucking: inp.sucking,
      aim: inp.aim, suckAngle: inp.suckAngle,
      fire: inp.fire, burst: inp.burst, blackout: inp.blackout,
    });
  }
  function consumeOneShots(inp) {
    inp.fire = null; inp.burst = false; inp.blackout = false;
  }

  // hook game update via rAF piggyback: we wrap applyInput per frame using a ticker
  let inputTicker = null;
  function startInputLoop() {
    stopInputLoop();
    const tick = () => {
      if (!currentMode) return;
      if (currentMode === "online") {
        handleOnlineInput();
      } else {
        dispatchInputs();
      }
      inputTicker = requestAnimationFrame(tick);
    };
    inputTicker = requestAnimationFrame(tick);
  }
  function stopInputLoop() { if (inputTicker) cancelAnimationFrame(inputTicker); inputTicker = null; }

  // ============ Online input ============
  function handleOnlineInput() {
    pollKeyboard();
    const myIdx = game.localPlayerIndex;
    const inp = input[0];
    const payload = {
      t: "input",
      moveX: inp.moveX, moveY: inp.moveY, sucking: inp.sucking,
      aim: inp.aim, suckAngle: inp.suckAngle,
      fire: inp.fire, burst: inp.burst, blackout: inp.blackout,
    };
    if (game.net && game.net.isHost) {
      // host applies its own input locally
      sendPlayerInput(myIdx, inp);
    } else {
      // guest: send input to host
      if (game.net) game.net.send(payload);
    }
    consumeOneShots(inp);
  }

  // ============ Game flow ============
  function startGame(mode, opts) {
    opts = opts || {};
    currentMode = mode;
    UI.hideAll();
    UI.showGameUI(true);
    if (mode === "local") UI.setNames("PLAYER 1", "PLAYER 2");
    else if (mode === "online") UI.setNames(opts.localPlayerIndex === 0 ? "YOU (P1)" : "FOE (P1)", opts.localPlayerIndex === 1 ? "YOU (P2)" : "FOE (P2)");
    else if (mode === "solo") UI.setNames("YOU", "—");
    else UI.setNames("YOU", "AI (" + (opts.difficulty || "normal").toUpperCase() + ")");

    Sfx.startMusic();
    UI.countdown(() => {
      game.start({
        mode,
        difficulty: opts.difficulty,
        net: opts.net,
        localPlayerIndex: opts.localPlayerIndex || 0,
        onHud: (players, round, wins) => UI.updateHud(players, round, wins),
        onRoundEnd: (round) => { UI.countdown(() => {}); },
        onMatchEnd: (winnerIdx) => {
          if (mode === "online" && game.net && game.net.isHost) {
            game.net.send({ t: "matchEnd", winner: winnerIdx });
          }
          endMatch(winnerIdx);
        },
      });
      startInputLoop();
    });
  }

  function endMatch(winnerIdx) {
    stopInputLoop();
    Sfx.stopMusic();
    let youWin;
    if (currentMode === "online") youWin = winnerIdx === game.localPlayerIndex;
    else youWin = winnerIdx === 0;
    if (youWin) Sfx.win(); else Sfx.lose();
    UI.showGameUI(false);
    UI.showResult(youWin, game.wins, currentMode);
  }

  function quitToMenu() {
    game.stop();
    stopInputLoop();
    Sfx.stopMusic();
    if (game.net) { try { game.net.close(); } catch (e) {} game.net = null; }
    currentMode = null;
    UI.showGameUI(false);
    UI.show("modes");
  }

  // ============ Pause ============
  function togglePause() {
    if (!currentMode) return;
    const paused = !game.paused;
    game.pause(paused);
    document.getElementById("screenPause").classList.toggle("hidden", !paused);
    if (paused) UI.show("pause"); else { document.getElementById("screenPause").classList.add("hidden"); UI.current = null; }
  }

  // ============ Wire UI buttons ============
  let lastOpts = {};
  document.querySelectorAll("[data-go]").forEach((b) => {
    b.addEventListener("click", () => { Sfx.resume(); Sfx.ui(); UI.show(b.dataset.go); });
  });

  document.querySelectorAll(".mode-card").forEach((c) => {
    c.addEventListener("click", () => {
      Sfx.resume(); Sfx.ui();
      const mode = c.dataset.mode;
      if (mode === "ai") UI.show("diff");
      else if (mode === "online") { setupOnlineLobby(); UI.show("online"); }
      else { lastOpts = { mode }; startGame(mode, {}); }
    });
  });

  document.querySelectorAll(".btn.diff").forEach((b) => {
    b.addEventListener("click", () => {
      Sfx.ui();
      lastOpts = { mode: "ai", difficulty: b.dataset.diff };
      startGame("ai", { difficulty: b.dataset.diff });
    });
  });

  document.getElementById("btnRematch").addEventListener("click", () => {
    Sfx.ui();
    if (lastOpts.mode === "online") { quitToMenu(); return; } // online rematch needs re-handshake
    startGame(lastOpts.mode, lastOpts);
  });

  document.getElementById("pauseBtn").addEventListener("click", togglePause);
  document.getElementById("btnResume").addEventListener("click", togglePause);
  document.getElementById("btnQuit").addEventListener("click", () => { togglePause(); quitToMenu(); });
  document.getElementById("btnMute").addEventListener("click", (e) => {
    muted = Sfx.toggleMute();
    e.target.textContent = "サウンド: " + (muted ? "OFF" : "ON");
  });

  // ============ Online lobby ============
  function setupOnlineLobby() {
    document.getElementById("hostArea").classList.add("hidden");
    document.getElementById("joinArea").classList.add("hidden");
    document.getElementById("hostStatus").textContent = "相手の接続を待っています…";
    document.getElementById("joinStatus").textContent = "";
  }

  document.getElementById("btnHost").addEventListener("click", async () => {
    Sfx.ui();
    document.getElementById("hostArea").classList.remove("hidden");
    document.getElementById("joinArea").classList.add("hidden");
    roomCode = U.roomCode();
    document.getElementById("roomCode").textContent = roomCode;
    document.getElementById("hostStatus").textContent = "接続準備中…";
    try {
      global.Net.setHandlers({
        onData: onNetData,
        onOpen: () => {
          document.getElementById("hostStatus").textContent = "接続成功！ゲーム開始します…";
          game.net = global.Net;
          setTimeout(() => startGame("online", { net: global.Net, localPlayerIndex: 0 }), 600);
        },
        onClose: () => { if (currentMode === "online") { alert("相手の接続が切れました"); quitToMenu(); } },
      });
      await global.Net.host(roomCode);
      document.getElementById("hostStatus").textContent = "合言葉「" + roomCode + "」を友達に伝えてね。待機中…";
    } catch (err) {
      document.getElementById("hostStatus").textContent = "エラー: " + (err.message || err);
    }
  });

  document.getElementById("btnJoin").addEventListener("click", () => {
    Sfx.ui();
    document.getElementById("joinArea").classList.remove("hidden");
    document.getElementById("hostArea").classList.add("hidden");
  });

  document.getElementById("btnConnect").addEventListener("click", async () => {
    Sfx.ui();
    const code = (document.getElementById("joinInput").value || "").toUpperCase().trim();
    if (code.length < 4) { document.getElementById("joinStatus").textContent = "合言葉を入力してね"; return; }
    document.getElementById("joinStatus").textContent = "接続中…";
    try {
      global.Net.setHandlers({
        onData: onNetData,
        onOpen: () => {
          document.getElementById("joinStatus").textContent = "接続成功！";
          game.net = global.Net;
          setTimeout(() => startGame("online", { net: global.Net, localPlayerIndex: 1 }), 600);
        },
        onClose: () => { if (currentMode === "online") { alert("相手の接続が切れました"); quitToMenu(); } },
      });
      await global.Net.join(code);
    } catch (err) {
      document.getElementById("joinStatus").textContent = "エラー: " + (err.message || err);
    }
  });

  function onNetData(d) {
    if (!d) return;
    if (d.t === "input") {
      // host receives guest input (guest is player 1)
      if (game.net && game.net.isHost) {
        game.applyInput(1, {
          moveX: d.moveX, moveY: d.moveY, sucking: d.sucking,
          aim: d.aim, suckAngle: d.suckAngle, fire: d.fire, burst: d.burst, blackout: d.blackout,
        });
      }
    } else if (d.t === "state") {
      // guest receives authoritative state
      if (game.net && !game.net.isHost) game.applyNetState(d);
    } else if (d.t === "matchEnd") {
      if (game.net && !game.net.isHost) { game.stop(); endMatch(d.winner); }
    }
  }

  // ============ Init ============
  Sfx.init();
  UI.show("title");
  // resume audio on first interaction
  ["click", "touchstart", "keydown"].forEach((ev) =>
    global.addEventListener(ev, () => Sfx.resume(), { once: true })
  );

  // Expose for debugging
  global.__game = game;
})(window);
