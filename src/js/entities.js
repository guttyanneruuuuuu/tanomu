/* ===== BRAIN JUICE SURGE — entities.js ===== */
(function (global) {
  "use strict";

  // ===== Player Entity =====
  class Player {
    constructor(x, y, isP2 = false) {
      this.id = Utils.generateId();
      this.x = x;
      this.y = y;
      this.isP2 = isP2;

      // Physics
      this.vx = 0;
      this.vy = 0;
      this.speed = 3;
      this.radius = 12;

      // Health & State
      this.hp = 100;
      this.maxHp = 100;
      this.gravityGauge = 0;
      this.maxGravityGauge = 100;

      // Suck system
      this.suckedObjects = [];
      this.maxSuck = 20;
      this.suckRadius = 80;
      this.suckAngle = 0;

      // Blackout
      this.blackoutReady = false;
      this.blackoutCooldown = 0;

      // Combo
      this.comboCount = 0;
      this.comboTimer = 0;

      // Animation
      this.damageFlash = 0;
      this.shieldRotation = 0;
    }

    update(input, width, height) {
      // Movement
      const moveSpeed = this.speed * (1 - this.suckedObjects.length * 0.03);
      this.vx = input.moveX * moveSpeed;
      this.vy = input.moveY * moveSpeed;

      this.x += this.vx;
      this.y += this.vy;

      // Boundary
      this.x = Utils.clamp(this.x, this.radius, width - this.radius);
      this.y = Utils.clamp(this.y, this.radius, height - this.radius);

      // Update suck angle
      if (input.sucking) {
        this.suckAngle = input.suckAngle;
      }

      // Rotate shield
      this.shieldRotation += 0.05;

      // Damage flash
      if (this.damageFlash > 0) this.damageFlash--;

      // Combo timer
      if (this.comboTimer > 0) {
        this.comboTimer--;
      } else {
        this.comboCount = 0;
      }

      // Blackout cooldown
      if (this.blackoutCooldown > 0) {
        this.blackoutCooldown--;
      }

      // Gravity gauge
      this.blackoutReady = this.gravityGauge >= this.maxGravityGauge;
    }

    takeDamage(amount) {\n      this.hp -= amount;\n      this.gravityGauge += amount * 0.5;\n      this.gravityGauge = Math.min(this.gravityGauge, this.maxGravityGauge);\n      this.damageFlash = 10;\n      Sfx.hit();\n    }\n\n    addCombo() {\n      this.comboCount++;\n      this.comboTimer = 120; // 2 seconds at 60fps\n      if (this.comboCount % 3 === 0) {\n        Sfx.combo();\n      }\n    }\n\n    triggerBlackout() {\n      if (this.gravityGauge >= this.maxGravityGauge && this.blackoutCooldown === 0) {\n        this.gravityGauge = 0;\n        this.blackoutCooldown = 180; // 3 seconds cooldown\n        Sfx.blackout();\n        return true;\n      }\n      return false;\n    }\n\n    draw(ctx) {\n      // Damage flash\n      if (this.damageFlash > 0) {\n        ctx.fillStyle = `rgba(255, 100, 100, ${this.damageFlash / 10 * 0.5})`;\n        ctx.beginPath();\n        ctx.arc(this.x, this.y, this.radius + 5, 0, Math.PI * 2);\n        ctx.fill();\n      }\n\n      // Main body\n      ctx.fillStyle = \"#00d4ff\";\n      ctx.beginPath();\n      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);\n      ctx.fill();\n\n      // Shield (if sucking)\n      if (this.suckedObjects.length > 0) {\n        ctx.strokeStyle = `rgba(0, 212, 255, ${0.3 + this.suckedObjects.length * 0.05})`;\n        ctx.lineWidth = 2;\n        ctx.beginPath();\n        ctx.arc(this.x, this.y, this.radius + 20 + this.suckedObjects.length * 2, 0, Math.PI * 2);\n        ctx.stroke();\n      }\n\n      // Gravity gauge indicator\n      const gaugePercent = this.gravityGauge / this.maxGravityGauge;\n      if (gaugePercent > 0) {\n        ctx.fillStyle = `rgba(255, 0, 110, ${gaugePercent * 0.8})`;\n        ctx.beginPath();\n        ctx.arc(this.x, this.y, this.radius + 8, 0, Math.PI * 2 * gaugePercent);\n        ctx.lineTo(this.x, this.y);\n        ctx.fill();\n      }\n    }\n  }\n\n  // ===== Projectile Entity =====\n  class Projectile {\n    constructor(x, y, vx, vy, type = \"debris\", owner = null) {\n      this.id = Utils.generateId();\n      this.x = x;\n      this.y = y;\n      this.vx = vx;\n      this.vy = vy;\n      this.type = type; // \"debris\", \"core\", \"enemy\"\n      this.owner = owner;\n      this.radius = type === \"core\" ? 8 : type === \"enemy\" ? 10 : 5;\n      this.life = 600; // 10 seconds at 60fps\n      this.bounces = 0;\n      this.maxBounces = 3;\n      this.enhanced = false;\n      this.attribute = null; // \"fire\", \"ice\", \"thunder\"\n    }\n\n    update(width, height) {\n      this.x += this.vx;\n      this.y += this.vy;\n      this.life--;\n\n      // Gravity\n      this.vy += 0.1;\n\n      // Boundary bounce\n      if (this.x - this.radius < 0 || this.x + this.radius > width) {\n        this.vx *= -0.8;\n        this.x = Utils.clamp(this.x, this.radius, width - this.radius);\n        this.bounces++;\n      }\n      if (this.y - this.radius < 0 || this.y + this.radius > height) {\n        this.vy *= -0.8;\n        this.y = Utils.clamp(this.y, this.radius, height - this.radius);\n        this.bounces++;\n      }\n    }\n\n    draw(ctx) {\n      // Color based on type\n      if (this.type === \"core\") {\n        if (this.attribute === \"fire\") {\n          ctx.fillStyle = \"#ff6b00\";\n        } else if (this.attribute === \"ice\") {\n          ctx.fillStyle = \"#00d4ff\";\n        } else if (this.attribute === \"thunder\") {\n          ctx.fillStyle = \"#ffff00\";\n        } else {\n          ctx.fillStyle = \"#ff006e\";\n        }\n      } else if (this.type === \"enemy\") {\n        ctx.fillStyle = \"#ff0055\";\n      } else {\n        ctx.fillStyle = this.enhanced ? \"#ffff00\" : \"#a0a0ff\";\n      }\n\n      ctx.beginPath();\n      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);\n      ctx.fill();\n\n      // Enhanced glow\n      if (this.enhanced) {\n        ctx.strokeStyle = \"rgba(255, 255, 0, 0.5)\";\n        ctx.lineWidth = 2;\n        ctx.beginPath();\n        ctx.arc(this.x, this.y, this.radius + 3, 0, Math.PI * 2);\n        ctx.stroke();\n      }\n    }\n  }\n\n  // ===== Debris Entity =====\n  class Debris {\n    constructor(x, y) {\n      this.id = Utils.generateId();\n      this.x = x;\n      this.y = y;\n      this.vx = Utils.random(-1, 1);\n      this.vy = Utils.random(-2, 0);\n      this.radius = Utils.random(3, 6);\n      this.rotation = Utils.random(0, Math.PI * 2);\n      this.rotationSpeed = Utils.random(-0.1, 0.1);\n      this.life = 300;\n    }\n\n    update() {\n      this.x += this.vx;\n      this.y += this.vy;\n      this.vy += 0.15; // Gravity\n      this.rotation += this.rotationSpeed;\n      this.life--;\n    }\n\n    draw(ctx) {\n      ctx.save();\n      ctx.translate(this.x, this.y);\n      ctx.rotate(this.rotation);\n\n      const alpha = Math.max(0, this.life / 300);\n      ctx.fillStyle = `rgba(160, 160, 255, ${alpha * 0.7})`;\n      ctx.fillRect(-this.radius / 2, -this.radius / 2, this.radius, this.radius);\n\n      ctx.restore();\n    }\n  }\n\n  // ===== Particle Effect =====\n  class Particle {\n    constructor(x, y, vx, vy, color, life) {\n      this.x = x;\n      this.y = y;\n      this.vx = vx;\n      this.vy = vy;\n      this.color = color;\n      this.life = life;\n      this.maxLife = life;\n      this.size = Utils.random(2, 5);\n    }\n\n    update() {\n      this.x += this.vx;\n      this.y += this.vy;\n      this.vy += 0.1; // Gravity\n      this.life--;\n    }\n\n    draw(ctx) {\n      const alpha = this.life / this.maxLife;\n      ctx.fillStyle = this.color.replace(\")\", `, ${alpha})`).replace(\"rgb\", \"rgba\");\n      ctx.beginPath();\n      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);\n      ctx.fill();\n    }\n  }\n\n  global.Player = Player;\n  global.Projectile = Projectile;\n  global.Debris = Debris;\n  global.Particle = Particle;\n})(window);\n
