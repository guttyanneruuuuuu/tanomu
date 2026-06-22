/* ===== BRAIN JUICE SURGE — audio.js ===== */
(function (global) {
  "use strict";

  const Sfx = {
    muted: false,
    audioContext: null,
    masterGain: null,

    // Initialize Web Audio API
    init: () => {
      if (Sfx.audioContext) return;
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        Sfx.audioContext = new AudioContext();
        Sfx.masterGain = Sfx.audioContext.createGain();
        Sfx.masterGain.connect(Sfx.audioContext.destination);
        Sfx.masterGain.gain.value = 0.3;
      } catch (e) {
        console.warn("Web Audio API not supported:", e);
      }
    },

    // Resume audio context (required for user interaction)
    resume: () => {
      if (Sfx.audioContext && Sfx.audioContext.state === "suspended") {
        Sfx.audioContext.resume();
      }
    },

    // Toggle mute
    toggleMute: () => {
      Sfx.muted = !Sfx.muted;
      if (Sfx.masterGain) {
        Sfx.masterGain.gain.value = Sfx.muted ? 0 : 0.3;
      }
      return Sfx.muted;
    },

    // Play sine wave tone
    playTone: (frequency, duration, type = "sine") => {
      if (!Sfx.audioContext || Sfx.muted) return;

      const osc = Sfx.audioContext.createOscillator();
      const gain = Sfx.audioContext.createGain();

      osc.type = type;
      osc.frequency.value = frequency;

      gain.gain.setValueAtTime(0.1, Sfx.audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, Sfx.audioContext.currentTime + duration);

      osc.connect(gain);
      gain.connect(Sfx.masterGain);

      osc.start(Sfx.audioContext.currentTime);
      osc.stop(Sfx.audioContext.currentTime + duration);
    },

    // Vacuum suck sound
    suck: () => {
      if (!Sfx.audioContext || Sfx.muted) return;
      const now = Sfx.audioContext.currentTime;
      const osc = Sfx.audioContext.createOscillator();
      const gain = Sfx.audioContext.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.15);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.02, now + 0.15);

      osc.connect(gain);
      gain.connect(Sfx.masterGain);

      osc.start(now);
      osc.stop(now + 0.15);
    },

    // Fire/release sound
    fire: () => {
      if (!Sfx.audioContext || Sfx.muted) return;
      const now = Sfx.audioContext.currentTime;

      // High frequency sweep
      const osc = Sfx.audioContext.createOscillator();
      const gain = Sfx.audioContext.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(400, now);
      osc.frequency.exponentialRampToValueAtTime(800, now + 0.08);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);

      osc.connect(gain);
      gain.connect(Sfx.masterGain);

      osc.start(now);
      osc.stop(now + 0.08);
    },

    // Hit sound
    hit: () => {
      if (!Sfx.audioContext || Sfx.muted) return;
      const now = Sfx.audioContext.currentTime;

      const osc = Sfx.audioContext.createOscillator();
      const gain = Sfx.audioContext.createGain();

      osc.type = "square";
      osc.frequency.setValueAtTime(200, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.1);

      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);

      osc.connect(gain);
      gain.connect(Sfx.masterGain);

      osc.start(now);
      osc.stop(now + 0.1);
    },

    // Burst sound (quick fire)
    burst: () => {
      if (!Sfx.audioContext || Sfx.muted) return;
      const now = Sfx.audioContext.currentTime;

      const osc = Sfx.audioContext.createOscillator();
      const gain = Sfx.audioContext.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(600, now);
      osc.frequency.exponentialRampToValueAtTime(400, now + 0.05);

      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.05);

      osc.connect(gain);
      gain.connect(Sfx.masterGain);

      osc.start(now);
      osc.stop(now + 0.05);
    },

    // Blackout sound
    blackout: () => {
      if (!Sfx.audioContext || Sfx.muted) return;
      const now = Sfx.audioContext.currentTime;

      // Deep bass sweep
      const osc = Sfx.audioContext.createOscillator();
      const gain = Sfx.audioContext.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(100, now);
      osc.frequency.exponentialRampToValueAtTime(40, now + 0.3);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.05, now + 0.3);

      osc.connect(gain);
      gain.connect(Sfx.masterGain);

      osc.start(now);
      osc.stop(now + 0.3);
    },

    // Combo sound
    combo: () => {
      if (!Sfx.audioContext || Sfx.muted) return;
      Sfx.playTone(523.25, 0.1); // C5
      setTimeout(() => Sfx.playTone(659.25, 0.1), 100); // E5
      setTimeout(() => Sfx.playTone(783.99, 0.15), 200); // G5
    },

    // Victory sound
    victory: () => {
      if (!Sfx.audioContext || Sfx.muted) return;
      Sfx.playTone(523.25, 0.15); // C5
      setTimeout(() => Sfx.playTone(659.25, 0.15), 150); // E5
      setTimeout(() => Sfx.playTone(783.99, 0.3), 300); // G5
    },

    // Defeat sound
    defeat: () => {
      if (!Sfx.audioContext || Sfx.muted) return;
      Sfx.playTone(349.23, 0.2); // F4
      setTimeout(() => Sfx.playTone(293.66, 0.2), 200); // D4
      setTimeout(() => Sfx.playTone(246.94, 0.3), 400); // B3
    },

    // UI click sound
    click: () => {
      if (!Sfx.audioContext || Sfx.muted) return;
      Sfx.playTone(800, 0.05);
    },
  };

  global.Sfx = Sfx;
})(window);
