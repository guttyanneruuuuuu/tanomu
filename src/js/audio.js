/* ===== VACUUM REAPER — audio.js (procedural Web Audio SFX + ambient) ===== */
(function (global) {
  "use strict";

  let ctx = null;
  let master = null;
  let musicGain = null;
  let muted = false;
  let started = false;
  let musicTimer = null;

  function ensure() {
    if (ctx) return;
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.18;
    musicGain.connect(master);
  }

  function resume() {
    ensure();
    if (ctx && ctx.state === "suspended") ctx.resume();
    started = true;
  }

  function now() { return ctx ? ctx.currentTime : 0; }

  function tone(opts) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = opts.type || "sine";
    o.frequency.setValueAtTime(opts.f0, now());
    if (opts.f1 != null) o.frequency.exponentialRampToValueAtTime(Math.max(1, opts.f1), now() + opts.dur);
    const peak = opts.gain != null ? opts.gain : 0.3;
    g.gain.setValueAtTime(0.0001, now());
    g.gain.exponentialRampToValueAtTime(peak, now() + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now() + opts.dur);
    o.connect(g); g.connect(master);
    o.start(); o.stop(now() + opts.dur + 0.02);
  }

  function noise(dur, gain, filterFreq, type) {
    if (!ctx || muted) return;
    const n = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = type || "lowpass";
    filt.frequency.value = filterFreq || 1200;
    const g = ctx.createGain();
    g.gain.value = gain != null ? gain : 0.25;
    src.connect(filt); filt.connect(g); g.connect(master);
    src.start();
  }

  const Audio = {
    init() { ensure(); },
    resume,
    isMuted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.6;
      return muted;
    },

    // SFX
    suckStart() { tone({ type: "sawtooth", f0: 90, f1: 220, dur: 0.25, gain: 0.12 }); },
    pickup(layer) {
      const map = { debris: 520, core: 760, enemy: 320 };
      tone({ type: "triangle", f0: map[layer] || 520, f1: (map[layer] || 520) * 1.5, dur: 0.08, gain: 0.18 });
    },
    fire(power) {
      tone({ type: "sawtooth", f0: 280 + power * 60, f1: 120, dur: 0.18, gain: 0.22 });
      noise(0.12, 0.18, 2200, "bandpass");
    },
    burst() { tone({ type: "square", f0: 660, f1: 330, dur: 0.07, gain: 0.14 }); },
    hit() { noise(0.16, 0.3, 900); tone({ type: "sine", f0: 180, f1: 60, dur: 0.18, gain: 0.2 }); },
    bigHit() { noise(0.4, 0.45, 600); tone({ type: "sawtooth", f0: 140, f1: 40, dur: 0.5, gain: 0.3 }); },
    bounce() { tone({ type: "sine", f0: 440, f1: 660, dur: 0.05, gain: 0.08 }); },
    combo(n) { tone({ type: "triangle", f0: 500 + n * 80, f1: (500 + n * 80) * 1.2, dur: 0.1, gain: 0.16 }); },
    charge() { tone({ type: "sine", f0: 200, f1: 900, dur: 0.6, gain: 0.2 }); },
    blackout() {
      noise(0.8, 0.5, 300);
      tone({ type: "sawtooth", f0: 60, f1: 30, dur: 1.0, gain: 0.35 });
      tone({ type: "sine", f0: 880, f1: 110, dur: 0.9, gain: 0.18 });
    },
    blackoutBoom() {
      noise(1.0, 0.6, 800);
      tone({ type: "sawtooth", f0: 200, f1: 30, dur: 1.0, gain: 0.4 });
    },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone({ type: "triangle", f0: f, dur: 0.22, gain: 0.22 }), i * 110)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone({ type: "sine", f0: f, dur: 0.3, gain: 0.2 }), i * 130)); },
    countdown() { tone({ type: "triangle", f0: 660, dur: 0.12, gain: 0.2 }); },
    go() { tone({ type: "triangle", f0: 990, dur: 0.25, gain: 0.25 }); },
    ui() { tone({ type: "triangle", f0: 600, f1: 800, dur: 0.05, gain: 0.1 }); },

    // light ambient music loop (warm pentatonic, gentle)
    startMusic() {
      if (!ctx || musicTimer) return;
      const scale = [220, 262, 294, 349, 392, 440, 523]; // A pentatonic-ish warm
      let step = 0;
      const playNote = () => {
        if (muted || !ctx) return;
        const f = U.pick(scale);
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.value = f / (Math.random() < 0.3 ? 2 : 1);
        g.gain.setValueAtTime(0.0001, now());
        g.gain.exponentialRampToValueAtTime(0.06, now() + 0.1);
        g.gain.exponentialRampToValueAtTime(0.0001, now() + 1.4);
        o.connect(g); g.connect(musicGain);
        o.start(); o.stop(now() + 1.5);
        step++;
      };
      musicTimer = setInterval(playNote, 620);
    },
    stopMusic() {
      if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    },
  };

  global.Sfx = Audio;
})(window);
