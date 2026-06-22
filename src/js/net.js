/* ===== VACUUM REAPER — net.js (P2P via PeerJS, lazy loaded) ===== */
(function (global) {
  "use strict";

  const PREFIX = "vacreaper-"; // namespace peer ids

  let peer = null;
  let conn = null;
  let isHost = false;
  let onData = null;
  let onOpen = null;
  let onClose = null;
  let loaded = false;

  function loadLib() {
    return new Promise((resolve, reject) => {
      if (global.Peer) { loaded = true; return resolve(); }
      const s = document.createElement("script");
      s.src = global.__PEERJS_SRC;
      s.onload = () => { loaded = true; resolve(); };
      s.onerror = () => reject(new Error("PeerJSの読み込みに失敗しました（オフライン？）"));
      document.head.appendChild(s);
    });
  }

  const Net = {
    get isHost() { return isHost; },
    get connected() { return conn && conn.open; },

    setHandlers(handlers) {
      onData = handlers.onData; onOpen = handlers.onOpen; onClose = handlers.onClose;
    },

    async host(code) {
      await loadLib();
      isHost = true;
      return new Promise((resolve, reject) => {
        peer = new global.Peer(PREFIX + code, { debug: 0 });
        peer.on("open", () => resolve(code));
        peer.on("error", (e) => reject(e));
        peer.on("connection", (c) => {
          conn = c;
          bindConn();
        });
      });
    },

    async join(code) {
      await loadLib();
      isHost = false;
      return new Promise((resolve, reject) => {
        peer = new global.Peer(PREFIX + "g-" + U.roomCode(), { debug: 0 });
        peer.on("open", () => {
          conn = peer.connect(PREFIX + code, { reliable: false });
          conn.on("error", reject);
          bindConn(resolve);
          // timeout
          setTimeout(() => { if (!conn.open) reject(new Error("接続できませんでした。合言葉を確認してね。")); }, 8000);
        });
        peer.on("error", (e) => reject(e));
      });
    },

    send(obj) {
      if (conn && conn.open) {
        try { conn.send(obj); } catch (e) {}
      }
    },

    close() {
      try { if (conn) conn.close(); } catch (e) {}
      try { if (peer) peer.destroy(); } catch (e) {}
      conn = null; peer = null;
    },
  };

  function bindConn(resolveOpen) {
    conn.on("open", () => { if (onOpen) onOpen(); if (resolveOpen) resolveOpen(true); });
    conn.on("data", (d) => { if (onData) onData(d); });
    conn.on("close", () => { if (onClose) onClose(); });
  }

  global.Net = Net;
})(window);
