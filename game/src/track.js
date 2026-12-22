// track.js — the Emberfall circuit: a closed spline through lantern-lit
// festival grounds, its geometry helpers, and the pre-rendered static world
// (ground, river, road ribbon, curbs, gantry, scenery) drawn once to an
// offscreen canvas so each frame only blits the visible slice.

export const WORLD_W = 3480;
export const WORLD_H = 2380;
export const ROAD_HALF = 96;          // half the drivable road width, px
export const TOTAL_LAPS = 3;

// Control points of the circuit, in driving order. The start/finish line
// sits on the long southern straight near the first point; the course then
// climbs the east hill, threads the north hairpins, dives past the river
// bend in the west, and sweeps home.
const CONTROL = [
  [640, 1880], [1240, 1980], [1860, 1880], [2440, 1985], [2960, 1720],
  [2840, 1200], [3060, 720], [2620, 360], [2080, 560], [1660, 300],
  [1160, 540], [780, 330], [400, 640], [660, 1040], [380, 1420],
];

const SAMPLES_PER_SEGMENT = 44;

/** Deterministic little PRNG so scenery is identical every load. */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/**
 * Build the sampled circuit: points with tangent, normal, curvature and
 * cumulative arc length, plus the start line, item-box rows, boost pads,
 * the gravel shortcut and the scenery scatter.
 */
export function buildTrack() {
  const n = CONTROL.length;
  const points = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT);
      points.push({ x, y, tx: 1, ty: 0, nx: 0, ny: 1, s: 0, curve: 0 });
    }
  }
  const m = points.length;
  let length = 0;
  for (let i = 0; i < m; i++) {
    const a = points[i];
    const b = points[(i + 1) % m];
    a.s = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < m; i++) {
    const prev = points[(i - 3 + m) % m];
    const next = points[(i + 3) % m];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const d = Math.hypot(dx, dy) || 1;
    points[i].tx = dx / d;
    points[i].ty = dy / d;
    points[i].nx = -points[i].ty;
    points[i].ny = points[i].tx;
    const ahead = points[(i + 14) % m];
    const dot = points[i].tx * ahead.tx + points[i].ty * ahead.ty;
    points[i].curve = Math.max(0, 1 - dot); // 0 straight, grows in bends
  }

  const track = {
    points,
    length,
    startIndex: 38,                   // on the flat southern straight, so
                                      // the whole grid sits on level tarmac
    itemRows: [],                     // { s, offsets:[lateral...] }
    boostPads: [],                    // { s, offset }
    shortcut: null,                   // { ax, ay, bx, by } gravel cut
    scenery: [],
  };
  track.startS = points[track.startIndex].s;

  // Item-box rows: spread around the lap so a comeback is never far away.
  for (const frac of [0.10, 0.30, 0.47, 0.63, 0.80, 0.93]) {
    track.itemRows.push({ s: frac * length, offsets: [-52, 0, 52] });
  }
  // Boost pads reward the brave line through three fast sections.
  for (const [frac, off] of [[0.20, -30], [0.55, 34], [0.72, -36], [0.985, 0]]) {
    track.boostPads.push({ s: frac * length, offset: off });
  }
  // The gravel cut: a dusty chord across the western river bend. Shorter
  // than the road, but loose — grip and top speed both suffer on it.
  const cutA = sampleAt(track, 0.845 * length);
  const cutB = sampleAt(track, 0.905 * length);
  track.shortcut = { ax: cutA.x, ay: cutA.y, bx: cutB.x, by: cutB.y };

  track.scenery = scatterScenery(track);
  return track;
}

/** Point (with tangent/normal) at arc length s, wrapping around the lap. */
export function sampleAt(track, s) {
  const pts = track.points;
  const wrapped = ((s % track.length) + track.length) % track.length;
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (pts[mid].s <= wrapped) lo = mid; else hi = mid - 1;
  }
  const a = pts[lo];
  const b = pts[(lo + 1) % pts.length];
  const segLen = ((b.s - a.s) + track.length) % track.length || 1;
  const t = (wrapped - a.s) / segLen;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny,
    curve: a.curve, index: lo,
  };
}

/** World position at arc length s and lateral offset from the centre line. */
export function roadPoint(track, s, offset) {
  const p = sampleAt(track, s);
  return { ...p, x: p.x + p.nx * offset, y: p.y + p.ny * offset };
}

/**
 * Index of the centre-line sample nearest (x, y), searched in a window
 * around `hint` so progress never teleports across the infield.
 */
export function nearestIndex(track, x, y, hint) {
  const pts = track.points;
  const m = pts.length;
  let best = hint;
  let bestDist = Infinity;
  for (let k = -36; k <= 110; k++) {
    const i = ((hint + k) % m + m) % m;
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) { bestDist = d; best = i; }
  }
  return best;
}

/** Signed lateral distance from the centre line at sample `index`. */
export function lateralOffset(track, x, y, index) {
  const p = track.points[index];
  return (x - p.x) * p.nx + (y - p.y) * p.ny;
}

/** Distance from a point to the gravel shortcut segment. */
export function shortcutDistance(track, x, y) {
  const { ax, ay, bx, by } = track.shortcut;
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
}

// ---------------------------------------------------------------- scenery

function scatterScenery(track) {
  const rand = seededRandom(20261222);
  const items = [];
  const clearOfRoad = (x, y, margin) => {
    for (let i = 0; i < track.points.length; i += 4) {
      const p = track.points[i];
      if (Math.hypot(p.x - x, p.y - y) < ROAD_HALF + margin) return false;
    }
    return shortcutDistance(track, x, y) > 90 + margin * 0.4;
  };
  // Lanterns hug the road edge — the festival's signature glow.
  for (let i = 0; i < track.points.length; i += 11) {
    const p = track.points[i];
    for (const side of [-1, 1]) {
      if (rand() < 0.22) continue;
      const off = side * (ROAD_HALF + 26 + rand() * 14);
      items.push({
        kind: 'lantern', x: p.x + p.nx * off, y: p.y + p.ny * off,
        hue: [28, 350, 45, 190][Math.floor(rand() * 4)], r: 9 + rand() * 5,
        phase: rand() * Math.PI * 2,
      });
    }
  }
  // Trees, tents and stalls fill the grounds away from the tarmac.
  const kinds = ['pine', 'pine', 'roundtree', 'tent', 'stall', 'rock'];
  for (let tries = 0; tries < 900 && items.length < 640; tries++) {
    const x = 60 + rand() * (WORLD_W - 120);
    const y = 60 + rand() * (WORLD_H - 120);
    if (!clearOfRoad(x, y, 46)) continue;
    items.push({
      kind: kinds[Math.floor(rand() * kinds.length)],
      x, y, r: 16 + rand() * 26, phase: rand() * Math.PI * 2,
      hue: Math.floor(rand() * 360),
    });
  }
  // Fireflies drift over the whole grounds (animated at draw time).
  for (let i = 0; i < 90; i++) {
    items.push({
      kind: 'firefly', x: rand() * WORLD_W, y: rand() * WORLD_H,
      r: 2 + rand() * 2.4, phase: rand() * Math.PI * 2,
    });
  }
  return items;
}

// ------------------------------------------------------- static world art

function ribbonPath(ctx, track, halfWidth) {
  const pts = track.points;
  ctx.beginPath();
  for (let i = 0; i <= pts.length; i++) {
    const p = pts[i % pts.length];
    const x = p.x + p.nx * halfWidth;
    const y = p.y + p.ny * halfWidth;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let i = pts.length; i >= 0; i--) {
    const p = pts[i % pts.length];
    ctx.lineTo(p.x - p.nx * halfWidth, p.y - p.ny * halfWidth);
  }
  ctx.closePath();
}

function strokeCentreLine(ctx, track, halfWidth, style, dash) {
  const pts = track.points;
  ctx.save();
  ctx.strokeStyle = style;
  ctx.lineWidth = halfWidth * 2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  for (let i = 0; i <= pts.length; i++) {
    const p = pts[i % pts.length];
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawGround(ctx, track) {
  const grad = ctx.createLinearGradient(0, 0, WORLD_W, WORLD_H);
  grad.addColorStop(0, '#274d33');
  grad.addColorStop(0.45, '#1f4430');
  grad.addColorStop(1, '#173a2e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  // Mown patches and dusk pools of light for texture.
  const rand = seededRandom(777);
  for (let i = 0; i < 260; i++) {
    const x = rand() * WORLD_W;
    const y = rand() * WORLD_H;
    const r = 40 + rand() * 150;
    ctx.fillStyle = rand() < 0.5 ? 'rgba(255,214,140,0.045)' : 'rgba(10,40,26,0.16)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.62, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grass speckle.
  ctx.fillStyle = 'rgba(190,255,190,0.10)';
  for (let i = 0; i < 5200; i++) {
    ctx.fillRect(rand() * WORLD_W, rand() * WORLD_H, 3, 2);
  }

  // The river along the west edge, with a pale bank.
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#c9b083';
  ctx.lineWidth = 150;
  ctx.beginPath();
  ctx.moveTo(120, -40);
  ctx.bezierCurveTo(40, 500, 240, 900, 110, 1350);
  ctx.bezierCurveTo(20, 1700, 180, 2050, 90, WORLD_H + 40);
  ctx.stroke();
  ctx.strokeStyle = '#1d5f7a';
  ctx.lineWidth = 118;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(160,225,255,0.35)';
  ctx.lineWidth = 10;
  ctx.setLineDash([46, 70]);
  ctx.stroke();
  ctx.restore();

  // Infield pond inside the northern hairpins.
  ctx.fillStyle = '#1d5f7a';
  ctx.beginPath();
  ctx.ellipse(1700, 860, 330, 190, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,225,255,0.28)';
  ctx.beginPath();
  ctx.ellipse(1600, 800, 190, 84, -0.25, 0, Math.PI * 2);
  ctx.fill();
  void track;
}

function drawRoad(ctx, track) {
  // Shoulder, tarmac, worn racing line, edge paint.
  strokeCentreLine(ctx, track, ROAD_HALF + 20, '#8a6b46');
  strokeCentreLine(ctx, track, ROAD_HALF + 9, '#5d4a63');
  strokeCentreLine(ctx, track, ROAD_HALF, '#3c3a4d');
  strokeCentreLine(ctx, track, ROAD_HALF - 16, '#44425a');

  // Red-and-cream curbs: short dashes hugging both edges.
  for (const side of [-1, 1]) {
    const pts = track.points;
    for (let i = 0; i < pts.length; i += 3) {
      const p = pts[i];
      const q = pts[(i + 3) % pts.length];
      ctx.strokeStyle = (i / 3) % 2 === 0 ? '#d64550' : '#f3e9d2';
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(p.x + p.nx * side * (ROAD_HALF - 2), p.y + p.ny * side * (ROAD_HALF - 2));
      ctx.lineTo(q.x + q.nx * side * (ROAD_HALF - 2), q.y + q.ny * side * (ROAD_HALF - 2));
      ctx.stroke();
    }
  }
  // Centre dashes.
  strokeCentreLine(ctx, track, 3, 'rgba(255,240,200,0.5)', [34, 44]);

  // Gravel shortcut surface.
  const sc = track.shortcut;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#9c7c50';
  ctx.lineWidth = 118;
  ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by); ctx.stroke();
  ctx.strokeStyle = '#b08d5a';
  ctx.lineWidth = 92;
  ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by); ctx.stroke();
  const rand = seededRandom(4242);
  ctx.fillStyle = 'rgba(80,58,32,0.5)';
  for (let i = 0; i < 240; i++) {
    const t = rand();
    const x = sc.ax + (sc.bx - sc.ax) * t + (rand() - 0.5) * 84;
    const y = sc.ay + (sc.by - sc.ay) * t + (rand() - 0.5) * 84;
    ctx.fillRect(x, y, 4, 3);
  }
  ctx.restore();

  // Boost pads: glowing chevrons.
  for (const pad of track.boostPads) {
    const p = roadPoint(track, pad.s, pad.offset);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    ctx.fillStyle = 'rgba(20,30,60,0.85)';
    ctx.beginPath();
    ctx.roundRect(-34, -30, 68, 60, 10);
    ctx.fill();
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = ['#ffd23f', '#ff9f1c', '#ff6b35'][k];
      ctx.beginPath();
      const cx = -22 + k * 20;
      ctx.moveTo(cx, -20); ctx.lineTo(cx + 16, 0); ctx.lineTo(cx, 20);
      ctx.lineTo(cx + 7, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  drawStartLine(ctx, track);
}

function drawStartLine(ctx, track) {
  const p = sampleAt(track, track.startS);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(p.ty, p.tx));
  // Chequered line across the road.
  const cols = 8;
  const rows = 3;
  const cellW = (ROAD_HALF * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8f4e8' : '#22202e';
      ctx.fillRect(-13 + r * 9, -ROAD_HALF + c * cellW, 9, cellW);
    }
  }
  // Grid slots behind the line: two columns, four rows.
  ctx.strokeStyle = 'rgba(255,244,214,0.85)';
  ctx.lineWidth = 4;
  for (let row = 0; row < 4; row++) {
    for (const col of [-46, 46]) {
      ctx.strokeRect(-86 - row * 86, col - 27, 64, 54);
    }
  }
  ctx.restore();
}

function drawSceneryItem(ctx, item) {
  const { x, y, r } = item;
  ctx.save();
  ctx.translate(x, y);
  if (item.kind === 'pine') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(6, 8, r * 0.9, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    for (let layer = 0; layer < 3; layer++) {
      const rr = r * (1 - layer * 0.24);
      ctx.fillStyle = ['#14532d', '#1b6b3a', '#23804a'][layer];
      ctx.beginPath();
      ctx.arc(0, -layer * r * 0.28, rr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,220,150,0.8)';
    ctx.beginPath(); ctx.arc(0, -r * 0.56, 3.4, 0, Math.PI * 2); ctx.fill();
  } else if (item.kind === 'roundtree') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(6, 8, r, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2e7d46';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3f9e5c';
    ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.3, r * 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffb3c1';
    for (let i = 0; i < 7; i++) {
      const a = item.phase + i * 0.9;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (item.kind === 'tent') {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(5, 10, r * 1.15, r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    const colours = ['#e4572e', '#f2a03d', '#7c4dbd', '#1f8a8c'];
    ctx.fillStyle = colours[item.hue % colours.length];
    ctx.beginPath();
    ctx.moveTo(-r * 1.2, r * 0.7); ctx.lineTo(0, -r); ctx.lineTo(r * 1.2, r * 0.7);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,246,220,0.9)';
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, r * 0.7); ctx.lineTo(0, -r * 0.08); ctx.lineTo(r * 0.34, r * 0.7);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5b3a1e';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(0, -r - 14); ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(0, -r - 14); ctx.lineTo(16, -r - 9); ctx.lineTo(0, -r - 4);
    ctx.closePath(); ctx.fill();
  } else if (item.kind === 'stall') {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(-r + 5, -r * 0.6 + 8, r * 2, r * 1.3);
    ctx.fillStyle = '#7a4a21';
    ctx.fillRect(-r, -r * 0.6, r * 2, r * 1.3);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#f3e9d2' : '#d64550';
      ctx.fillRect(-r + i * (r * 2 / 5), -r * 0.85, r * 2 / 5, r * 0.55);
    }
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(-r * 0.6 + i * r * 0.4, r * 0.25, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (item.kind === 'rock') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(5, 7, r * 0.8, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6b7280';
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, r * 0.4); ctx.lineTo(-r * 0.3, -r * 0.6);
    ctx.lineTo(r * 0.5, -r * 0.45); ctx.lineTo(r * 0.85, r * 0.4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9aa3b2';
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, -r * 0.6); ctx.lineTo(r * 0.5, -r * 0.45);
    ctx.lineTo(r * 0.1, r * 0.1); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/** The start gantry: two posts and a banner arching over the grid. */
export function drawGantry(ctx, track, time) {
  const p = sampleAt(track, track.startS + 26);
  const angle = Math.atan2(p.ty, p.tx);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#4a2c5a';
    ctx.fillRect(-9, side * (ROAD_HALF + 22) - 9, 18, 18);
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(0, side * (ROAD_HALF + 22), 7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Banner beam across the road.
  const grad = ctx.createLinearGradient(0, -ROAD_HALF - 22, 0, ROAD_HALF + 22);
  grad.addColorStop(0, '#7c2d5e');
  grad.addColorStop(0.5, '#a4133c');
  grad.addColorStop(1, '#7c2d5e');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(-21, -ROAD_HALF - 22, 42, (ROAD_HALF + 22) * 2, 10);
  ctx.fill();
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#fff3d6';
  ctx.font = '900 27px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ EMBERFALL KART CUP ★', 0, 1);
  ctx.restore();
  // Bunting strings fluttering from the beam.
  for (let i = 0; i < 9; i++) {
    const y = -ROAD_HALF + 12 + i * ((ROAD_HALF * 2 - 24) / 8);
    const sway = Math.sin(time * 3 + i * 1.3) * 4;
    ctx.fillStyle = ['#ffd23f', '#ff6b9d', '#4ecdc4', '#f3e9d2'][i % 4];
    ctx.beginPath();
    ctx.moveTo(21, y - 9);
    ctx.lineTo(21, y + 9);
    ctx.lineTo(21 + 17 + sway, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Pre-render the whole static world once; returns the offscreen canvas. */
export function renderStaticWorld(track) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_W;
  canvas.height = WORLD_H;
  const ctx = canvas.getContext('2d');
  drawGround(ctx, track);
  drawRoad(ctx, track);
  const sorted = [...track.scenery]
    .filter((s) => s.kind !== 'lantern' && s.kind !== 'firefly')
    .sort((a, b) => a.y - b.y);
  for (const item of sorted) drawSceneryItem(ctx, item);
  return canvas;
}

/** Animated lanterns + fireflies, drawn per frame over the static world. */
export function drawLanterns(ctx, track, time, view) {
  for (const item of track.scenery) {
    if (item.x < view.x - 90 || item.x > view.x + view.w + 90 ||
        item.y < view.y - 90 || item.y > view.y + view.h + 90) continue;
    if (item.kind === 'lantern') {
      const flicker = 0.82 + 0.18 * Math.sin(time * 5 + item.phase);
      const glow = ctx.createRadialGradient(item.x, item.y, 2, item.x, item.y, 52 * flicker);
      glow.addColorStop(0, `hsla(${item.hue}, 95%, 72%, 0.5)`);
      glow.addColorStop(1, `hsla(${item.hue}, 95%, 60%, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(item.x, item.y, 52 * flicker, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a2440';
      ctx.fillRect(item.x - 2, item.y - 4, 4, 16);
      ctx.fillStyle = `hsl(${item.hue}, 92%, ${62 + 10 * flicker}%)`;
      ctx.beginPath();
      ctx.ellipse(item.x, item.y - 8, item.r * 0.78, item.r, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,40,20,0.55)';
      ctx.lineWidth = 1.4;
      for (const k of [-0.45, 0, 0.45]) {
        ctx.beginPath();
        ctx.ellipse(item.x, item.y - 8, Math.abs(item.r * 0.78 * (1 - Math.abs(k))), item.r, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (item.kind === 'firefly') {
      const x = item.x + Math.sin(time * 0.7 + item.phase) * 26;
      const y = item.y + Math.cos(time * 0.9 + item.phase * 1.7) * 18;
      const a = 0.35 + 0.65 * Math.abs(Math.sin(time * 2.2 + item.phase));
      ctx.fillStyle = `rgba(255,240,160,${a})`;
      ctx.beginPath();
      ctx.arc(x, y, item.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
