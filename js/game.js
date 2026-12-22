/**
 * Core game state, raycasting physics, input handling, and main loop for Beacon Prism.
 */
(() => {
  const canvas = document.getElementById("game-canvas");
  const renderer = new window.BeaconRenderer(canvas);

  const ui = {
    levelLabel: document.getElementById("level-label"),
    statBuoys: document.getElementById("stat-buoys"),
    statProgress: document.getElementById("stat-progress"),
    statPrisms: document.getElementById("stat-prisms"),
    statTimer: document.getElementById("stat-timer"),
    overlayMenu: document.getElementById("overlay-menu"),
    overlayWin: document.getElementById("overlay-win"),
    winTitle: document.getElementById("win-title"),
    winStars: document.getElementById("win-stars"),
    winStats: document.getElementById("win-stats"),
    btnPause: document.getElementById("btn-pause"),
    btnReset: document.getElementById("btn-reset"),
    btnLevelSelect: document.getElementById("btn-level-select"),
    btnReplay: document.getElementById("btn-replay"),
    btnNext: document.getElementById("btn-next"),
    btnPlay: document.getElementById("btn-play"),
    btnOpenLevels: document.getElementById("btn-open-levels"),
    btnOpenHowto: document.getElementById("btn-open-howto"),
    menuViews: {
      home: document.getElementById("menu-view-home"),
      levels: document.getElementById("menu-view-levels"),
      howto: document.getElementById("menu-view-howto"),
    },
  };

  function showMenuView(viewName) {
    Object.entries(ui.menuViews).forEach(([key, el]) => {
      if (el) el.classList.toggle("hidden", key !== viewName);
    });
  }

  const state = {
    levelIndex: 0,
    moves: 0,
    prismsLeft: 0,
    lighthouse: null,
    shoals: [],
    buoys: [],
    anchors: [],
    beams: [],
    hoverIndex: -1,
    won: false,
    paused: false,
    elapsedSec: 0,
  };

  function formatTime(sec) {
    const s = Math.floor(sec);
    const mins = String(Math.floor(s / 60)).padStart(2, "0");
    const secs = String(s % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  }

  function loadLevel(index) {
    const def = window.BEACON_LEVELS[index];
    if (!def) return;

    state.levelIndex = index;
    state.moves = 0;
    state.prismsLeft = def.prismBudget;
    state.lighthouse = { ...def.lighthouse };
    state.shoals = def.shoals.map((s) => ({ ...s }));
    state.buoys = def.buoys.map((b) => ({ ...b, lit: false }));
    state.anchors = def.anchors.map((a) => ({ ...a, lit: false }));
    state.beams = [];
    state.hoverIndex = -1;
    state.won = false;
    state.paused = false;
    state.elapsedSec = 0;
    ui.btnPause.textContent = "⏸ Pause";

    ui.levelLabel.textContent = `Level ${def.id} · ${def.name}`;
    ui.overlayMenu.classList.add("hidden");
    ui.overlayWin.classList.add("hidden");

    recomputeBeams();
    updateHUD();
  }

  function updateHUD() {
    const litCount = state.buoys.filter((b) => b.lit).length;
    const total = state.buoys.length || 1;
    ui.statBuoys.textContent = `${litCount} / ${state.buoys.length}`;
    ui.statProgress.style.width = `${Math.round((litCount / total) * 100)}%`;
    ui.statPrisms.textContent = `${state.prismsLeft}`;
    ui.statTimer.textContent = formatTime(state.elapsedSec);
  }

  /**
   * Ray-circle intersection in normalized coordinates.
   * Returns smallest positive t along ray (ox + dx*t, oy + dy*t), or null.
   */
  function intersectCircle(ox, oy, dx, dy, cx, cy, r) {
    const fx = ox - cx;
    const fy = oy - cy;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - r * r;
    const disc = b * b - 4 * c;
    if (disc < 0) return null;
    const sqrtDisc = Math.sqrt(disc);
    const t1 = (-b - sqrtDisc) / 2;
    const t2 = (-b + sqrtDisc) / 2;
    if (t1 > 0.005) return t1;
    if (t2 > 0.005) return t2;
    return null;
  }

  /**
   * Trace the lighthouse beam across prisms, shoals, and buoys.
   */
  function recomputeBeams() {
    state.beams = [];
    for (const b of state.buoys) b.lit = false;
    for (const a of state.anchors) a.lit = false;

    let ox = state.lighthouse.x;
    let oy = state.lighthouse.y;
    let angleRad = (state.lighthouse.angleDeg * Math.PI) / 180;

    const maxBounces = 8;
    const visitedAnchors = new Set();

    for (let bounce = 0; bounce < maxBounces; bounce++) {
      const dx = Math.cos(angleRad);
      const dy = Math.sin(angleRad);

      // Find nearest blocking shoal
      let minT = 2.0; // beyond board bounds
      for (const shoal of state.shoals) {
        const t = intersectCircle(ox, oy, dx, dy, shoal.x, shoal.y, shoal.r);
        if (t !== null && t < minT) {
          minT = t;
        }
      }

      // Find nearest active prism anchor
      let hitAnchorIndex = -1;
      state.anchors.forEach((anchor, idx) => {
        if (!anchor.hasPrism || visitedAnchors.has(idx)) return;
        const t = intersectCircle(ox, oy, dx, dy, anchor.x, anchor.y, 0.032);
        if (t !== null && t < minT) {
          minT = t;
          hitAnchorIndex = idx;
        }
      });

      const endX = ox + dx * minT;
      const endY = oy + dy * minT;
      state.beams.push({ x1: ox, y1: oy, x2: endX, y2: endY });

      // Illuminate any buoys along this segment
      for (const buoy of state.buoys) {
        const t = intersectCircle(ox, oy, dx, dy, buoy.x, buoy.y, 0.032);
        if (t !== null && t <= minT + 0.002) {
          buoy.lit = true;
        }
      }

      if (hitAnchorIndex === -1) break;

      visitedAnchors.add(hitAnchorIndex);
      const hitAnchor = state.anchors[hitAnchorIndex];
      hitAnchor.lit = true;
      ox = hitAnchor.x;
      oy = hitAnchor.y;
      angleRad = (hitAnchor.angleDeg * Math.PI) / 180;
    }

    checkWin();
  }

  function checkWin() {
    if (state.won) return;
    if (state.buoys.length > 0 && state.buoys.every((b) => b.lit)) {
      state.won = true;
      const def = window.BEACON_LEVELS[state.levelIndex];
      const stars = state.moves <= def.parMoves ? "★★★" : state.moves <= def.parMoves + 3 ? "★★☆" : "★☆☆";
      const hasNext = state.levelIndex < window.BEACON_LEVELS.length - 1;

      ui.winTitle.textContent = hasNext ? `Level ${def.id} Complete` : "All Harbors Illuminated!";
      ui.winStars.textContent = stars;
      ui.winStats.textContent = `Completed in ${state.moves} moves (Par ${def.parMoves}).`;
      ui.btnNext.style.display = hasNext ? "inline-block" : "none";

      setTimeout(() => {
        ui.overlayWin.classList.remove("hidden");
      }, 320);
    }
  }

  function getPointerAnchorIndex(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const hitRadius = Math.max(22, renderer.minDim() * 0.042);

    let bestIdx = -1;
    let bestDist = hitRadius;
    state.anchors.forEach((anchor, idx) => {
      const aPos = renderer.toPx(anchor.x, anchor.y);
      const dist = Math.hypot(px - aPos.x, py - aPos.y);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }

  canvas.addEventListener("mousemove", (e) => {
    state.hoverIndex = getPointerAnchorIndex(e.clientX, e.clientY);
  });

  canvas.addEventListener("mouseleave", () => {
    state.hoverIndex = -1;
  });

  canvas.addEventListener("click", (e) => {
    if (state.won) return;
    const idx = getPointerAnchorIndex(e.clientX, e.clientY);
    if (idx === -1) return;

    const anchor = state.anchors[idx];
    if (!anchor.hasPrism) {
      if (state.prismsLeft <= 0) return;
      anchor.hasPrism = true;
      state.prismsLeft -= 1;
      state.moves += 1;
    } else {
      anchor.angleDeg = (anchor.angleDeg + 45) % 360;
      state.moves += 1;
    }

    recomputeBeams();
    updateHUD();
  });

  canvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    if (state.won) return;
    const idx = getPointerAnchorIndex(e.clientX, e.clientY);
    if (idx === -1) return;

    const anchor = state.anchors[idx];
    if (anchor.hasPrism) {
      anchor.hasPrism = false;
      state.prismsLeft += 1;
      state.moves += 1;
      recomputeBeams();
      updateHUD();
    }
  });

  // UI Controls
  document.querySelectorAll(".level-card").forEach((card) => {
    card.addEventListener("click", () => {
      const idx = Number(card.dataset.level);
      loadLevel(idx);
    });
  });

  ui.btnPause.addEventListener("click", () => {
    if (state.won) return;
    state.paused = !state.paused;
    ui.btnPause.textContent = state.paused ? "▶ Resume" : "⏸ Pause";
  });
  ui.btnReset.addEventListener("click", () => loadLevel(state.levelIndex));
  ui.btnReplay.addEventListener("click", () => loadLevel(state.levelIndex));
  ui.btnLevelSelect.addEventListener("click", () => {
    showMenuView("levels");
    ui.overlayMenu.classList.remove("hidden");
  });
  ui.btnPlay.addEventListener("click", () => loadLevel(0));
  ui.btnOpenLevels.addEventListener("click", () => showMenuView("levels"));
  ui.btnOpenHowto.addEventListener("click", () => showMenuView("howto"));
  document.querySelectorAll(".btn-back").forEach((btn) => {
    btn.addEventListener("click", () => showMenuView(btn.dataset.back || "home"));
  });
  ui.btnNext.addEventListener("click", () => {
    const nextIdx = (state.levelIndex + 1) % window.BEACON_LEVELS.length;
    loadLevel(nextIdx);
  });

  window.addEventListener("resize", () => renderer.resize());

  // Initialize
  renderer.resize();
  loadLevel(0);
  showMenuView("home");
  ui.overlayMenu.classList.remove("hidden");

  let lastMs = performance.now();
  function loop(nowMs) {
    const dt = Math.min(0.1, (nowMs - lastMs) / 1000);
    lastMs = nowMs;
    const menuOpen = !ui.overlayMenu.classList.contains("hidden");
    if (!state.paused && !state.won && !menuOpen) {
      state.elapsedSec += dt;
      ui.statTimer.textContent = formatTime(state.elapsedSec);
    }
    renderer.render(state, nowMs * 0.001);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
