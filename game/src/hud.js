// hud.js — everything drawn over the race: lap and position plates,
// item slot, speedo and drift meter, standings ticker, minimap,
// countdown lights, banners, and the title / help / results panels.
// Buttons are laid out here so main.js can hit-test the same rects.

import { drawItemIcon } from './items.js';
import { PLAYER_PAINTS } from './karts.js';
import { WORLD_W, WORLD_H, TOTAL_LAPS } from './track.js';

export const FONT = '"Trebuchet MS", Verdana, Geneva, sans-serif';

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function ordinal(n) {
  const suffix = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (suffix[(v - 20) % 10] || suffix[v] || suffix[0]);
}

function plate(ctx, x, y, w, h, fill = 'rgba(24,18,46,0.82)') {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 5, w, h, 14);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,63,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function label(ctx, text, x, y, size, colour, align = 'left', weight = 800) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** Clickable rects during the race (top-right corner cluster). */
export function hudButtons(w) {
  return [
    { id: 'pause', x: w - 196, y: 176, w: 52, h: 40, text: '❚❚' },
    { id: 'help', x: w - 136, y: 176, w: 52, h: 40, text: '?' },
    { id: 'mute', x: w - 76, y: 176, w: 52, h: 40, text: '♪' },
  ];
}

export function titleButtons(w, h) {
  const cx = w / 2;
  return [
    { id: 'start', x: cx - 170, y: h - 196, w: 340, h: 64, text: '🏁  START RACE' },
    { id: 'help', x: cx - 170, y: h - 118, w: 340, h: 46, text: 'HOW TO PLAY' },
  ];
}

export function paintSwatches(w, h) {
  const cx = w / 2;
  return PLAYER_PAINTS.map((paint, i) => ({
    id: `paint-${i}`, index: i,
    x: cx - 165 + i * 56, y: h - 268, w: 46, h: 46,
  }));
}

export function resultsButtons(w, h) {
  const cx = w / 2;
  return [
    { id: 'again', x: cx - 250, y: h - 108, w: 240, h: 56, text: '↻  RACE AGAIN' },
    { id: 'menu', x: cx + 10, y: h - 108, w: 240, h: 56, text: 'TITLE SCREEN' },
  ];
}

export function drawButton(ctx, btn, hovered, primary = false) {
  ctx.save();
  const grad = ctx.createLinearGradient(0, btn.y, 0, btn.y + btn.h);
  if (primary) {
    grad.addColorStop(0, hovered ? '#ffd95e' : '#ffbe28');
    grad.addColorStop(1, hovered ? '#ff9f1c' : '#fb8500');
  } else {
    grad.addColorStop(0, hovered ? 'rgba(66,50,110,0.95)' : 'rgba(38,28,74,0.92)');
    grad.addColorStop(1, hovered ? 'rgba(48,34,88,0.95)' : 'rgba(26,18,54,0.92)');
  }
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.roundRect(btn.x + 3, btn.y + 5, btn.w, btn.h, 14);
  ctx.fill();
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 14);
  ctx.fill();
  ctx.strokeStyle = primary ? '#fff3d6' : 'rgba(255,209,63,0.7)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  label(ctx, btn.text, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1,
    btn.h > 50 ? 25 : 19, primary ? '#4a2400' : '#fff3d6', 'center', 900);
  ctx.restore();
}

// ------------------------------------------------------------------- HUD

export function drawRaceHud(ctx, w, h, state) {
  const { player, standings, raceTime, bestLap, message, messageAge } = state;

  // Lap + position plate, top-left — the two numbers a racer lives by.
  plate(ctx, 18, 16, 252, 104);
  label(ctx, 'LAP', 38, 44, 19, '#ffd23f');
  label(ctx, `${Math.min(player.lap, TOTAL_LAPS)} / ${TOTAL_LAPS}`, 96, 46, 40, '#ffffff', 'left', 900);
  label(ctx, 'POSITION', 38, 90, 17, '#ffd23f');
  label(ctx, `${ordinal(player.position)}`, 150, 92, 36, '#ffffff', 'left', 900);
  label(ctx, `of ${standings.length}`, 216, 94, 17, '#cfc6ea');

  // Standings ticker under the lap plate.
  plate(ctx, 18, 132, 196, 30 + standings.length * 25);
  label(ctx, 'STANDINGS', 34, 150, 14, '#ffd23f');
  standings.forEach((kart, i) => {
    const y = 178 + i * 25;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,190,40,0.28)';
      ctx.beginPath();
      ctx.roundRect(26, y - 11, 180, 22, 7);
      ctx.fill();
    }
    label(ctx, `${i + 1}`, 40, y, 15, '#cfc6ea', 'center');
    ctx.fillStyle = kart.spec.body;
    ctx.beginPath();
    ctx.arc(60, y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    label(ctx, kart.spec.name, 74, y, 15, kart.isPlayer ? '#ffe29a' : '#f3efff');
    if (kart.finished) label(ctx, '🏁', 196, y, 14, '#ffffff', 'center');
  });

  // Race clock, top-centre.
  plate(ctx, w / 2 - 128, 16, 256, 66);
  label(ctx, 'TIME', w / 2 - 104, 38, 14, '#ffd23f');
  label(ctx, formatTime(raceTime), w / 2 - 104, 62, 27, '#ffffff', 'left', 900);
  label(ctx, 'BEST LAP', w / 2 + 34, 38, 14, '#ffd23f');
  label(ctx, formatTime(bestLap), w / 2 + 34, 62, 22, '#aee9ff', 'left', 900);

  drawMinimap(ctx, w, state);
  for (const btn of hudButtons(w)) {
    drawButton(ctx, { ...btn, text: btn.id === 'mute' && state.muted ? '✕' : btn.text },
      state.hoverId === btn.id);
  }

  // Item slot, bottom-left: big icon, name, and how to fire it.
  const slotX = 18;
  const slotY = h - 128;
  plate(ctx, slotX, slotY, 110, 110,
    player.item ? 'rgba(58,30,8,0.88)' : 'rgba(24,18,46,0.78)');
  label(ctx, 'ITEM', slotX + 55, slotY + 17, 14, '#ffd23f', 'center');
  if (player.item) {
    const bounce = 1 + Math.sin(state.time * 6) * 0.05;
    ctx.save();
    ctx.translate(slotX + 55, slotY + 58);
    ctx.scale(bounce, bounce);
    drawItemIcon(ctx, player.item.id, 0, 0, 58);
    ctx.restore();
    label(ctx, player.item.name.toUpperCase(), slotX + 55, slotY + 95, 12.5, '#ffe29a', 'center');
    label(ctx, 'SPACE / CLICK', slotX + 55, slotY + 124, 13, '#ffffff', 'center');
  } else {
    label(ctx, '?', slotX + 55, slotY + 60, 44, 'rgba(255,243,214,0.35)', 'center', 900);
    label(ctx, 'GRAB A BOX', slotX + 55, slotY + 95, 12.5, '#cfc6ea', 'center');
  }
  if (player.shieldTime > 0) {
    label(ctx, '🛡 SHIELD UP', slotX + 55, slotY - 16, 15, '#aee9ff', 'center');
  }

  // Speedo + drift charge, bottom-right.
  const speedKmh = Math.round(Math.hypot(player.vx, player.vy) * 0.36);
  plate(ctx, w - 236, h - 128, 218, 110);
  label(ctx, `${speedKmh}`, w - 196, h - 88, 46, '#ffffff', 'left', 900);
  label(ctx, 'km/h', w - 96, h - 76, 17, '#cfc6ea');
  label(ctx, player.boostTime > 0 ? '🔥 BOOST!' : 'DRIFT CHARGE',
    w - 214, h - 52, 14, player.boostTime > 0 ? '#ffb703' : '#ffd23f');
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.roundRect(w - 214, h - 42, 176, 14, 7);
  ctx.fill();
  const charge = Math.min(1, player.driftCharge);
  if (charge > 0.02 || player.boostTime > 0) {
    const grad = ctx.createLinearGradient(w - 214, 0, w - 38, 0);
    grad.addColorStop(0, '#4cc9f0');
    grad.addColorStop(0.6, '#ffd23f');
    grad.addColorStop(1, '#fb5607');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(w - 214, h - 42, 176 * (player.boostTime > 0 ? 1 : charge), 14, 7);
    ctx.fill();
  }

  // Controls reminder, bottom-centre, fading after the start.
  if (raceTime < 14 && state.phase === 'racing') {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, (14 - raceTime) / 3));
    label(ctx, 'WASD / ←↑↓→ drive · SHIFT drift · SPACE item · hold mouse to steer',
      w / 2, h - 24, 16, 'rgba(255,246,224,0.92)', 'center');
    ctx.restore();
  }

  // Centre banner messages: LAP 2!, FINAL LAP!, WRONG WAY…
  if (message && messageAge < 2.4) {
    const pop = messageAge < 0.22 ? 0.7 + (messageAge / 0.22) * 0.3 : 1;
    const alpha = messageAge > 1.9 ? 1 - (messageAge - 1.9) / 0.5 : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(w / 2, h * 0.30);
    ctx.scale(pop, pop);
    ctx.font = `900 58px ${FONT}`;
    const tw = ctx.measureText(message).width;
    plate(ctx, -tw / 2 - 34, -46, tw + 68, 92, 'rgba(90,16,52,0.88)');
    label(ctx, message, 0, 2, 58, '#ffe29a', 'center', 900);
    ctx.restore();
  }
}

function drawMinimap(ctx, w, state) {
  const mw = 196;
  const mh = 142;
  const x = w - mw - 18;
  const y = 16;
  plate(ctx, x, y, mw, mh, 'rgba(16,26,34,0.85)');
  label(ctx, 'EMBERFALL CIRCUIT', x + mw / 2, y + 15, 12, '#ffd23f', 'center');
  const sx = (mw - 22) / WORLD_W;
  const sy = (mh - 42) / WORLD_H;
  const scale = Math.min(sx, sy);
  const ox = x + (mw - WORLD_W * scale) / 2;
  const oy = y + 28 + (mh - 42 - WORLD_H * scale) / 2;
  const pts = state.track.points;
  ctx.save();
  ctx.strokeStyle = '#8d99c9';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= pts.length; i += 3) {
    const p = pts[i % pts.length];
    const px = ox + p.x * scale;
    const py = oy + p.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#e8ecff';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  // Start tick.
  const start = pts[state.track.startIndex];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ox + start.x * scale - 3, oy + start.y * scale - 3, 6, 6);
  // Racers as coloured dots; the player ringed in white.
  for (const kart of state.karts) {
    const px = ox + kart.x * scale;
    const py = oy + kart.y * scale;
    ctx.fillStyle = kart.spec.body;
    ctx.beginPath();
    ctx.arc(px, py, kart.isPlayer ? 5.4 : 4.2, 0, Math.PI * 2);
    ctx.fill();
    if (kart.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------- overlays

export function drawCountdown(ctx, w, h, count) {
  // Three lanterns over the grid: red, amber, green.
  const cx = w / 2;
  const y = 128;
  plate(ctx, cx - 118, y - 40, 236, 80, 'rgba(24,18,46,0.88)');
  const lit = count >= 3 ? 0 : count === 2 ? 1 : count === 1 ? 2 : 3;
  const colours = ['#ef476f', '#ffb703', '#06d6a0'];
  for (let i = 0; i < 3; i++) {
    const x = cx - 68 + i * 68;
    const on = lit > i || count === 0;
    if (on) {
      const glow = ctx.createRadialGradient(x, y, 4, x, y, 44);
      glow.addColorStop(0, colours[i]);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = on ? colours[i] : 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.arc(x, y, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,243,214,0.8)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  const text = count > 0 ? String(count) : 'GO!';
  ctx.save();
  ctx.font = `900 96px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(40,10,50,0.9)';
  ctx.strokeText(text, cx, h * 0.42);
  ctx.fillStyle = count > 0 ? '#ffe29a' : '#7bf1a8';
  ctx.fillText(text, cx, h * 0.42);
  ctx.restore();
}

export function drawTitle(ctx, w, h, state) {
  const cx = w / 2;
  // Dusk veil so the grid scene glows through behind the title.
  const veil = ctx.createLinearGradient(0, 0, 0, h);
  veil.addColorStop(0, 'rgba(26,10,48,0.62)');
  veil.addColorStop(0.55, 'rgba(26,10,48,0.28)');
  veil.addColorStop(1, 'rgba(26,10,48,0.72)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, w, h);

  label(ctx, '🏮 THE EMBERFALL FESTIVAL PRESENTS 🏮', cx, 62, 19, '#ffd23f', 'center');
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 92px ${FONT}`;
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(58,16,64,0.95)';
  ctx.strokeText('LANTERN DRIFT', cx, 132);
  const grad = ctx.createLinearGradient(0, 92, 0, 172);
  grad.addColorStop(0, '#fff3d6');
  grad.addColorStop(0.55, '#ffd23f');
  grad.addColorStop(1, '#fb8500');
  ctx.fillStyle = grad;
  ctx.fillText('LANTERN DRIFT', cx, 132);
  ctx.restore();
  label(ctx, 'EMBERFALL KART CUP · 8 RACERS · 3 LAPS · ONE LANTERN TROPHY',
    cx, 192, 20, '#ffe9f3', 'center', 900);
  label(ctx, 'Drift the hairpins, grab the glowing item boxes, and cross the line first.',
    cx, 224, 18, '#e6defc', 'center', 600);

  // Paint picker.
  label(ctx, `YOUR KART — ${PLAYER_PAINTS[state.paintIndex].label.toUpperCase()}`,
    cx, h - 292, 16, '#ffd23f', 'center');
  for (const sw of paintSwatches(w, h)) {
    const paint = PLAYER_PAINTS[sw.index];
    ctx.save();
    ctx.fillStyle = paint.body;
    ctx.beginPath();
    ctx.roundRect(sw.x, sw.y, sw.w, sw.h, 11);
    ctx.fill();
    ctx.fillStyle = paint.trim;
    ctx.beginPath();
    ctx.roundRect(sw.x, sw.y + sw.h - 15, sw.w, 15, 7);
    ctx.fill();
    ctx.strokeStyle = sw.index === state.paintIndex ? '#ffffff' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = sw.index === state.paintIndex ? 4 : 2;
    ctx.beginPath();
    ctx.roundRect(sw.x, sw.y, sw.w, sw.h, 11);
    ctx.stroke();
    ctx.restore();
  }
  for (const btn of titleButtons(w, h)) {
    drawButton(ctx, btn, state.hoverId === btn.id, btn.id === 'start');
  }
  label(ctx, 'Keyboard + mouse · WASD drive · SHIFT drift · SPACE item',
    cx, h - 34, 15, 'rgba(255,246,224,0.85)', 'center', 600);
}

export function drawHelp(ctx, w, h, state) {
  ctx.fillStyle = 'rgba(14,8,34,0.78)';
  ctx.fillRect(0, 0, w, h);
  const pw = Math.min(780, w - 60);
  const ph = Math.min(560, h - 60);
  const x = (w - pw) / 2;
  const y = (h - ph) / 2;
  plate(ctx, x, y, pw, ph, 'rgba(30,20,64,0.97)');
  label(ctx, 'HOW TO PLAY', w / 2, y + 44, 34, '#ffd23f', 'center', 900);
  const rows = [
    ['Drive', 'W A S D or ← ↑ ↓ →  ·  or hold the mouse and point where to steer'],
    ['Drift', 'Hold SHIFT (or right mouse) through a bend, release for a boost'],
    ['Item', 'SPACE, E, or click the item slot — boxes refill as you race'],
    ['Pause', 'P or ESC · R restarts · M mutes'],
    ['', ''],
    ['🔥 Ember Boost', 'A burst of speed — chain it with a drift boost.'],
    ['🏮 Lantern Shield', 'Blocks one dart or slick. Leaders draw these.'],
    ['🎯 Cinder Dart', 'Hunts the kart ahead and spins it exactly once.'],
    ['🍵 Tea Slick', 'Drop it on the racing line behind you.'],
    ['', ''],
    ['Local knowledge', 'Orange chevron pads fling you forward. The dusty gravel'],
    ['', 'cut across the river bend is shorter but loose — brave it.'],
    ['', 'Grass and gravel slow you; the tarmac is king.'],
  ];
  rows.forEach(([key, text], i) => {
    const ry = y + 96 + i * 33;
    if (key) label(ctx, key, x + 44, ry, 18, '#ffe29a');
    label(ctx, text, x + 238, ry, 17.5, '#f3efff', 'left', 600);
  });
  const btn = { id: 'close-help', x: w / 2 - 130, y: y + ph - 74, w: 260, h: 52, text: 'BACK TO RACING' };
  drawButton(ctx, btn, state.hoverId === btn.id, true);
  return btn;
}

export function drawResults(ctx, w, h, state) {
  const { standings, player, raceTime, bestLap } = state;
  ctx.fillStyle = 'rgba(14,8,34,0.55)';
  ctx.fillRect(0, 0, w, h);
  const pw = 620;
  const ph = 470;
  const x = (w - pw) / 2;
  const y = Math.max(26, (h - ph) / 2 - 46);
  plate(ctx, x, y, pw, ph, 'rgba(30,20,64,0.96)');
  const won = player.position === 1;
  label(ctx, won ? '🏆 YOU WIN THE LANTERN TROPHY!' : `🏁 ${ordinal(player.position).toUpperCase()} PLACE`,
    w / 2, y + 46, 33, won ? '#ffd23f' : '#ffffff', 'center', 900);
  label(ctx, `Your time ${formatTime(player.finishTime ?? raceTime)} · best lap ${formatTime(bestLap)}`,
    w / 2, y + 84, 17, '#cfc6ea', 'center', 600);
  standings.forEach((kart, i) => {
    const ry = y + 128 + i * 40;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,190,40,0.26)';
      ctx.beginPath();
      ctx.roundRect(x + 26, ry - 17, pw - 52, 35, 9);
      ctx.fill();
    }
    label(ctx, ordinal(i + 1), x + 78, ry, 20, i === 0 ? '#ffd23f' : '#cfc6ea', 'center', 900);
    ctx.fillStyle = kart.spec.body;
    ctx.beginPath();
    ctx.arc(x + 128, ry, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
    label(ctx, kart.isPlayer ? 'YOU' : kart.spec.name, x + 150, ry, 20,
      kart.isPlayer ? '#ffe29a' : '#f3efff', 'left', 900);
    const gap = kart.finishTime != null && standings[0].finishTime != null
      ? (i === 0 ? formatTime(kart.finishTime) : `+${(kart.finishTime - standings[0].finishTime).toFixed(1)}s`)
      : (kart.finished ? 'finished' : `lap ${Math.min(kart.lap, TOTAL_LAPS)}`);
    label(ctx, gap, x + pw - 44, ry, 18, '#aee9ff', 'right', 700);
  });
  for (const btn of resultsButtons(w, h)) {
    drawButton(ctx, btn, state.hoverId === btn.id, btn.id === 'again');
  }
}

export function drawPaused(ctx, w, h, state) {
  ctx.fillStyle = 'rgba(14,8,34,0.66)';
  ctx.fillRect(0, 0, w, h);
  label(ctx, '⏸ PAUSED', w / 2, h / 2 - 90, 52, '#ffe29a', 'center', 900);
  const buttons = [
    { id: 'resume', x: w / 2 - 150, y: h / 2 - 40, w: 300, h: 56, text: 'RESUME' },
    { id: 'restart', x: w / 2 - 150, y: h / 2 + 32, w: 300, h: 52, text: 'RESTART RACE' },
    { id: 'menu', x: w / 2 - 150, y: h / 2 + 98, w: 300, h: 52, text: 'TITLE SCREEN' },
  ];
  for (const btn of buttons) drawButton(ctx, btn, state.hoverId === btn.id, btn.id === 'resume');
  return buttons;
}
