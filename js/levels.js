/**
 * Modular level definitions for Beacon Prism.
 * All coordinates are normalized (0..1) relative to the playfield.
 * Angles are in degrees (0 = right, 90 = down, 180 = left, 270 = up).
 */
window.BEACON_LEVELS = [
  {
    id: 1,
    name: "Harbor Approach (Tutorial)",
    isTutorial: true,
    timeLimitSec: 120,
    waterTarget: 6,
    parMoves: 4,
    prismBudget: 2,
    lighthouse: {
      x: 0.14,
      y: 0.50,
      angleDeg: 0,
    },
    shoals: [],
    buoys: [
      { x: 0.54, y: 0.30, label: "North Buoy" },
      { x: 0.64, y: 0.72, label: "Harbor Gate" },
    ],
    anchors: [
      { x: 0.34, y: 0.50, hasPrism: false, angleDeg: 315 },
      { x: 0.64, y: 0.20, hasPrism: false, angleDeg: 90 },
      { x: 0.34, y: 0.78, hasPrism: false, angleDeg: 0 },
    ],
  },
  {
    id: 2,
    name: "Twin Shoals",
    hasWind: true,
    timeLimitSec: 60,
    waterTarget: 10,
    parMoves: 6,
    prismBudget: 3,
    lighthouse: {
      x: 0.12,
      y: 0.75,
      angleDeg: 0,
    },
    shoals: [
      { x: 0.44, y: 0.75, r: 0.075 },
      { x: 0.56, y: 0.40, r: 0.085 },
    ],
    extraPlatforms: [
      { x: 0.28, y: 0.22, w: 0.08, h: 0.08 },
      { x: 0.78, y: 0.22, w: 0.08, h: 0.08 },
      { x: 0.52, y: 0.58, w: 0.09, h: 0.07 },
    ],
    fogZones: [
      { x: 0.40, y: 0.34, rx: 0.13, ry: 0.06, speed: 0.45, phase: 0 },
      { x: 0.66, y: 0.54, rx: 0.14, ry: 0.065, speed: 0.35, phase: 2.1 },
    ],
    buoys: [
      { x: 0.28, y: 0.45, label: "West Channel" },
      { x: 0.52, y: 0.22, label: "North Reef" },
      { x: 0.78, y: 0.65, label: "East Harbor" },
    ],
    anchors: [
      { x: 0.28, y: 0.75, hasPrism: false, angleDeg: 270 },
      { x: 0.28, y: 0.22, hasPrism: false, angleDeg: 0 },
      { x: 0.78, y: 0.22, hasPrism: false, angleDeg: 90 },
      { x: 0.52, y: 0.58, hasPrism: false, angleDeg: 0 },
    ],
  },
];
