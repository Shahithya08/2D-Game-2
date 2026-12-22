/**
 * Core game state, raycasting physics, input handling, and main loop for Beacon Prism.
 */
(() => {
  const canvas = document.getElementById("game-canvas");
  const renderer = new window.BeaconRenderer(canvas);
  const audio = new window.BeaconAudio();

  const ui = {
    levelLabel: document.getElementById("level-label"),
    statBuoys: document.getElementById("stat-buoys"),
    statProgress: document.getElementById("stat-progress"),
    statPrisms: document.getElementById("stat-prisms"),
    statTimer: document.getElementById("stat-timer"),
    statScore: document.getElementById("stat-score"),
    overlayMenu: document.getElementById("overlay-menu"),
    overlayPause: document.getElementById("overlay-pause"),
    overlayWin: document.getElementById("overlay-win"),
    winTitle: document.getElementById("win-title"),
    winStars: document.getElementById("win-stars"),
    winStats: document.getElementById("win-stats"),
    btnMute: document.getElementById("btn-mute"),
    btnPause: document.getElementById("btn-pause"),
    btnPauseResume: document.getElementById("btn-pause-resume"),
    btnPauseRestart: document.getElementById("btn-pause-restart"),
    btnPauseMenu: document.getElementById("btn-pause-menu"),
    btnReset: document.getElementById("btn-reset"),
    btnLevelSelect: document.getElementById("btn-level-select"),
    btnReplay: document.getElementById("btn-replay"),
    btnWinMenu: document.getElementById("btn-win-menu"),
    btnNext: document.getElementById("btn-next"),
    btnPlay: document.getElementById("btn-play"),
    btnOpenLevels: document.getElementById("btn-open-levels"),
    btnOpenHowto: document.getElementById("btn-open-howto"),
    tutorialCard: document.getElementById("tutorial-card"),
    tutorialText: document.getElementById("tutorial-text"),
    btnSkipTutorial: document.getElementById("btn-skip-tutorial"),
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
    failed: false,
    paused: false,
    unlockedLevels: [true, false],
    bestScores: [0, 0],
    completed: [false, false],
    elapsedSec: 0,
    remainingSec: 120,
    screw: {
      angle: 0,
      velocity: 0,
      waterLevel: 0.25,
      waterCollected: 0,
      waterTarget: 10,
      parcels: [
        { progress: 0.08, radius: 5.5 },
        { progress: 0.34, radius: 5.5 },
        { progress: 0.62, radius: 5.5 },
      ],
      splashes: [],
      spawnTimer: 0,
      hovered: false,
      dragging: false,
      lastY: 0,
    },
    wind: {
      enabled: false,
      timer: 0,
      phase: "calm", // "calm" | "warning" | "gust"
      dir: 1,
      strength: 0,
    },
  };

  const STORAGE_KEY = "beacon_prism_save_v1";

  function saveProgress() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          unlockedLevels: state.unlockedLevels,
          bestScores: state.bestScores,
          completed: state.completed,
        })
      );
    } catch (_) {}
  }

  function syncLevelCardsUI() {
    const card2 = document.querySelector('.level-card[data-level="1"]');
    const status2 = document.getElementById("lc-status-1");
    const unlocked = Boolean(state.unlockedLevels[1]);
    if (card2) {
      card2.classList.toggle("locked", !unlocked);
      card2.disabled = !unlocked;
    }
    if (status2) {
      status2.textContent = unlocked ? "Unlocked" : "🔒 Locked";
    }
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (Array.isArray(data.unlockedLevels)) state.unlockedLevels = data.unlockedLevels;
      if (Array.isArray(data.bestScores)) state.bestScores = data.bestScores;
      if (Array.isArray(data.completed)) state.completed = data.completed;
    } catch (_) {}
    syncLevelCardsUI();
  }

  function resetProgress() {
    state.unlockedLevels = [true, false];
    state.bestScores = [0, 0];
    state.completed = [false, false];
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
    syncLevelCardsUI();
  }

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
    state.extraPlatforms = (def.extraPlatforms || []).map((p) => ({ ...p }));
    state.fogZones = (def.fogZones || []).map((f) => ({ ...f }));
    state.buoys = def.buoys.map((b) => ({ ...b, lit: false }));
    state.anchors = def.anchors.map((a) => ({ ...a, lit: false }));
    state.beams = [];
    state.hoverIndex = -1;
    state.won = false;
    state.failed = false;
    state.paused = false;
    state.elapsedSec = 0;
    state.remainingSec = def.timeLimitSec || 90;
    state.screw.waterCollected = 0;
    state.screw.waterTarget = def.waterTarget || 10;
    state.screw.waterLevel = 0.2;
    state.screw.velocity = 0;
    state.screw.dragging = false;
    state.screw.splashes = [];
    state.tutorialSkipped = false;
    state.wind = {
      enabled: Boolean(def.hasWind),
      timer: 0,
      phase: "calm",
      dir: 1,
      strength: 0,
    };
    keysHeld.clear();
    ui.btnPause.textContent = "⏸ Pause";

    ui.levelLabel.textContent = `Level ${def.id} · ${def.name}`;
    ui.overlayMenu.classList.add("hidden");
    ui.overlayPause.classList.add("hidden");
    ui.overlayWin.classList.add("hidden");

    recomputeBeams();
    updateHUD();
  }

  function computeScore() {
    const waterPts = state.screw.waterCollected * 100;
    const tokenPts = state.prismsLeft * 150;
    const timePts = Math.round(state.remainingSec * 10);
    return waterPts + tokenPts + timePts;
  }

  function updateHUD() {
    const litCount = state.buoys.filter((b) => b.lit).length;
    const buoyTotal = state.buoys.length || 1;
    const waterPct = Math.min(1, state.screw.waterCollected / state.screw.waterTarget);
    const combinedPct = Math.round(((litCount / buoyTotal) * 0.5 + waterPct * 0.5) * 100);

    ui.statBuoys.textContent = `${litCount}/${state.buoys.length} · ${state.screw.waterCollected}/${state.screw.waterTarget}💧`;
    ui.statProgress.style.width = `${combinedPct}%`;
    ui.statPrisms.textContent = `${state.prismsLeft}`;
    ui.statTimer.textContent = formatTime(state.remainingSec);
    ui.statTimer.style.color = state.remainingSec <= 15 ? "#ff8a65" : "";
    ui.statScore.textContent = `${computeScore()}`;

    const def = window.BEACON_LEVELS[state.levelIndex];
    if (ui.tutorialCard && ui.tutorialText && def) {
      if (!def.isTutorial || state.tutorialSkipped || state.won) {
        ui.tutorialCard.classList.add("hidden");
      } else {
        ui.tutorialCard.classList.remove("hidden");
        if (state.screw.waterCollected === 0) {
          ui.tutorialText.innerHTML =
            '<strong>1. Screw Rotation:</strong> Hold <kbd>W</kbd> <kbd>D</kbd> or <kbd>↑</kbd> <kbd>→</kbd> (or drag the screw-pump) to lift water.';
        } else if (state.screw.waterCollected < state.screw.waterTarget) {
          ui.tutorialText.innerHTML =
            `<strong>2. Cistern Filling:</strong> Keep rotating! Water parcels are rising to fill the Upper Cistern (${state.screw.waterCollected}/${state.screw.waterTarget}).`;
        } else {
          ui.tutorialText.innerHTML =
            '<strong>3. Light the Harbor:</strong> Click an empty anchor node to place a prism, then click it to aim at the buoys.';
        }
      }
    }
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
    const def = window.BEACON_LEVELS[state.levelIndex];
    const buoysLit = state.buoys.length > 0 && state.buoys.every((b) => b.lit);
    const waterDone = state.screw.waterCollected >= state.screw.waterTarget;
    const levelComplete = def && def.isTutorial ? waterDone : buoysLit && waterDone;

    if (levelComplete) {
      state.won = true;
      const score = computeScore();
      state.completed[state.levelIndex] = true;
      state.bestScores[state.levelIndex] = Math.max(state.bestScores[state.levelIndex] || 0, score);
      if (state.levelIndex === 0) {
        state.unlockedLevels[1] = true;
      }
      saveProgress();
      syncLevelCardsUI();
      const stars = state.moves <= def.parMoves ? "★★★" : state.moves <= def.parMoves + 3 ? "★★☆" : "★☆☆";
      const hasNext = state.levelIndex < window.BEACON_LEVELS.length - 1;

      ui.winTitle.textContent = hasNext ? `Level ${def.id} Complete` : "All Harbors Illuminated!";
      ui.winStars.textContent = stars;
      ui.winStats.textContent = `Upper Cistern filled (${state.screw.waterCollected}/${state.screw.waterTarget}) · Score: ${score} · Time: ${formatTime(state.elapsedSec)}`;
      ui.btnNext.style.display = hasNext ? "inline-block" : "none";
      audio.playWin();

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
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (state.screw.dragging) {
      const dy = state.screw.lastY - py;
      state.screw.lastY = py;
      state.screw.velocity += dy * 0.12;
      return;
    }

    const screwX = renderer.width * 0.11;
    state.screw.hovered = Math.abs(px - screwX) < 34 && py > renderer.height * 0.2 && py < renderer.height * 0.82;
    state.hoverIndex = state.screw.hovered ? -1 : getPointerAnchorIndex(e.clientX, e.clientY);
  });

  canvas.addEventListener("mousedown", (e) => {
    if (state.paused || state.won) return;
    if (state.screw.hovered) {
      const rect = canvas.getBoundingClientRect();
      state.screw.dragging = true;
      state.screw.lastY = e.clientY - rect.top;
    }
  });

  const keysHeld = new Set();
  let justDragged = false;

  canvas.addEventListener("touchstart", (e) => {
    if (state.paused || state.won || state.failed || e.touches.length === 0) return;
    const touch = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    const px = touch.clientX - rect.left;
    const py = touch.clientY - rect.top;
    const screwX = renderer.width * 0.11;
    if (Math.abs(px - screwX) < 44 && py > renderer.height * 0.18 && py < renderer.height * 0.84) {
      state.screw.hovered = true;
      state.screw.dragging = true;
      state.screw.lastY = py;
    }
  }, { passive: true });

  canvas.addEventListener("touchmove", (e) => {
    if (!state.screw.dragging || e.touches.length === 0) return;
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const py = e.touches[0].clientY - rect.top;
    const dy = state.screw.lastY - py;
    state.screw.lastY = py;
    state.screw.velocity += dy * 0.14;
  }, { passive: false });

  canvas.addEventListener("touchend", () => {
    if (state.screw.dragging) {
      state.screw.dragging = false;
      state.screw.hovered = false;
      justDragged = true;
      setTimeout(() => { justDragged = false; }, 60);
    }
  });

  window.addEventListener("mouseup", () => {
    if (state.screw.dragging) {
      state.screw.dragging = false;
      justDragged = true;
      setTimeout(() => { justDragged = false; }, 50);
    }
  });

  window.addEventListener("blur", () => {
    keysHeld.clear();
    state.screw.dragging = false;
  });

  canvas.addEventListener("wheel", (e) => {
    const menuOpen = !ui.overlayMenu.classList.contains("hidden");
    if (state.paused || state.won || menuOpen || !state.screw.hovered) return;
    e.preventDefault();
    state.screw.velocity += (e.deltaY < 0 ? 1 : -1) * 4.5;
  }, { passive: false });

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (["arrowleft", "arrowright", "arrowup", "arrowdown", "w", "a", "s", "d"].includes(k)) {
      keysHeld.add(k);
    }
  });

  window.addEventListener("keyup", (e) => {
    keysHeld.delete(e.key.toLowerCase());
  });

  canvas.addEventListener("mouseleave", () => {
    state.hoverIndex = -1;
  });

  canvas.addEventListener("click", (e) => {
    if (state.won || state.paused || justDragged || state.screw.hovered) return;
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
      if (!state.unlockedLevels[idx]) return;
      loadLevel(idx);
    });
  });

  ui.btnMute.addEventListener("click", () => {
    const muted = audio.toggleMute();
    ui.btnMute.textContent = muted ? "🔇" : "🔊";
  });

  document.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => audio.playClick());
  });

  function togglePause(forceState) {
    if (state.won || state.failed) return;
    state.paused = typeof forceState === "boolean" ? forceState : !state.paused;
    ui.btnPause.textContent = state.paused ? "▶ Resume" : "⏸ Pause";
    ui.overlayPause.classList.toggle("hidden", !state.paused);
  }

  ui.btnPause.addEventListener("click", () => togglePause());
  ui.btnPauseResume.addEventListener("click", () => togglePause(false));
  ui.btnPauseRestart.addEventListener("click", () => loadLevel(state.levelIndex));
  ui.btnPauseMenu.addEventListener("click", () => {
    togglePause(false);
    showMenuView("home");
    ui.overlayMenu.classList.remove("hidden");
  });
  ui.btnReset.addEventListener("click", () => loadLevel(state.levelIndex));
  ui.btnReplay.addEventListener("click", () => loadLevel(state.levelIndex));
  ui.btnLevelSelect.addEventListener("click", () => {
    showMenuView("levels");
    ui.overlayMenu.classList.remove("hidden");
  });
  ui.btnPlay.addEventListener("click", () => loadLevel(0));
  const btnHowtoPlay = document.getElementById("btn-howto-play");
  if (btnHowtoPlay) btnHowtoPlay.addEventListener("click", () => loadLevel(0));
  ui.btnOpenLevels.addEventListener("click", () => showMenuView("levels"));
  ui.btnOpenHowto.addEventListener("click", () => showMenuView("howto"));
  document.querySelectorAll(".btn-back").forEach((btn) => {
    btn.addEventListener("click", () => showMenuView(btn.dataset.back || "home"));
  });
  ui.btnSkipTutorial.addEventListener("click", () => {
    state.tutorialSkipped = true;
    ui.tutorialCard.classList.add("hidden");
  });
  ui.btnWinMenu.addEventListener("click", () => {
    ui.overlayWin.classList.add("hidden");
    showMenuView("home");
    ui.overlayMenu.classList.remove("hidden");
  });
  ui.btnNext.addEventListener("click", () => {
    const nextIdx = (state.levelIndex + 1) % window.BEACON_LEVELS.length;
    loadLevel(nextIdx);
  });

  const btnResetProgress = document.getElementById("btn-reset-progress");
  if (btnResetProgress) {
    btnResetProgress.addEventListener("click", () => resetProgress());
  }

  window.addEventListener("resize", () => renderer.resize());

  // Initialize
  renderer.resize();
  loadProgress();
  loadLevel(0);
  showMenuView("home");
  ui.overlayMenu.classList.remove("hidden");

  let lastMs = performance.now();
  let animTimeSec = 0;
  let lastDisplayedSec = -1;
  let lastDisplayedScore = -1;
  function loop(nowMs) {
    const dt = Math.min(0.1, (nowMs - lastMs) / 1000);
    lastMs = nowMs;
    const menuOpen = !ui.overlayMenu.classList.contains("hidden");
    if (!state.paused && !state.won && !state.failed && !menuOpen) {
      animTimeSec += dt;
      state.elapsedSec += dt;
      state.remainingSec = Math.max(0, state.remainingSec - dt);

      const secInt = Math.floor(state.remainingSec);
      const curScore = computeScore();
      if (secInt !== lastDisplayedSec) {
        lastDisplayedSec = secInt;
        ui.statTimer.textContent = formatTime(state.remainingSec);
        ui.statTimer.style.color = state.remainingSec <= 15 ? "#ff8a65" : "";
      }
      if (curScore !== lastDisplayedScore) {
        lastDisplayedScore = curScore;
        ui.statScore.textContent = `${curScore}`;
      }

      if (state.remainingSec <= 0) {
        state.failed = true;
        ui.winTitle.textContent = "Time Expired";
        ui.winStars.textContent = "☆☆☆";
        ui.winStats.textContent = `Reason: Countdown reached 00:00 before completion. Final Score: ${computeScore()}`;
        ui.btnNext.style.display = "none";
        audio.playFail();
        ui.overlayWin.classList.remove("hidden");
      }

      // Update periodic wind gusts (Level 2)
      const w = state.wind;
      if (w.enabled) {
        w.timer += dt;
        const cycle = w.timer % 9.0;
        if (cycle < 5.0) {
          w.phase = "calm";
          w.strength = 0;
        } else if (cycle < 6.5) {
          w.phase = "warning";
          w.strength = 0;
          w.dir = Math.floor(w.timer / 9.0) % 2 === 0 ? 1 : -1;
        } else {
          if (w.phase !== "gust") audio.playWindGust();
          w.phase = "gust";
          w.strength = 1;
        }
      }

      // Update Archimedes screw-pump rotation & water physics (gravity, flow, alignment)
      const sc = state.screw;
      const forward = keysHeld.has("d") || keysHeld.has("w") || keysHeld.has("arrowright") || keysHeld.has("arrowup");
      const reverse = keysHeld.has("a") || keysHeld.has("s") || keysHeld.has("arrowleft") || keysHeld.has("arrowdown");
      if (forward) sc.velocity += 18 * dt;
      if (reverse) sc.velocity -= 18 * dt;
      sc.velocity = Math.max(-12, Math.min(12, sc.velocity));

      sc.angle += sc.velocity * dt;
      if (Math.abs(sc.velocity) > 0.6) audio.playScrewTick();
      sc.velocity *= Math.pow(0.15, dt);

      const lift = sc.velocity * dt * 0.055;
      const gravity = -0.055 * dt; // Gravity pulls water back down when not lifted
      const alignedWithCistern = sc.velocity > 0.35 && Math.cos(sc.angle) > -0.25;
      const timeSec = animTimeSec;

      for (const fog of state.fogZones || []) {
        fog.activeHit = false;
      }

      for (let i = sc.parcels.length - 1; i >= 0; i--) {
        const parcel = sc.parcels[i];
        const windPush = w.phase === "gust" ? -0.035 * dt : 0;
        parcel.progress += lift + gravity + windPush;

        // Check collision with moving sea-fog refraction bands
        const pNormX = 0.11;
        const pNormY = 0.78 - parcel.progress * 0.56;
        for (const fog of state.fogZones || []) {
          const fogX = fog.x + Math.sin(timeSec * fog.speed + fog.phase) * 0.04;
          const dx = (pNormX - fogX) / fog.rx;
          const dy = (pNormY - fog.y) / fog.ry;
          if (dx * dx + dy * dy <= 1.0) {
            fog.activeHit = true;
            parcel.progress -= 0.08 * dt;
            sc.velocity *= 0.96;
          }
        }

        // Collision with Upper Cistern discharge node (requires proper alignment)
        if (parcel.progress >= 1.0) {
          if (alignedWithCistern) {
            sc.parcels.splice(i, 1);
            sc.waterCollected = Math.min(sc.waterTarget, sc.waterCollected + 1);
            sc.waterLevel = Math.min(1, 0.2 + (sc.waterCollected / sc.waterTarget) * 0.8);
            sc.splashes.push({ age: 0, maxAge: 0.55 });
            audio.playWaterCollect();
            updateHUD();
            checkWin();
          } else {
            parcel.progress = 0.98;
          }
        } else if (parcel.progress < 0) {
          parcel.progress = 0;
        }
      }

      // Spawn new water parcel at Lower Reservoir intake when rotating forward
      if (lift > 0) {
        sc.spawnTimer += lift;
        if (sc.spawnTimer >= 0.26 && sc.parcels.length < 6) {
          sc.spawnTimer = 0;
          sc.parcels.push({ progress: 0.02, radius: 5.5 });
        }
      }

      // Update collection splash animations
      for (let i = sc.splashes.length - 1; i >= 0; i--) {
        sc.splashes[i].age += dt;
        if (sc.splashes[i].age >= sc.splashes[i].maxAge) {
          sc.splashes.splice(i, 1);
        }
      }
    }
    renderer.render(state, animTimeSec);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
