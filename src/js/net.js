/* ===== BRAIN JUICE SURGE — net.js (PeerJS, deterministic-lite host authority) ===== */
(function (global) {
  "use strict";

  class Net {
    constructor() {
      this.peer = null;
      this.conn = null;
      this.isHost = false;
      this.connected = false;
      this.onState = null;     // host->guest: full state
      this.onInput = null;     // guest->host: input
      this.onOpen = null;
      this.onClose = null;
      this.loaded = false;
    }

    _load() {
      return new Promise((res, rej) => {
        if (global.Peer) { this.loaded = true; return res(); }
        const s = document.createElement("script");
        s.src = global.__PEERJS_SRC;
        s.onload = () => { this.loaded = true; res(); };
        s.onerror = () => rej(new Error("PeerJS load failed"));
        document.head.appendChild(s);
      });
    }

    async host(code) {
      await this._load();
      this.isHost = true;
      const id = "bjs-" + code;
      this.peer = new global.Peer(id, { debug: 0 });
      return new Promise((res, rej) => {
        this.peer.on("open", () => res());
        this.peer.on("error", (e) => rej(e));
        this.peer.on("connection", (c) => {
          this.conn = c;
          this._wire();
        });
      });
    }

    async join(code) {
      await this._load();
      this.isHost = false;
      this.peer = new global.Peer("bjsg-" + Utils.id(), { debug: 0 });
      return new Promise((res, rej) => {
        this.peer.on("open", () => {
          this.conn = this.peer.connect("bjs-" + code, { reliable: false });
          this.conn.on("open", () => { this._wire(); res(); });
          this.conn.on("error", (e) => rej(e));
          setTimeout(() => { if (!this.connected) rej(new Error("timeout")); }, 10000);
        });
        this.peer.on("error", (e) => rej(e));
      });
    }

    _wire() {
      this.connected = true;
      if (this.onOpen) this.onOpen();
      this.conn.on("data", (d) => {
        if (d.t === "state" && this.onState) this.onState(d.s);
        else if (d.t === "input" && this.onInput) this.onInput(d.i);
      });
      this.conn.on("close", () => { this.connected = false; if (this.onClose) this.onClose(); });
    }

    sendState(s) { if (this.conn && this.connected) try { this.conn.send({ t: "state", s }); } catch (e) {} }
    sendInput(i) { if (this.conn && this.connected) try { this.conn.send({ t: "input", i }); } catch (e) {} }

    close() {
      try { if (this.conn) this.conn.close(); } catch (e) {}
      try { if (this.peer) this.peer.destroy(); } catch (e) {}
      this.connected = false;
    }
  }

  global.Net = Net;
})(window);
