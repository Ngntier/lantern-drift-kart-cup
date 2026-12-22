// main.js — Lantern Drift: the Emberfall Kart Cup.
// Eight karts, three laps of a lantern-lit festival circuit. Drift to
// charge a boost, grab glowing item boxes for comebacks, mind the tea
// slicks, and cross the chequered line first. Keyboard and mouse.

import {
  buildTrack, renderStaticWorld, drawLanterns, drawGantry, roadPoint,
  sampleAt, nearestIndex, lateralOffset, shortcutDistance,
  ROAD_HALF, TOTAL_LAPS, WORLD_W, WORLD_H,
} from './track.js';
import { RACERS, PLAYER_PAINTS, drawKart, drawNameTag } from './karts.js';
import { ITEMS, rollItem, drawItemBox, drawSlick, drawDart } from './items.js';
import { SoundBank } from './audio.js';
import {
  drawRaceHud, drawCountdown, drawTitle, drawHelp, drawResults,
  drawPaused, hudButtons, titleButtons, paintSwatches, resultsButtons,
  ordinal,
} from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const sound = new SoundBank();

const TOP_SPEED = 565;
const BOOST_SPEED = 790;
const GRID_ORDER = [1, 7, 2, 3, 0, 4, 5, 6]; // player starts 5th, mid-pack

const track = buildTrack();
const staticWorld = renderStaticWorld(track);

// Item boxes and boost pads in world space.
const boxes = [];
for (const row of track.itemRows) {
  row.offsets.forEach((offset, i) => {
    const p = roadPoint(track, track.startS + row.s, offset);
    boxes.push({ x: p.x, y: p.y, active: true, respawn: 0, phase: i * 1.7 + row.s * 0.01 });
  });
}
const pads = track.boostPads.map((pad) => {
  const p = roadPoint(track, track.startS + pad.s, pad.offset);
  return { x: p.x, y: p.y, angle: Math.atan2(p.ty, p.tx) };
});

const state = {
  phase: 'title',            // title | countdown | racing | paused | help | finished
  helpReturn: 'title',
  time: 0,
  raceTime: 0,
  countdownT: 0,
  lastCount: 4,
  karts: [],
  standings: [],
  player: null,
  paintIndex: 0,
  message: '',
  messageAge: 99,
  bestLap: Infinity,
  hoverId: null,
  muted: false,
  shot: null,
  camera: { x: 900, y: 1850, zoom: 0.8 },
  particles: [],
  floaters: [],
  darts: [],
  slicks: [],
};

const keys = new Set();
const mouse = { x: 0, y: 0, down: false, rightDown: false };
let viewW = 1280;
let viewH = 720;

// ---------------------------------------------------------------- helpers

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;

function setStatus(text) { statusEl.textContent = text; }

function banner(text) {
  state.message = text;
  state.messageAge = 0;
  setStatus(text);
}

function spawnParticles(kind, x, y, count, options = {}) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const speed = (options.speed ?? 90) * (0.35 + Math.random() * 0.9);
    state.particles.push({
      kind, x, y,
      vx: Math.cos(a) * speed + (options.vx ?? 0),
      vy: Math.sin(a) * speed + (options.vy ?? 0),
      life: 0,
      maxLife: (options.life ?? 0.7) * (0.6 + Math.random() * 0.8),
      size: (options.size ?? 5) * (0.6 + Math.random() * 0.9),
      colour: options.colours
        ? options.colours[Math.floor(Math.random() * options.colours.length)]
        : options.colour ?? '#ffffff',
      spin: Math.random() * Math.PI * 2,
    });
  }
  if (state.particles.length > 900) {
    state.particles.splice(0, state.particles.length - 900);
  }
}

function floater(text, x, y, colour = '#ffe29a') {
  state.floaters.push({ text, x, y, age: 0, colour });
}

// ------------------------------------------------------------------ karts

function makeKart(index) {
  const spec = { ...RACERS[index] };
  return {
    index, spec, number: index + 1, isPlayer: index === 0,
    x: 0, y: 0, heading: 0, vx: 0, vy: 0,
    steerVisual: 0, trackIndex: track.startIndex, prevRel: 0,
    progress: 0, lap: 1, position: index + 1,
    item: null, roulette: 0, rouletteTick: 0, aiUseAt: 0,
    boostTime: 0, shieldTime: 0, spinTime: 0, spinVisual: 0, invuln: 0,
    driftCharge: 0, drifting: false, surface: 'road', padCooldown: 0,
    finished: false, finishTime: null, lapStart: 0, bestLap: Infinity,
    aiOffset: (Math.random() - 0.5) * 84,
    aiPhase: Math.random() * Math.PI * 2,
    wrongWayCooldown: 0,
  };
}

/** Place a kart at a race-progress distance (px past the start line). */
function placeKart(kart, progress, lateral, speed = 0, headingOffset = 0) {
  const p = roadPoint(track, track.startS + progress, lateral);
  kart.x = p.x;
  kart.y = p.y;
  kart.heading = Math.atan2(p.ty, p.tx) + headingOffset;
  kart.vx = Math.cos(kart.heading) * speed;
  kart.vy = Math.sin(kart.heading) * speed;
  kart.trackIndex = p.index;
  kart.progress = progress;
  kart.prevRel = ((progress % track.length) + track.length) % track.length;
  kart.lap = clamp(Math.floor(progress / track.length) + 1, 1, TOTAL_LAPS);
  kart.steerVisual = 0;
}

function resetRace() {
  state.karts = RACERS.map((_, i) => makeKart(i));
  const paint = PLAYER_PAINTS[state.paintIndex];
  state.karts[0].spec.body = paint.body;
  state.karts[0].spec.trim = paint.trim;
  state.player = state.karts[0];
  GRID_ORDER.forEach((kartIndex, slot) => {
    const row = Math.floor(slot / 2);
    const lateral = slot % 2 === 0 ? -46 : 46;
    placeKart(state.karts[kartIndex], -58 - row * 86, lateral, 0);
  });
  for (const box of boxes) { box.active = true; box.respawn = 0; }
  state.darts = [];
  state.slicks = [];
  state.particles = [];
  state.floaters = [];
  state.raceTime = 0;
  state.bestLap = Infinity;
  state.message = '';
  state.messageAge = 99;
  updateStandings();
  snapCameraToPlayer(0.72);
}

function snapCameraToPlayer(zoom) {
  state.camera.x = state.player.x + 120;
  state.camera.y = state.player.y - 40;
  state.camera.zoom = zoom;
}

function updateStandings() {
  state.standings = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  state.standings.forEach((kart, i) => { kart.position = i + 1; });
}

// ------------------------------------------------------------------ input

function playerInput() {
  let steer = 0;
  if (keys.has('arrowleft') || keys.has('a')) steer -= 1;
  if (keys.has('arrowright') || keys.has('d')) steer += 1;
  let throttle = keys.has('arrowup') || keys.has('w');
  let brake = keys.has('arrowdown') || keys.has('s');
  let drift = keys.has('shift');

  // Mouse driving: hold the button and point where the kart should go.
  if (mouse.down && state.phase === 'racing') {
    const screen = worldToScreen(state.player.x, state.player.y);
    const dx = mouse.x - screen.x;
    const dy = mouse.y - screen.y;
    if (Math.hypot(dx, dy) > 26) {
      const desired = Math.atan2(dy, dx);
      steer = clamp(wrapAngle(desired - state.player.heading) * 2.4, -1, 1);
      throttle = true;
      brake = false;
    }
  }
  if (mouse.rightDown) drift = true;
  return { steer, throttle, brake, drift };
}

function aiInput(kart) {
  const speed = Math.hypot(kart.vx, kart.vy);
  const lookahead = 130 + speed * 0.42;
  let offset = kart.aiOffset + Math.sin(state.time * 0.45 + kart.aiPhase) * 20;
  // Swerve around tea slicks sitting on the racing line.
  for (const slick of state.slicks) {
    if (dist2(kart.x, kart.y, slick.x, slick.y) < 190 ** 2) {
      const ahead = roadPoint(track, track.startS + kart.progress + lookahead, offset);
      if (dist2(ahead.x, ahead.y, slick.x, slick.y) < 120 ** 2) {
        offset += (offset >= 0 ? -1 : 1) * 58;
      }
    }
  }
  offset = clamp(offset, -64, 64);
  const target = roadPoint(track, track.startS + kart.progress + lookahead, offset);
  const desired = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = wrapAngle(desired - kart.heading);
  const curveAhead = sampleAt(track, track.startS + kart.progress + 190).curve;
  let targetSpeed = TOP_SPEED * kart.spec.skill * (1 - curveAhead * 1.15);
  // Gentle rubber-banding keeps the pack — and the comebacks — alive.
  const gap = state.player.progress - kart.progress;
  targetSpeed *= 1 + clamp(gap / 9000, -0.04, 0.055);
  if (kart.boostTime > 0) targetSpeed = BOOST_SPEED;
  return {
    steer: clamp(diff * 2.6, -1, 1),
    throttle: speed < targetSpeed,
    brake: speed > targetSpeed + 90,
    drift: curveAhead > 0.16 && speed > 330 && Math.abs(diff) > 0.24,
  };
}

// ---------------------------------------------------------------- physics

function surfaceAt(kart) {
  const lateral = Math.abs(lateralOffset(track, kart.x, kart.y, kart.trackIndex));
  if (lateral <= ROAD_HALF) return 'road';
  if (shortcutDistance(track, kart.x, kart.y) < 60) return 'gravel';
  return 'grass';
}

function driveKart(kart, input, dt) {
  const spinning = kart.spinTime > 0;
  if (spinning) {
    kart.spinTime -= dt;
    kart.spinVisual += dt * 11;
    if (kart.spinTime <= 0) { kart.spinVisual = 0; kart.invuln = 1.6; }
    input = { steer: 0, throttle: false, brake: true, drift: false };
  }
  kart.invuln = Math.max(0, kart.invuln - dt);
  kart.boostTime = Math.max(0, kart.boostTime - dt);
  kart.shieldTime = Math.max(0, kart.shieldTime - dt);
  kart.padCooldown = Math.max(0, kart.padCooldown - dt);
  kart.surface = surfaceAt(kart);

  const cos = Math.cos(kart.heading);
  const sin = Math.sin(kart.heading);
  let forward = kart.vx * cos + kart.vy * sin;
  let lateralVel = -kart.vx * sin + kart.vy * cos;

  const offroad = kart.surface !== 'road';
  let topSpeed = kart.boostTime > 0 ? BOOST_SPEED : TOP_SPEED;
  if (kart.surface === 'grass') topSpeed = Math.min(topSpeed, 265);
  if (kart.surface === 'gravel') topSpeed = Math.min(topSpeed, 415);

  // Steering bites harder with speed; drifting turns sharper still.
  const speedFactor = clamp(Math.abs(forward) / 240, 0, 1);
  const wantDrift = input.drift && Math.abs(input.steer) > 0.15 && forward > 250 && !spinning;
  if (wantDrift && !kart.drifting) kart.drifting = true;
  if (kart.drifting && (!input.drift || forward < 170)) {
    // Releasing a charged drift pays out the boost.
    if (kart.driftCharge >= 0.42) {
      kart.boostTime = Math.max(kart.boostTime, 0.55 + kart.driftCharge * 1.05);
      if (kart.isPlayer) sound.boost();
      spawnParticles('spark', kart.x, kart.y, 16,
        { colours: ['#ffd23f', '#fb8500', '#fff3d6'], speed: 150, life: 0.5, size: 4 });
      if (kart.isPlayer) floater('DRIFT BOOST!', kart.x, kart.y - 46, '#ffb703');
    }
    kart.drifting = false;
    kart.driftCharge = 0;
  }
  const turnRate = (kart.drifting ? 2.65 : 1.95) * speedFactor;
  kart.heading += input.steer * turnRate * dt * (forward < 0 ? -1 : 1);
  kart.steerVisual += (input.steer - kart.steerVisual) * Math.min(1, dt * 10);

  if (kart.drifting) {
    kart.driftCharge = Math.min(1.35, kart.driftCharge + dt * 0.62);
    const rearX = kart.x - cos * 18;
    const rearY = kart.y - sin * 18;
    spawnParticles('smoke', rearX, rearY, 2,
      { colour: 'rgba(235,230,245,0.55)', speed: 34, life: 0.75, size: 9, vx: -kart.vx * 0.12, vy: -kart.vy * 0.12 });
    if (kart.driftCharge > 0.42) {
      spawnParticles('spark', rearX, rearY, 2,
        { colours: kart.driftCharge > 0.95 ? ['#fb5607', '#ffd23f'] : ['#4cc9f0', '#aee9ff'],
          speed: 130, life: 0.32, size: 3.4 });
      if (kart.isPlayer && Math.random() < 0.4) {
        sound.driftSpark(Math.min(1, kart.driftCharge));
      }
    }
  }

  // Engine, brake/reverse, drag.
  if (input.throttle && !spinning) {
    const pull = (kart.boostTime > 0 ? 620 : 430) * (offroad ? 0.62 : 1);
    forward += pull * Math.max(0, 1 - forward / topSpeed) * dt;
  }
  if (input.brake) {
    if (forward > 24) forward -= 640 * dt;
    else forward = Math.max(-185, forward - 300 * dt);
  }
  forward -= forward * (offroad ? 0.55 : 0.16) * dt;
  if (!input.throttle && !input.brake) forward -= forward * 0.35 * dt;

  // Grip: velocity snaps toward the nose; drifting and gravel let it slide.
  const grip = kart.drifting ? 2.1 : kart.surface === 'gravel' ? 3.4 : kart.surface === 'grass' ? 5 : 9.5;
  lateralVel *= Math.exp(-grip * dt);

  const newCos = Math.cos(kart.heading);
  const newSin = Math.sin(kart.heading);
  kart.vx = newCos * forward - newSin * lateralVel;
  kart.vy = newSin * forward + newCos * lateralVel;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.x = clamp(kart.x, 40, 3440);
  kart.y = clamp(kart.y, 40, 2340);

  if (offroad && Math.abs(forward) > 180 && Math.random() < 0.55) {
    spawnParticles('dust', kart.x - cos * 16, kart.y - sin * 16, 1,
      { colour: kart.surface === 'grass' ? 'rgba(120,200,110,0.6)' : 'rgba(196,158,102,0.65)',
        speed: 46, life: 0.6, size: 7 });
  }
  if (kart.boostTime > 0 && Math.random() < 0.8) {
    spawnParticles('spark', kart.x - cos * 30, kart.y - sin * 30, 1,
      { colours: ['#ffd23f', '#fb8500'], speed: 40, life: 0.3, size: 4.4,
        vx: -kart.vx * 0.35, vy: -kart.vy * 0.35 });
  }

  updateProgress(kart, dt);
  checkPadsAndBoxes(kart);
}

function updateProgress(kart, dt) {
  kart.trackIndex = nearestIndex(track, kart.x, kart.y, kart.trackIndex);
  const s = track.points[kart.trackIndex].s;
  const rel = ((s - track.startS) % track.length + track.length) % track.length;
  let delta = rel - kart.prevRel;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  delta = clamp(delta, -70, 70);
  const beforeLap = Math.floor(kart.progress / track.length);
  kart.progress += delta;
  kart.prevRel = rel;
  const afterLap = Math.floor(kart.progress / track.length);
  kart.lap = clamp(afterLap + 1, 1, TOTAL_LAPS);

  if (afterLap > beforeLap && kart.progress > 0 && !kart.finished) {
    const lapTime = state.raceTime - kart.lapStart;
    kart.lapStart = state.raceTime;
    if (lapTime > 8) kart.bestLap = Math.min(kart.bestLap, lapTime);
    if (kart.isPlayer) {
      state.bestLap = kart.bestLap;
      if (afterLap >= TOTAL_LAPS) finishKart(kart);
      else if (afterLap === TOTAL_LAPS - 1) { banner('🔔 FINAL LAP!'); sound.lapBell(true); }
      else { banner(`LAP ${afterLap + 1}!`); sound.lapBell(false); }
    } else if (afterLap >= TOTAL_LAPS) {
      finishKart(kart);
    }
  }

  // Wrong-way warning for the player.
  if (kart.isPlayer && state.phase === 'racing') {
    kart.wrongWayCooldown -= dt;
    const p = track.points[kart.trackIndex];
    const facing = Math.cos(kart.heading) * p.tx + Math.sin(kart.heading) * p.ty;
    const speed = Math.hypot(kart.vx, kart.vy);
    if (facing < -0.45 && speed > 130 && kart.wrongWayCooldown <= 0) {
      banner('⚠ WRONG WAY!');
      kart.wrongWayCooldown = 4;
    }
  }
}

function finishKart(kart) {
  kart.finished = true;
  kart.finishTime = state.raceTime;
  kart.lap = TOTAL_LAPS;
  updateStandings();
  if (kart.isPlayer) {
    state.phase = 'finished';
    banner(kart.position === 1 ? '🏆 YOU WIN!' : `🏁 ${ordinal(kart.position).toUpperCase()} PLACE!`);
    sound.fanfare(kart.position === 1);
    spawnParticles('confetti', kart.x, kart.y - 30, 130,
      { colours: ['#ffd23f', '#ef476f', '#4cc9f0', '#06d6a0', '#ff9f1c'],
        speed: 260, life: 1.9, size: 6 });
    setStatus(`Finished ${ordinal(kart.position)} of ${state.karts.length}.`);
  }
}

function checkPadsAndBoxes(kart) {
  if (kart.padCooldown <= 0) {
    for (const pad of pads) {
      if (dist2(kart.x, kart.y, pad.x, pad.y) < 46 ** 2) {
        kart.boostTime = Math.max(kart.boostTime, 0.95);
        kart.padCooldown = 1.4;
        if (kart.isPlayer) { sound.boost(); floater('BOOST PAD!', kart.x, kart.y - 46, '#ffd23f'); }
        spawnParticles('spark', kart.x, kart.y, 12,
          { colours: ['#ffd23f', '#ff9f1c'], speed: 140, life: 0.4, size: 4 });
        break;
      }
    }
  }
  if (!kart.item && kart.roulette <= 0 && !kart.finished) {
    for (const box of boxes) {
      if (box.active && dist2(kart.x, kart.y, box.x, box.y) < 42 ** 2) {
        box.active = false;
        box.respawn = 6;
        kart.roulette = 0.75;
        kart.rouletteTick = 0;
        kart.item = ITEMS.boost;
        if (kart.isPlayer) sound.pickup();
        spawnParticles('spark', box.x, box.y, 18,
          { colours: ['#ffd23f', '#fff3d6', '#ffb703'], speed: 170, life: 0.55, size: 4.5 });
        break;
      }
    }
  }
}

// ------------------------------------------------------------------ items

function updateRoulette(kart, dt) {
  if (kart.roulette <= 0) return;
  kart.roulette -= dt;
  kart.rouletteTick -= dt;
  const ids = Object.keys(ITEMS);
  if (kart.rouletteTick <= 0) {
    kart.rouletteTick = 0.09;
    kart.item = ITEMS[ids[Math.floor(Math.random() * ids.length)]];
  }
  if (kart.roulette <= 0) {
    kart.item = rollItem(kart.position, state.karts.length);
    kart.aiUseAt = state.time + 1.4 + Math.random() * 3.6;
    if (kart.isPlayer) {
      sound.itemReady();
      floater(kart.item.name.toUpperCase() + '!', kart.x, kart.y - 52, kart.item.colour);
    }
  }
}

function useItem(kart) {
  if (!kart.item || kart.roulette > 0 || kart.spinTime > 0) return;
  const item = kart.item;
  kart.item = null;
  if (item.id === 'boost') {
    kart.boostTime = Math.max(kart.boostTime, 1.7);
    if (kart.isPlayer) sound.boost();
  } else if (item.id === 'shield') {
    kart.shieldTime = 9;
    if (kart.isPlayer) sound.shieldUp();
  } else if (item.id === 'dart') {
    const ahead = state.karts
      .filter((k) => k !== kart && !k.finished && k.progress > kart.progress + 12)
      .sort((a, b) => a.progress - b.progress)[0] ?? null;
    state.darts.push({
      x: kart.x + Math.cos(kart.heading) * 36,
      y: kart.y + Math.sin(kart.heading) * 36,
      heading: kart.heading, owner: kart, target: ahead, life: 6.5,
    });
    if (kart.isPlayer) sound.dartLaunch();
  } else if (item.id === 'slick') {
    state.slicks.push({
      x: kart.x - Math.cos(kart.heading) * 48,
      y: kart.y - Math.sin(kart.heading) * 48,
      angle: kart.heading, owner: kart, age: 0, phase: Math.random() * 6,
    });
    if (kart.isPlayer) sound.slickDrop();
  }
}

function hitKart(kart, source) {
  if (kart.spinTime > 0 || kart.invuln > 0 || kart.finished) return false;
  if (kart.shieldTime > 0) {
    kart.shieldTime = 0;
    kart.invuln = 1.4;
    spawnParticles('spark', kart.x, kart.y, 20,
      { colours: ['#aee9ff', '#ffffff'], speed: 190, life: 0.5, size: 4 });
    if (kart.isPlayer) { sound.shieldBlock(); floater('SHIELD BLOCKED IT!', kart.x, kart.y - 52, '#aee9ff'); }
    return true;
  }
  kart.spinTime = 1.15;
  kart.spinVisual = 0;
  kart.boostTime = 0;
  kart.drifting = false;
  kart.driftCharge = 0;
  spawnParticles('star', kart.x, kart.y - 18, 10,
    { colours: ['#ffd23f', '#fff3d6'], speed: 90, life: 0.9, size: 5 });
  if (kart.isPlayer) {
    sound.spinOut();
    banner(source === 'slick' ? '🍵 TEA SLICK!' : '🎯 CINDER DART HIT!');
  } else if (source === 'dart') {
    floater(`${kart.spec.name} SPUN!`, kart.x, kart.y - 52, '#ef476f');
  }
  return true;
}

function updateProjectiles(dt) {
  for (const dart of state.darts) {
    dart.life -= dt;
    if (dart.target && !dart.target.finished) {
      const t = dart.target;
      const desired = Math.atan2(t.y + t.vy * 0.22 - dart.y, t.x + t.vx * 0.22 - dart.x);
      dart.heading += clamp(wrapAngle(desired - dart.heading), -3.4 * dt, 3.4 * dt);
    }
    dart.x += Math.cos(dart.heading) * 830 * dt;
    dart.y += Math.sin(dart.heading) * 830 * dt;
    if (Math.random() < 0.85) {
      spawnParticles('spark', dart.x, dart.y, 1,
        { colours: ['#ef476f', '#ffb703'], speed: 26, life: 0.34, size: 3.6 });
    }
    for (const kart of state.karts) {
      if (kart === dart.owner) continue;
      if (dist2(dart.x, dart.y, kart.x, kart.y) < 36 ** 2) {
        hitKart(kart, 'dart');
        dart.life = 0;
        break;
      }
    }
  }
  state.darts = state.darts.filter((d) => d.life > 0);

  for (const slick of state.slicks) {
    slick.age += dt;
    for (const kart of state.karts) {
      if (slick.age < 0.9 && kart === slick.owner) continue;
      if (dist2(slick.x, slick.y, kart.x, kart.y) < 38 ** 2 &&
          Math.hypot(kart.vx, kart.vy) > 90) {
        if (hitKart(kart, 'slick')) slick.age = 999; // consumed
      }
    }
  }
  state.slicks = state.slicks.filter((s) => s.age < 26);
}

function collideKarts() {
  const karts = state.karts;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 47) {
        const push = (47 - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const impulse = -rel * 0.55;
          a.vx -= nx * impulse; a.vy -= ny * impulse;
          b.vx += nx * impulse; b.vy += ny * impulse;
          if ((a.isPlayer || b.isPlayer) && rel < -130) sound.bump();
        }
      }
    }
  }
}

// -------------------------------------------------------------- game flow

function startCountdown() {
  resetRace();
  state.phase = 'countdown';
  state.countdownT = 3.6;
  state.lastCount = 4;
  setStatus('On the grid. Three, two, one…');
}

function toTitle() {
  resetRace();
  state.phase = 'title';
  setStatus('Lantern Drift title screen.');
}

function update(dt) {
  state.time += dt;
  state.messageAge += dt;
  for (const box of boxes) {
    if (!box.active) {
      box.respawn -= dt;
      if (box.respawn <= 0) box.active = true;
    }
  }
  updateParticles(dt);

  if (state.phase === 'title') {
    // Slow pan across the grid and gantry behind the title.
    const t = state.time * 0.11;
    state.camera.x = 880 + Math.sin(t) * 260;
    state.camera.y = 1830 + Math.cos(t * 0.8) * 90;
    state.camera.zoom += (0.74 - state.camera.zoom) * Math.min(1, dt * 2);
    return;
  }

  if (state.phase === 'countdown') {
    state.countdownT -= dt;
    const count = Math.ceil(state.countdownT - 0.6);
    if (count !== state.lastCount && count >= 0) {
      state.lastCount = count;
      sound.countdownBeep(count === 0);
    }
    // Karts shudder on the grid as drivers rev.
    for (const kart of state.karts) kart.steerVisual = Math.sin(state.time * 30 + kart.number) * 0.06;
    followCamera(dt, 0.78);
    if (state.countdownT <= 0.6) {
      state.phase = 'racing';
      state.raceTime = 0;
      for (const kart of state.karts) kart.lapStart = 0;
      banner('GO! GO! GO!');
      setStatus('Racing. Lap 1 of 3.');
    }
    return;
  }

  if (state.phase !== 'racing' && state.phase !== 'finished') return;

  if (state.phase === 'racing') state.raceTime += dt;
  else if (Math.random() < 0.25) {
    spawnParticles('confetti', state.player.x + (Math.random() - 0.5) * 500,
      state.player.y - 240, 3,
      { colours: ['#ffd23f', '#ef476f', '#4cc9f0', '#06d6a0'], speed: 60, life: 2.2, size: 6 });
  }

  for (const kart of state.karts) {
    updateRoulette(kart, dt);
    const input = kart.isPlayer && state.phase === 'racing'
      ? playerInput()
      : aiInput(kart);
    driveKart(kart, input, dt);
    // AI spends its item when the moment looks right.
    if (!kart.isPlayer && kart.item && kart.roulette <= 0 && state.time > kart.aiUseAt) {
      const id = kart.item.id;
      const someoneAhead = state.karts.some(
        (k) => k !== kart && k.progress > kart.progress && k.progress - kart.progress < 850);
      const someoneBehind = state.karts.some(
        (k) => k !== kart && kart.progress > k.progress && kart.progress - k.progress < 420);
      if (id === 'shield' || id === 'boost' ||
          (id === 'dart' && someoneAhead) ||
          (id === 'slick' && someoneBehind) ||
          state.time > kart.aiUseAt + 6) {
        useItem(kart);
      }
    }
  }
  collideKarts();
  updateProjectiles(dt);
  updateStandings();
  followCamera(dt);
}

function followCamera(dt, fixedZoom = null) {
  const player = state.player;
  const speed = Math.hypot(player.vx, player.vy);
  const targetX = player.x + player.vx * 0.34;
  const targetY = player.y + player.vy * 0.34;
  const ease = Math.min(1, dt * 4.2);
  state.camera.x += (targetX - state.camera.x) * ease;
  state.camera.y += (targetY - state.camera.y) * ease;
  const targetZoom = fixedZoom ??
    clamp(0.92 - speed / 5200 - (player.boostTime > 0 ? 0.05 : 0), 0.74, 0.92) *
    (viewH / 720);
  state.camera.zoom += (targetZoom - state.camera.zoom) * Math.min(1, dt * 2.4);
  // Keep the festival grounds filling the frame at the world edges.
  const halfW = viewW / 2 / state.camera.zoom;
  const halfH = viewH / 2 / state.camera.zoom;
  state.camera.x = clamp(state.camera.x, halfW, WORLD_W - halfW);
  state.camera.y = clamp(state.camera.y, halfH, WORLD_H - halfH);
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-1.6 * dt);
    p.vy *= Math.exp(-1.6 * dt);
    if (p.kind === 'confetti') {
      p.vy += 190 * dt;
      p.spin += dt * 7;
    }
    if (p.kind === 'smoke') p.size += dt * 16;
  }
  state.particles = state.particles.filter((p) => p.life < p.maxLife);
  for (const f of state.floaters) { f.age += dt; f.y -= dt * 44; }
  state.floaters = state.floaters.filter((f) => f.age < 1.7);
}

// ---------------------------------------------------------------- drawing

function worldToScreen(x, y) {
  return {
    x: viewW / 2 + (x - state.camera.x) * state.camera.zoom,
    y: viewH / 2 + (y - state.camera.y) * state.camera.zoom,
  };
}

function drawParticles(ctx2, kinds) {
  for (const p of state.particles) {
    if (!kinds.includes(p.kind)) continue;
    const alpha = 1 - p.life / p.maxLife;
    ctx2.save();
    ctx2.globalAlpha = Math.max(0, alpha);
    ctx2.fillStyle = p.colour;
    if (p.kind === 'confetti') {
      ctx2.translate(p.x, p.y);
      ctx2.rotate(p.spin);
      ctx2.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    } else if (p.kind === 'star') {
      ctx2.translate(p.x, p.y);
      ctx2.rotate(p.spin + state.time * 4);
      ctx2.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const a2 = a + Math.PI / 5;
        ctx2.lineTo(Math.cos(a) * p.size, Math.sin(a) * p.size);
        ctx2.lineTo(Math.cos(a2) * p.size * 0.45, Math.sin(a2) * p.size * 0.45);
      }
      ctx2.closePath();
      ctx2.fill();
    } else {
      ctx2.beginPath();
      ctx2.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? 1 : alpha * 0.7 + 0.3), 0, Math.PI * 2);
      ctx2.fill();
    }
    ctx2.restore();
  }
}

function draw() {
  // Dusk sky wash behind everything (visible past the world edge).
  const sky = ctx.createLinearGradient(0, 0, 0, viewH);
  sky.addColorStop(0, '#2a1450');
  sky.addColorStop(1, '#160b30');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, viewW, viewH);

  const cam = state.camera;
  ctx.save();
  ctx.translate(viewW / 2, viewH / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  const view = {
    x: cam.x - viewW / 2 / cam.zoom,
    y: cam.y - viewH / 2 / cam.zoom,
    w: viewW / cam.zoom,
    h: viewH / cam.zoom,
  };
  ctx.drawImage(staticWorld, 0, 0);
  drawLanterns(ctx, track, state.time, view);

  // Pulsing glow over boost pads.
  for (const pad of pads) {
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 5 + pad.x * 0.01);
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.fillStyle = `rgba(255,183,3,${0.10 + pulse * 0.14})`;
    ctx.beginPath();
    ctx.roundRect(-38, -34, 76, 68, 12);
    ctx.fill();
    ctx.restore();
  }

  for (const slick of state.slicks) drawSlick(ctx, slick, state.time);
  for (const box of boxes) {
    if (box.active) drawItemBox(ctx, box.x, box.y, state.time, box.phase);
  }
  drawParticles(ctx, ['smoke', 'dust']);
  for (const dart of state.darts) drawDart(ctx, dart, state.time);

  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, state.time);
  drawParticles(ctx, ['spark', 'star', 'confetti']);
  for (const kart of sorted) {
    if (kart.isPlayer || dist2(kart.x, kart.y, state.player.x, state.player.y) < 980 ** 2) {
      drawNameTag(ctx, kart, state.time, kart.isPlayer);
    }
  }
  drawGantry(ctx, track, state.time);

  for (const f of state.floaters) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - f.age / 1.7);
    ctx.font = '900 21px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(30,14,50,0.9)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }
  ctx.restore();

  // Gentle vignette for dusk mood.
  const vig = ctx.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.42,
    viewW / 2, viewH / 2, viewH * 0.95);
  vig.addColorStop(0, 'rgba(20,8,40,0)');
  vig.addColorStop(1, 'rgba(20,8,40,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, viewW, viewH);

  const hudState = {
    ...state,
    track,
    karts: state.karts,
    standings: state.standings,
    player: state.player,
    raceTime: state.raceTime,
    bestLap: state.bestLap,
    message: state.message,
    messageAge: state.messageAge,
    hoverId: state.hoverId,
    muted: state.muted,
    paintIndex: state.paintIndex,
    time: state.time,
    phase: state.phase,
  };

  if (state.phase === 'title') {
    drawTitle(ctx, viewW, viewH, hudState);
  } else if (state.phase === 'help') {
    if (state.helpReturn !== 'title') drawRaceHud(ctx, viewW, viewH, hudState);
    drawHelp(ctx, viewW, viewH, hudState);
  } else if (state.phase === 'paused') {
    drawRaceHud(ctx, viewW, viewH, hudState);
    drawPaused(ctx, viewW, viewH, hudState);
  } else if (state.phase === 'finished') {
    drawRaceHud(ctx, viewW, viewH, hudState);
    drawResults(ctx, viewW, viewH, hudState);
  } else {
    drawRaceHud(ctx, viewW, viewH, hudState);
    if (state.phase === 'countdown') {
      drawCountdown(ctx, viewW, viewH, Math.max(0, state.lastCount));
    }
  }
}

// ------------------------------------------------------------- interaction

function currentButtons() {
  if (state.phase === 'title') {
    return [...titleButtons(viewW, viewH), ...paintSwatches(viewW, viewH)];
  }
  if (state.phase === 'help') {
    const pw = Math.min(780, viewW - 60);
    const ph = Math.min(560, viewH - 60);
    void pw;
    return [{ id: 'close-help', x: viewW / 2 - 130, y: (viewH - ph) / 2 + ph - 74, w: 260, h: 52 }];
  }
  if (state.phase === 'paused') {
    return [
      { id: 'resume', x: viewW / 2 - 150, y: viewH / 2 - 40, w: 300, h: 56 },
      { id: 'restart', x: viewW / 2 - 150, y: viewH / 2 + 32, w: 300, h: 52 },
      { id: 'menu', x: viewW / 2 - 150, y: viewH / 2 + 98, w: 300, h: 52 },
    ];
  }
  if (state.phase === 'finished') return resultsButtons(viewW, viewH);
  if (state.phase === 'racing' || state.phase === 'countdown') return hudButtons(viewW);
  return [];
}

function activateButton(id) {
  sound.unlock();
  sound.click();
  if (id.startsWith('paint-')) {
    state.paintIndex = Number(id.slice(6));
    resetRace();
    state.phase = 'title';
    return;
  }
  switch (id) {
    case 'start': case 'again': case 'restart': startCountdown(); break;
    case 'help': state.helpReturn = state.phase; state.phase = 'help'; break;
    case 'close-help': state.phase = state.helpReturn; break;
    case 'pause': if (state.phase === 'racing') state.phase = 'paused'; break;
    case 'resume': state.phase = 'racing'; break;
    case 'menu': toTitle(); break;
    case 'mute': state.muted = sound.toggleMute(); break;
    default: break;
  }
}

canvas.addEventListener('mousemove', (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  const hit = currentButtons().find(
    (b) => mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h);
  state.hoverId = hit ? hit.id : null;
  canvas.style.cursor = hit ? 'pointer' : state.phase === 'racing' ? 'crosshair' : 'default';
});

canvas.addEventListener('mousedown', (e) => {
  sound.unlock();
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  if (e.button === 2) { mouse.rightDown = true; return; }
  const hit = currentButtons().find(
    (b) => mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h);
  if (hit) { activateButton(hit.id); return; }
  // Clicking the item slot fires the item; elsewhere the mouse steers.
  if (state.phase === 'racing' &&
      mouse.x >= 18 && mouse.x <= 128 && mouse.y >= viewH - 128 && mouse.y <= viewH - 18) {
    useItem(state.player);
    return;
  }
  mouse.down = true;
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 2) mouse.rightDown = false;
  else mouse.down = false;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
    e.preventDefault();
  }
  sound.unlock();
  keys.add(key === ' ' ? 'space' : key);
  if (e.repeat) return;
  if (key === ' ' || key === 'e') {
    if (state.phase === 'racing') useItem(state.player);
    else if (state.phase === 'title') startCountdown();
    else if (state.phase === 'finished') startCountdown();
  }
  if (key === 'enter' && state.phase === 'title') startCountdown();
  if (key === 'p' || key === 'escape') {
    if (state.phase === 'racing') state.phase = 'paused';
    else if (state.phase === 'paused') state.phase = 'racing';
    else if (state.phase === 'help') state.phase = state.helpReturn;
  }
  if (key === 'r' && ['racing', 'paused', 'finished'].includes(state.phase)) startCountdown();
  if (key === 'm') state.muted = sound.toggleMute();
  if (key === 'h') {
    if (state.phase === 'help') state.phase = state.helpReturn;
    else { state.helpReturn = state.phase; state.phase = 'help'; }
  }
  if (state.phase === 'title' && key >= '1' && key <= '6') {
    state.paintIndex = Number(key) - 1;
    resetRace();
    state.phase = 'title';
  }
});
window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  keys.delete(key === ' ' ? 'space' : key);
});

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// --------------------------------------------------------- screenshot set-ups
// Deterministic scenes for the entry screenshots (?shot=grid|race|drift|
// finish): real game state, rendered by the same code, physics frozen.

function setupShot(name) {
  state.shot = name;
  resetRace();
  const L = track.length;
  const k = state.karts;
  if (name === 'grid') {
    // The launch: whole grid under the gantry, flames lit, GO banner.
    GRID_ORDER.forEach((kartIndex, slot) => {
      const row = Math.floor(slot / 2);
      const lateral = slot % 2 === 0 ? -48 : 48;
      const kart = k[kartIndex];
      placeKart(kart, -52 - row * 92 - (slot % 2) * 5, lateral, 310);
      kart.steerVisual = (slot % 2 ? -1 : 1) * 0.12;
      if (kart.isPlayer || slot < 2) kart.boostTime = 1.2;
    });
    state.phase = 'racing';
    state.raceTime = 0.4;
    banner('GO!');
    state.messageAge = 0.35;
    const gridCentre = roadPoint(track, track.startS - 140, 0);
    state.camera.x = gridCentre.x + 150;
    state.camera.y = gridCentre.y - 70;
    state.camera.zoom = 0.84;
    spawnParticles('smoke', state.player.x - 60, state.player.y + 30, 14,
      { colour: 'rgba(235,230,245,0.5)', speed: 60, life: 1.1, size: 11 });
  } else if (name === 'race') {
    // Lap 2, third place, dart in hand, item row dead ahead.
    const base = L + 0.438 * L;
    const layout = [
      [1, 260, -30, 520], [7, 150, 34, 535], [0, 0, -14, 548],
      [3, -170, 40, 528], [2, -330, -44, 515], [5, -520, 18, 505],
      [4, -760, -20, 498], [6, -980, 42, 486],
    ];
    for (const [idx, off, lat, speed] of layout) placeKart(k[idx], base + off, lat, speed);
    k[0].item = ITEMS.dart;
    k[7].shieldTime = 6;
    k[3].item = ITEMS.boost;
    state.slicks.push({
      x: k[2].x - Math.cos(k[2].heading) * 90,
      y: k[2].y - Math.sin(k[2].heading) * 90,
      angle: k[2].heading, owner: k[2], age: 3, phase: 1.2,
    });
    state.phase = 'racing';
    state.raceTime = 34.6;
    state.bestLap = 21.4;
    state.player.bestLap = 21.4;
    state.message = '';
    state.messageAge = 99;
    state.camera.x = state.player.x + Math.cos(state.player.heading) * 130 - 150;
    state.camera.y = state.player.y + Math.sin(state.player.heading) * 130 + 64;
    state.camera.zoom = 0.82;
  } else if (name === 'drift') {
    // Full-charge drift through the northern hairpin, sparks flying.
    const base = L + 0.585 * L;
    const layout = [
      [7, 210, -26, 470], [0, 0, 30, 505], [1, -190, -38, 488],
      [3, -420, 24, 476], [2, -650, -16, 462], [5, -900, 40, 450],
      [4, -1150, -30, 441], [6, -1420, 12, 430],
    ];
    for (const [idx, off, lat, speed] of layout) placeKart(k[idx], base + off, lat, speed);
    const player = state.player;
    player.heading += 0.52;               // nose turned into the slide
    player.drifting = true;
    player.driftCharge = 1.18;
    player.steerVisual = 0.9;
    player.item = ITEMS.shield;
    player.boostTime = 0.9;
    state.phase = 'racing';
    state.raceTime = 45.3;
    state.bestLap = 21.1;
    player.bestLap = 21.1;
    for (let i = 0; i < 26; i++) {
      const back = i * 7;
      spawnParticles('smoke',
        player.x - Math.cos(player.heading - 0.4) * back + (Math.random() - 0.5) * 22,
        player.y - Math.sin(player.heading - 0.4) * back + (Math.random() - 0.5) * 22,
        1, { colour: 'rgba(235,230,245,0.55)', speed: 22, life: 1.2, size: 12 });
      spawnParticles('spark',
        player.x - Math.cos(player.heading) * back * 0.8,
        player.y - Math.sin(player.heading) * back * 0.8,
        1, { colours: ['#fb5607', '#ffd23f', '#fff3d6'], speed: 70, life: 0.7, size: 4 });
    }
    floater('DRIFT BOOST READY!', player.x, player.y - 58, '#ffb703');
    state.camera.x = player.x + 90;
    state.camera.y = player.y + 46;
    state.camera.zoom = 0.88;
  } else if (name === 'finish') {
    // Across the line first: chequered flag, confetti, trophy standings.
    const base = TOTAL_LAPS * L + 130;
    const layout = [
      [0, 0, -8, 540], [7, -240, 36, 528], [1, -430, -40, 519],
      [3, -660, 22, 508], [2, -920, -28, 497], [5, -1180, 44, 488],
      [4, -1480, -14, 477], [6, -1790, 30, 466],
    ];
    for (const [idx, off, lat, speed] of layout) placeKart(k[idx], base + off, lat, speed);
    const times = [64.8, 65.9, 66.7, 67.6, 68.4, 69.3, 70.5, 71.8];
    layout.forEach(([idx], i) => {
      k[idx].finished = true;
      k[idx].finishTime = times[i];
      k[idx].lap = TOTAL_LAPS;
    });
    state.player.boostTime = 1.4;
    state.phase = 'finished';
    state.raceTime = 64.8;
    state.bestLap = 20.9;
    state.player.bestLap = 20.9;
    banner('🏆 YOU WIN!');
    state.messageAge = 0.5;
    spawnParticles('confetti', state.player.x, state.player.y - 60, 150,
      { colours: ['#ffd23f', '#ef476f', '#4cc9f0', '#06d6a0', '#ff9f1c'],
        speed: 300, life: 2.4, size: 6.5 });
    state.camera.x = state.player.x + 60;
    state.camera.y = state.player.y;
    state.camera.zoom = 0.82;
  }
  updateStandings();
}

// ------------------------------------------------------------------- loop

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
if (shotName && ['grid', 'race', 'drift', 'finish'].includes(shotName)) {
  setupShot(shotName);
} else {
  toTitle();
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = clamp((now - lastTimestamp) / 1000, 0, 0.05);
  lastTimestamp = now;
  if (state.shot) {
    // Frozen scene, living surface: lanterns flicker, particles settle.
    state.time += dt;
    updateParticles(dt);
  } else if (state.phase !== 'paused' && state.phase !== 'help') {
    update(dt);
  } else {
    state.time += dt * 0.25;
  }
  const playerSpeed = Math.hypot(state.player.vx, state.player.vy);
  sound.setEngine(
    clamp(playerSpeed / BOOST_SPEED, 0, 1),
    playerInput().throttle ? 1 : 0.25,
    state.phase === 'racing' || state.phase === 'countdown');
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
