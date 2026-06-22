/* ===== BRAIN JUICE SURGE — audio.js (WebAudio synth, no assets) ===== */
(function (global) {
  "use strict";

  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) return;
    try {
      ctx = new (global.AudioContext || global.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; }
  }

  function resume() { if (ctx && ctx.state === "suspended") ctx.resume(); }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol || 0.3, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(dur, vol, filterFreq) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const n = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = filterFreq || 1200;
    const g = ctx.createGain(); g.gain.value = vol || 0.2;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  }

  const Sfx = {
    init: ensure,
    resume,
    toggleMute() { muted = !muted; return muted; },
    isMuted() { return muted; },
    suckTick() { tone(Utils.rand(420, 520), 0.05, "triangle", 0.06, 700); },
    charge(level) { tone(300 + level * 28, 0.06, "sawtooth", 0.05, 360 + level * 30); },
    fire(count) {
      noise(0.18, 0.22, 2200);
      tone(220, 0.22, "sawtooth", 0.18, 80);
      if (count > 6) tone(140, 0.28, "square", 0.12, 60);
    },
    burst() { tone(660, 0.12, "square", 0.12, 320); },
    hit() { noise(0.12, 0.28, 900); tone(160, 0.14, "sawtooth", 0.2, 60); },
    bounce() { tone(Utils.rand(500, 700), 0.05, "sine", 0.05, 300); },
    combo(n) { tone(523 + n * 40, 0.1, "triangle", 0.18, 880); },
    overdrive() {
      noise(0.5, 0.3, 600);
      tone(80, 0.6, "sawtooth", 0.25, 320);
      tone(160, 0.6, "square", 0.15, 640);
    },
    countdown() { tone(440, 0.12, "sine", 0.2); },
    go() { tone(880, 0.3, "sine", 0.25, 1200); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.25, "triangle", 0.22), i * 110)); },
    lose() { [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.3, "sawtooth", 0.18, f * 0.7), i * 140)); },
    click() { tone(600, 0.05, "square", 0.1, 900); },
  };

  global.Sfx = Sfx;
})(window);
