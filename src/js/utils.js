/* ===== BRAIN JUICE SURGE — utils.js ===== */
(function (global) {
  "use strict";

  // ===== Math Utilities =====
  const Utils = {
    // Generate random number between min and max
    random: (min, max) => Math.random() * (max - min) + min,

    // Generate random integer between min and max
    randomInt: (min, max) => Math.floor(Math.random() * (max - min + 1)) + min,

    // Distance between two points
    distance: (x1, y1, x2, y2) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      return Math.sqrt(dx * dx + dy * dy);
    },

    // Angle between two points (radians)
    angle: (x1, y1, x2, y2) => Math.atan2(y2 - y1, x2 - x1),

    // Normalize angle to 0-2π
    normalizeAngle: (angle) => {
      while (angle < 0) angle += Math.PI * 2;
      while (angle >= Math.PI * 2) angle -= Math.PI * 2;
      return angle;
    },

    // Clamp value between min and max
    clamp: (value, min, max) => Math.max(min, Math.min(max, value)),

    // Linear interpolation
    lerp: (a, b, t) => a + (b - a) * t,

    // Ease out cubic
    easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),

    // Ease in out cubic
    easeInOutCubic: (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,

    // Generate unique ID
    generateId: () => Math.random().toString(36).substr(2, 9),

    // Check circle collision
    circleCollision: (x1, y1, r1, x2, y2, r2) => {
      const dist = Utils.distance(x1, y1, x2, y2);
      return dist < r1 + r2;
    },

    // Check point in circle
    pointInCircle: (px, py, cx, cy, r) => {
      const dist = Utils.distance(px, py, cx, cy);
      return dist < r;
    },

    // Get velocity components from angle and speed
    getVelocity: (angle, speed) => ({
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
    }),

    // Rotate point around center
    rotatePoint: (x, y, cx, cy, angle) => {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const dx = x - cx;
      const dy = y - cy;
      return {
        x: cx + dx * cos - dy * sin,
        y: cy + dx * sin + dy * cos,
      };
    },

    // Debounce function
    debounce: (func, wait) => {
      let timeout;
      return function executedFunction(...args) {
        const later = () => {
          clearTimeout(timeout);
          func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
      };
    },

    // Throttle function
    throttle: (func, limit) => {
      let inThrottle;
      return function (...args) {
        if (!inThrottle) {
          func.apply(this, args);
          inThrottle = true;
          setTimeout(() => (inThrottle = false), limit);
        }
      };
    },

    // Format time (ms to MM:SS)
    formatTime: (ms) => {
      const totalSeconds = Math.floor(ms / 1000);
      const minutes = Math.floor(totalSeconds / 60);
      const seconds = totalSeconds % 60;
      return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    },

    // Local storage helpers
    storage: {
      set: (key, value) => {
        try {
          localStorage.setItem(key, JSON.stringify(value));
        } catch (e) {
          console.warn("Storage write failed:", e);
        }
      },
      get: (key, defaultValue = null) => {
        try {
          const item = localStorage.getItem(key);
          return item ? JSON.parse(item) : defaultValue;
        } catch (e) {
          console.warn("Storage read failed:", e);
          return defaultValue;
        }
      },
      remove: (key) => {
        try {
          localStorage.removeItem(key);
        } catch (e) {
          console.warn("Storage remove failed:", e);
        }
      },
    },

    // Request animation frame helper
    requestFrame: (callback) => {
      if (typeof requestAnimationFrame !== "undefined") {
        return requestAnimationFrame(callback);
      }
      return setTimeout(callback, 1000 / 60);
    },

    // Cancel animation frame helper
    cancelFrame: (id) => {
      if (typeof cancelAnimationFrame !== "undefined") {
        cancelAnimationFrame(id);
      } else {
        clearTimeout(id);
      }
    },
  };

  global.Utils = Utils;
})(window);
