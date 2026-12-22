/**
 * Canvas 2D Renderer for Beacon Prism.
 * Handles responsive scaling, ocean ambience, light rays, and coastal entities.
 */
class BeaconRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.particles = this._createParticles(28);
  }

  _createParticles(count) {
    const list = [];
    for (let i = 0; i < count; i++) {
      list.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.8 + Math.random() * 1.6,
        speed: 0.004 + Math.random() * 0.008,
        alpha: 0.12 + Math.random() * 0.25,
      });
    }
    return list;
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(320, rect.width);
    this.height = Math.max(240, rect.height);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  toPx(normX, normY) {
    const padX = this.width * 0.05;
    const padY = this.height * 0.06;
    const usableW = this.width - padX * 2;
    const usableH = this.height - padY * 2;
    return {
      x: padX + normX * usableW,
      y: padY + normY * usableH,
    };
  }

  minDim() {
    return Math.min(this.width, this.height);
  }

  render(state, timeSec) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    this._drawOcean(ctx, timeSec);
    this._drawCoastalEnvironment(ctx, state, timeSec);
    this._drawScrewPump(ctx, state.screw, timeSec);
    this._drawBeams(ctx, state.beams, timeSec);
    this._drawShoals(ctx, state.shoals, timeSec);
    this._drawFogZones(ctx, state.fogZones, timeSec);
    this._drawAnchors(ctx, state.anchors, state.hoverIndex, timeSec);
    this._drawBuoys(ctx, state.buoys, timeSec);
    this._drawLighthouse(ctx, state.lighthouse, timeSec);
    this._drawWind(ctx, state.wind, timeSec);
  }

  _drawOcean(ctx, timeSec) {
    const grad = ctx.createRadialGradient(
      this.width * 0.5,
      this.height * 0.35,
      20,
      this.width * 0.5,
      this.height * 0.5,
      Math.max(this.width, this.height) * 0.75
    );
    grad.addColorStop(0, "#102843");
    grad.addColorStop(1, "#06111e");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle animated wave contours
    ctx.save();
    ctx.strokeStyle = "rgba(100, 223, 223, 0.045)";
    ctx.lineWidth = 1;
    const rows = 8;
    for (let r = 1; r < rows; r++) {
      const baseY = (this.height / rows) * r;
      ctx.beginPath();
      for (let x = 0; x <= this.width; x += 24) {
        const y = baseY + Math.sin(x * 0.012 + timeSec * 0.9 + r) * 5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Floating sea-mist particles
    ctx.save();
    for (const p of this.particles) {
      const px = ((p.x + timeSec * p.speed) % 1) * this.width;
      const py = p.y * this.height;
      ctx.fillStyle = `rgba(180, 225, 255, ${p.alpha})`;
      ctx.beginPath();
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawFogZones(ctx, fogZones, timeSec) {
    if (!fogZones || fogZones.length === 0) return;
    ctx.save();
    for (const fog of fogZones) {
      const driftX = Math.sin(timeSec * fog.speed + fog.phase) * 0.04;
      const pos = this.toPx(fog.x + driftX, fog.y);
      const rx = fog.rx * this.width;
      const ry = fog.ry * this.height;

      const grad = ctx.createRadialGradient(pos.x, pos.y, rx * 0.1, pos.x, pos.y, rx);
      if (fog.activeHit) {
        grad.addColorStop(0, "rgba(255, 138, 101, 0.28)");
        grad.addColorStop(0.6, "rgba(255, 138, 101, 0.12)");
        grad.addColorStop(1, "rgba(255, 138, 101, 0)");
      } else {
        grad.addColorStop(0, "rgba(165, 205, 230, 0.2)");
        grad.addColorStop(0.6, "rgba(120, 170, 205, 0.1)");
        grad.addColorStop(1, "rgba(120, 170, 205, 0)");
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle refraction band inside fog
      ctx.strokeStyle = fog.activeHit ? "rgba(255, 171, 145, 0.4)" : "rgba(180, 225, 255, 0.18)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, rx * 0.65, ry * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawScrewPump(ctx, screw, timeSec) {
    if (!screw) return;
    const x = this.width * 0.11;
    const yTop = this.height * 0.22;
    const yBot = this.height * 0.78;
    const tubeW = Math.max(20, this.minDim() * 0.036);
    const len = yBot - yTop;

    ctx.save();

    // Outer glass/slate pump housing
    const isActive = screw.dragging || Math.abs(screw.velocity) > 0.25;
    ctx.fillStyle = "rgba(12, 26, 44, 0.85)";
    ctx.strokeStyle = isActive
      ? "#ffd166"
      : screw.hovered
        ? "rgba(100, 223, 223, 0.75)"
        : "rgba(148, 197, 232, 0.32)";
    ctx.lineWidth = isActive || screw.hovered ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.roundRect(x - tubeW * 0.5, yTop, tubeW, len, tubeW * 0.45);
    ctx.fill();
    ctx.stroke();

    // Rising water parcels inside the screw
    if (screw.parcels) {
      for (const parcel of screw.parcels) {
        const py = yBot - parcel.progress * len;
        const px = x + Math.sin(parcel.progress * Math.PI * 6 - screw.angle) * (tubeW * 0.14);
        ctx.fillStyle = "rgba(100, 223, 223, 0.85)";
        ctx.beginPath();
        ctx.arc(px, py, parcel.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(224, 251, 252, 0.75)";
        ctx.beginPath();
        ctx.arc(px - 1.5, py - 1.5, parcel.radius * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Collection splash animations at Upper Cistern
    if (screw.splashes) {
      for (const sp of screw.splashes) {
        const t = sp.age / sp.maxAge;
        ctx.strokeStyle = `rgba(100, 223, 223, ${(1 - t) * 0.8})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, yTop, tubeW * 0.45 + t * 20, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Rotating helical screw blades
    ctx.strokeStyle = "rgba(224, 235, 245, 0.65)";
    ctx.lineWidth = 2;
    const turns = 7;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const py = yTop + t * len;
      const px = x + Math.sin(t * Math.PI * 2 * turns - screw.angle) * (tubeW * 0.36);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Two connected nodes (Upper Cistern & Lower Reservoir)
    [yTop, yBot].forEach((ny, idx) => {
      ctx.fillStyle = "#1b344d";
      ctx.strokeStyle = idx === 0 ? "#ffd166" : "#64dfdf";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, ny, tubeW * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = idx === 0 ? "#ffd166" : "#64dfdf";
      ctx.beginPath();
      ctx.arc(x, ny, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }

  _drawCoastalEnvironment(ctx, state, timeSec) {
    const w = this.width;
    const h = this.height;
    ctx.save();

    // Distant headland silhouette along top horizon
    ctx.fillStyle = "rgba(8, 20, 36, 0.72)";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h * 0.09);
    ctx.quadraticCurveTo(w * 0.75, h * 0.05, w * 0.5, h * 0.085);
    ctx.quadraticCurveTo(w * 0.22, h * 0.12, 0, h * 0.07);
    ctx.closePath();
    ctx.fill();

    // Water channels connecting upper cistern and lower reservoir
    ctx.strokeStyle = "rgba(45, 105, 145, 0.28)";
    ctx.lineWidth = Math.max(10, this.minDim() * 0.022);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(w * 0.12, h * 0.22);
    ctx.lineTo(w * 0.28, h * 0.22);
    ctx.lineTo(w * 0.28, h * 0.78);
    ctx.lineTo(w * 0.14, h * 0.78);
    ctx.stroke();

    // Subtle animated water flow highlight inside channels
    ctx.strokeStyle = "rgba(100, 223, 223, 0.14)";
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 16]);
    ctx.lineDashOffset = -timeSec * 18;
    ctx.stroke();
    ctx.setLineDash([]);

    // Coastal stone platforms under lighthouse & anchor zones
    const lh = this.toPx(state.lighthouse.x, state.lighthouse.y);
    ctx.fillStyle = "rgba(22, 42, 64, 0.85)";
    ctx.strokeStyle = "rgba(148, 197, 232, 0.18)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(lh.x - 36, lh.y - 32, 72, 64, 14);
    ctx.fill();
    ctx.stroke();

    // Additional level-specific coastal platforms
    if (state.extraPlatforms) {
      for (const plat of state.extraPlatforms) {
        const p = this.toPx(plat.x, plat.y);
        const pw = plat.w * w;
        const ph = plat.h * h;
        ctx.fillStyle = "rgba(20, 38, 58, 0.82)";
        ctx.strokeStyle = "rgba(148, 197, 232, 0.2)";
        ctx.beginPath();
        ctx.roundRect(p.x - pw * 0.5, p.y - ph * 0.5, pw, ph, 10);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Upper Cistern (top-left elevated basin)
    const ucX = w * 0.06;
    const ucY = h * 0.14;
    const ucW = Math.max(54, w * 0.085);
    const ucH = Math.max(36, h * 0.08);
    ctx.fillStyle = "rgba(18, 36, 56, 0.88)";
    ctx.strokeStyle = "rgba(100, 223, 223, 0.24)";
    ctx.beginPath();
    ctx.roundRect(ucX, ucY, ucW, ucH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = `rgba(100, 223, 223, ${0.18 + Math.sin(timeSec * 2) * 0.04})`;
    ctx.beginPath();
    ctx.roundRect(ucX + 5, ucY + 8, ucW - 10, ucH - 13, 5);
    ctx.fill();

    // Lower Reservoir (bottom-left basin)
    const lrX = w * 0.05;
    const lrY = h * 0.74;
    const lrW = Math.max(76, w * 0.12);
    const lrH = Math.max(44, h * 0.1);
    ctx.fillStyle = "rgba(15, 32, 50, 0.9)";
    ctx.strokeStyle = "rgba(100, 223, 223, 0.22)";
    ctx.beginPath();
    ctx.roundRect(lrX, lrY, lrW, lrH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = `rgba(72, 169, 197, ${0.2 + Math.cos(timeSec * 1.6) * 0.04})`;
    ctx.beginPath();
    ctx.roundRect(lrX + 6, lrY + 10, lrW - 12, lrH - 16, 6);
    ctx.fill();

    ctx.restore();
  }

  _drawFogZones(ctx, fogZones, timeSec) {
    if (!fogZones || fogZones.length === 0) return;
    ctx.save();
    for (const fog of fogZones) {
      const driftX = Math.sin(timeSec * fog.speed + fog.phase) * 0.04;
      const pos = this.toPx(fog.x + driftX, fog.y);
      const rx = fog.rx * this.width;
      const ry = fog.ry * this.height;

      const grad = ctx.createRadialGradient(pos.x, pos.y, rx * 0.1, pos.x, pos.y, rx);
      if (fog.activeHit) {
        grad.addColorStop(0, "rgba(255, 138, 101, 0.28)");
        grad.addColorStop(0.6, "rgba(255, 138, 101, 0.12)");
        grad.addColorStop(1, "rgba(255, 138, 101, 0)");
      } else {
        grad.addColorStop(0, "rgba(165, 205, 230, 0.2)");
        grad.addColorStop(0.6, "rgba(120, 170, 205, 0.1)");
        grad.addColorStop(1, "rgba(120, 170, 205, 0)");
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle refraction band inside fog
      ctx.strokeStyle = fog.activeHit ? "rgba(255, 171, 145, 0.4)" : "rgba(180, 225, 255, 0.18)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, rx * 0.65, ry * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawScrewPump(ctx, screw, timeSec) {
    if (!screw) return;
    const x = this.width * 0.11;
    const yTop = this.height * 0.22;
    const yBot = this.height * 0.78;
    const tubeW = Math.max(20, this.minDim() * 0.036);
    const len = yBot - yTop;

    ctx.save();

    // Outer glass/slate pump housing
    const isActive = screw.dragging || Math.abs(screw.velocity) > 0.25;
    ctx.fillStyle = "rgba(12, 26, 44, 0.85)";
    ctx.strokeStyle = isActive
      ? "#ffd166"
      : screw.hovered
        ? "rgba(100, 223, 223, 0.75)"
        : "rgba(148, 197, 232, 0.32)";
    ctx.lineWidth = isActive || screw.hovered ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.roundRect(x - tubeW * 0.5, yTop, tubeW, len, tubeW * 0.45);
    ctx.fill();
    ctx.stroke();

    // Rising water parcels inside the screw
    if (screw.parcels) {
      for (const parcel of screw.parcels) {
        const py = yBot - parcel.progress * len;
        const px = x + Math.sin(parcel.progress * Math.PI * 6 - screw.angle) * (tubeW * 0.14);
        ctx.fillStyle = "rgba(100, 223, 223, 0.85)";
        ctx.beginPath();
        ctx.arc(px, py, parcel.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(224, 251, 252, 0.75)";
        ctx.beginPath();
        ctx.arc(px - 1.5, py - 1.5, parcel.radius * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Collection splash animations at Upper Cistern
    if (screw.splashes) {
      for (const sp of screw.splashes) {
        const t = sp.age / sp.maxAge;
        ctx.strokeStyle = `rgba(100, 223, 223, ${(1 - t) * 0.8})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, yTop, tubeW * 0.45 + t * 20, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Rotating helical screw blades
    ctx.strokeStyle = "rgba(224, 235, 245, 0.65)";
    ctx.lineWidth = 2;
    const turns = 7;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const py = yTop + t * len;
      const px = x + Math.sin(t * Math.PI * 2 * turns - screw.angle) * (tubeW * 0.36);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Two connected nodes (Upper Cistern & Lower Reservoir)
    [yTop, yBot].forEach((ny, idx) => {
      ctx.fillStyle = "#1b344d";
      ctx.strokeStyle = idx === 0 ? "#ffd166" : "#64dfdf";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, ny, tubeW * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = idx === 0 ? "#ffd166" : "#64dfdf";
      ctx.beginPath();
      ctx.arc(x, ny, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }

  _drawBeams(ctx, beams, timeSec) {
    if (!beams || beams.length === 0) return;

    ctx.save();
    ctx.lineCap = "round";

    for (const seg of beams) {
      const p1 = this.toPx(seg.x1, seg.y1);
      const p2 = this.toPx(seg.x2, seg.y2);

      // Outer warm glow
      ctx.strokeStyle = "rgba(255, 209, 102, 0.16)";
      ctx.lineWidth = 18 + Math.sin(timeSec * 3) * 1.5;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      // Mid beam
      ctx.strokeStyle = "rgba(255, 222, 130, 0.45)";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      // Crisp core
      ctx.strokeStyle = "#fff7d6";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawFogZones(ctx, fogZones, timeSec) {
    if (!fogZones || fogZones.length === 0) return;
    ctx.save();
    for (const fog of fogZones) {
      const driftX = Math.sin(timeSec * fog.speed + fog.phase) * 0.04;
      const pos = this.toPx(fog.x + driftX, fog.y);
      const rx = fog.rx * this.width;
      const ry = fog.ry * this.height;

      const grad = ctx.createRadialGradient(pos.x, pos.y, rx * 0.1, pos.x, pos.y, rx);
      if (fog.activeHit) {
        grad.addColorStop(0, "rgba(255, 138, 101, 0.28)");
        grad.addColorStop(0.6, "rgba(255, 138, 101, 0.12)");
        grad.addColorStop(1, "rgba(255, 138, 101, 0)");
      } else {
        grad.addColorStop(0, "rgba(165, 205, 230, 0.2)");
        grad.addColorStop(0.6, "rgba(120, 170, 205, 0.1)");
        grad.addColorStop(1, "rgba(120, 170, 205, 0)");
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle refraction band inside fog
      ctx.strokeStyle = fog.activeHit ? "rgba(255, 171, 145, 0.4)" : "rgba(180, 225, 255, 0.18)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, rx * 0.65, ry * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawScrewPump(ctx, screw, timeSec) {
    if (!screw) return;
    const x = this.width * 0.11;
    const yTop = this.height * 0.22;
    const yBot = this.height * 0.78;
    const tubeW = Math.max(20, this.minDim() * 0.036);
    const len = yBot - yTop;

    ctx.save();

    // Outer glass/slate pump housing
    const isActive = screw.dragging || Math.abs(screw.velocity) > 0.25;
    ctx.fillStyle = "rgba(12, 26, 44, 0.85)";
    ctx.strokeStyle = isActive
      ? "#ffd166"
      : screw.hovered
        ? "rgba(100, 223, 223, 0.75)"
        : "rgba(148, 197, 232, 0.32)";
    ctx.lineWidth = isActive || screw.hovered ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.roundRect(x - tubeW * 0.5, yTop, tubeW, len, tubeW * 0.45);
    ctx.fill();
    ctx.stroke();

    // Rising water parcels inside the screw
    if (screw.parcels) {
      for (const parcel of screw.parcels) {
        const py = yBot - parcel.progress * len;
        const px = x + Math.sin(parcel.progress * Math.PI * 6 - screw.angle) * (tubeW * 0.14);
        ctx.fillStyle = "rgba(100, 223, 223, 0.85)";
        ctx.beginPath();
        ctx.arc(px, py, parcel.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(224, 251, 252, 0.75)";
        ctx.beginPath();
        ctx.arc(px - 1.5, py - 1.5, parcel.radius * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Collection splash animations at Upper Cistern
    if (screw.splashes) {
      for (const sp of screw.splashes) {
        const t = sp.age / sp.maxAge;
        ctx.strokeStyle = `rgba(100, 223, 223, ${(1 - t) * 0.8})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, yTop, tubeW * 0.45 + t * 20, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Rotating helical screw blades
    ctx.strokeStyle = "rgba(224, 235, 245, 0.65)";
    ctx.lineWidth = 2;
    const turns = 7;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const py = yTop + t * len;
      const px = x + Math.sin(t * Math.PI * 2 * turns - screw.angle) * (tubeW * 0.36);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Two connected nodes (Upper Cistern & Lower Reservoir)
    [yTop, yBot].forEach((ny, idx) => {
      ctx.fillStyle = "#1b344d";
      ctx.strokeStyle = idx === 0 ? "#ffd166" : "#64dfdf";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, ny, tubeW * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = idx === 0 ? "#ffd166" : "#64dfdf";
      ctx.beginPath();
      ctx.arc(x, ny, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }

  _drawShoals(ctx, shoals, timeSec) {
    const scale = this.minDim();
    for (const shoal of shoals) {
      const pos = this.toPx(shoal.x, shoal.y);
      const r = shoal.r * scale;

      ctx.save();
      // Foam ring
      ctx.strokeStyle = `rgba(148, 197, 232, ${0.14 + Math.sin(timeSec * 1.8) * 0.04})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r + 6 + Math.sin(timeSec * 1.8) * 2, 0, Math.PI * 2);
      ctx.stroke();

      // Rock body
      const rockGrad = ctx.createRadialGradient(pos.x - r * 0.25, pos.y - r * 0.25, r * 0.1, pos.x, pos.y, r);
      rockGrad.addColorStop(0, "#415a77");
      rockGrad.addColorStop(1, "#1b263b");
      ctx.fillStyle = rockGrad;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(180, 210, 235, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawAnchors(ctx, anchors, hoverIndex, timeSec) {
    const radius = Math.max(15, this.minDim() * 0.028);

    anchors.forEach((anchor, idx) => {
      const pos = this.toPx(anchor.x, anchor.y);
      const isHovered = idx === hoverIndex;

      ctx.save();
      if (!anchor.hasPrism) {
        // Empty anchor node
        ctx.strokeStyle = isHovered ? "rgba(100, 223, 223, 0.9)" : "rgba(100, 223, 223, 0.35)";
        ctx.lineWidth = isHovered ? 2.2 : 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = isHovered ? "rgba(100, 223, 223, 0.22)" : "rgba(100, 223, 223, 0.07)";
        ctx.fill();

        ctx.fillStyle = isHovered ? "#64dfdf" : "rgba(100, 223, 223, 0.5)";
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Placed Prism Relay
        const rad = (anchor.angleDeg * Math.PI) / 180;

        // Subtle selection halo
        if (isHovered || anchor.lit) {
          ctx.strokeStyle = anchor.lit ? "rgba(255, 209, 102, 0.45)" : "rgba(100, 223, 223, 0.55)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, radius + 4, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Crystal diamond
        ctx.translate(pos.x, pos.y);
        ctx.rotate(rad);

        ctx.fillStyle = anchor.lit ? "rgba(255, 232, 163, 0.92)" : "rgba(100, 223, 223, 0.82)";
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5;

        ctx.beginPath();
        ctx.moveTo(radius * 0.95, 0);
        ctx.lineTo(0, radius * 0.65);
        ctx.lineTo(-radius * 0.75, 0);
        ctx.lineTo(0, -radius * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Aim direction pip
        ctx.fillStyle = "#0b192c";
        ctx.beginPath();
        ctx.arc(radius * 0.42, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  _drawBuoys(ctx, buoys, timeSec) {
    const r = Math.max(13, this.minDim() * 0.024);

    for (const buoy of buoys) {
      const pos = this.toPx(buoy.x, buoy.y);
      ctx.save();

      if (buoy.lit) {
        const pulse = (timeSec * 1.4) % 1;
        ctx.strokeStyle = `rgba(100, 223, 223, ${(1 - pulse) * 0.65})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r + pulse * 18, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = buoy.lit ? "#64dfdf" : "#1b344d";
      ctx.strokeStyle = buoy.lit ? "#e0fbfc" : "rgba(148, 197, 232, 0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner beacon core
      ctx.fillStyle = buoy.lit ? "#fff7d6" : "#415a77";
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r * 0.42, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  _drawLighthouse(ctx, lighthouse, timeSec) {
    const pos = this.toPx(lighthouse.x, lighthouse.y);
    const r = Math.max(18, this.minDim() * 0.032);

    ctx.save();
    // Warm lighthouse aura
    const aura = ctx.createRadialGradient(pos.x, pos.y, 4, pos.x, pos.y, r * 2.4);
    aura.addColorStop(0, "rgba(255, 209, 102, 0.45)");
    aura.addColorStop(1, "rgba(255, 209, 102, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r * 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Base tower ring
    ctx.fillStyle = "#e0e9f2";
    ctx.strokeStyle = "#2b3d4f";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Lantern core
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r * 0.52 + Math.sin(timeSec * 4) * 0.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawFogZones(ctx, fogZones, timeSec) {
    if (!fogZones || fogZones.length === 0) return;
    ctx.save();
    for (const fog of fogZones) {
      const driftX = Math.sin(timeSec * fog.speed + fog.phase) * 0.04;
      const pos = this.toPx(fog.x + driftX, fog.y);
      const rx = fog.rx * this.width;
      const ry = fog.ry * this.height;

      const grad = ctx.createRadialGradient(pos.x, pos.y, rx * 0.1, pos.x, pos.y, rx);
      if (fog.activeHit) {
        grad.addColorStop(0, "rgba(255, 138, 101, 0.28)");
        grad.addColorStop(0.6, "rgba(255, 138, 101, 0.12)");
        grad.addColorStop(1, "rgba(255, 138, 101, 0)");
      } else {
        grad.addColorStop(0, "rgba(165, 205, 230, 0.2)");
        grad.addColorStop(0.6, "rgba(120, 170, 205, 0.1)");
        grad.addColorStop(1, "rgba(120, 170, 205, 0)");
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle refraction band inside fog
      ctx.strokeStyle = fog.activeHit ? "rgba(255, 171, 145, 0.4)" : "rgba(180, 225, 255, 0.18)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, rx * 0.65, ry * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawScrewPump(ctx, screw, timeSec) {
    if (!screw) return;
    const x = this.width * 0.11;
    const yTop = this.height * 0.22;
    const yBot = this.height * 0.78;
    const tubeW = Math.max(20, this.minDim() * 0.036);
    const len = yBot - yTop;

    ctx.save();

    // Outer glass/slate pump housing
    const isActive = screw.dragging || Math.abs(screw.velocity) > 0.25;
    ctx.fillStyle = "rgba(12, 26, 44, 0.85)";
    ctx.strokeStyle = isActive
      ? "#ffd166"
      : screw.hovered
        ? "rgba(100, 223, 223, 0.75)"
        : "rgba(148, 197, 232, 0.32)";
    ctx.lineWidth = isActive || screw.hovered ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.roundRect(x - tubeW * 0.5, yTop, tubeW, len, tubeW * 0.45);
    ctx.fill();
    ctx.stroke();

    // Rising water parcels inside the screw
    if (screw.parcels) {
      for (const parcel of screw.parcels) {
        const py = yBot - parcel.progress * len;
        const px = x + Math.sin(parcel.progress * Math.PI * 6 - screw.angle) * (tubeW * 0.14);
        ctx.fillStyle = "rgba(100, 223, 223, 0.85)";
        ctx.beginPath();
        ctx.arc(px, py, parcel.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(224, 251, 252, 0.75)";
        ctx.beginPath();
        ctx.arc(px - 1.5, py - 1.5, parcel.radius * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Collection splash animations at Upper Cistern
    if (screw.splashes) {
      for (const sp of screw.splashes) {
        const t = sp.age / sp.maxAge;
        ctx.strokeStyle = `rgba(100, 223, 223, ${(1 - t) * 0.8})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, yTop, tubeW * 0.45 + t * 20, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Rotating helical screw blades
    ctx.strokeStyle = "rgba(224, 235, 245, 0.65)";
    ctx.lineWidth = 2;
    const turns = 7;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const py = yTop + t * len;
      const px = x + Math.sin(t * Math.PI * 2 * turns - screw.angle) * (tubeW * 0.36);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Two connected nodes (Upper Cistern & Lower Reservoir)
    [yTop, yBot].forEach((ny, idx) => {
      ctx.fillStyle = "#1b344d";
      ctx.strokeStyle = idx === 0 ? "#ffd166" : "#64dfdf";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, ny, tubeW * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = idx === 0 ? "#ffd166" : "#64dfdf";
      ctx.beginPath();
      ctx.arc(x, ny, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }

  _drawWind(ctx, wind, timeSec) {
    if (!wind || !wind.enabled || wind.phase === "calm") return;
    ctx.save();

    // Wind direction indicator badge (top-right)
    const bx = this.width - 148;
    const by = 18;
    const isWarn = wind.phase === "warning";
    ctx.fillStyle = isWarn ? "rgba(255, 209, 102, 0.18)" : "rgba(100, 223, 223, 0.18)";
    ctx.strokeStyle = isWarn ? "rgba(255, 209, 102, 0.65)" : "rgba(100, 223, 223, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, 130, 28, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isWarn ? "#ffd166" : "#e0fbfc";
    ctx.font = "600 12px Inter, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const arrow = wind.dir > 0 ? "→" : "←";
    ctx.fillText(isWarn ? `⚠ Gust Soon ${arrow}` : `💨 Wind Gust ${arrow}`, bx + 65, by + 14);

    // Sweeping wind streak particles during active gust
    if (wind.phase === "gust") {
      ctx.strokeStyle = "rgba(224, 251, 252, 0.22)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 10; i++) {
        const y = ((i * 0.09 + 0.12) % 0.85) * this.height;
        const speed = 420 * wind.dir;
        const x = (((timeSec * speed + i * 190) % (this.width + 200)) + this.width + 200) % (this.width + 200) - 100;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 75 * wind.dir, y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

window.BeaconRenderer = BeaconRenderer;
