// items.js — festival item boxes and the four things they can hold:
// an ember boost, a lantern shield, a cinder dart that hunts the kart
// ahead, and a spilled-tea slick to drop behind you. Leaders draw
// defensive items; racers at the back draw comebacks.

export const ITEMS = {
  boost: {
    id: 'boost', name: 'Ember Boost', colour: '#ff9f1c',
    blurb: 'A burst of festival fire. Hold on!',
  },
  shield: {
    id: 'shield', name: 'Lantern Shield', colour: '#4cc9f0',
    blurb: 'A glowing bubble that shrugs off one hit.',
  },
  dart: {
    id: 'dart', name: 'Cinder Dart', colour: '#ef476f',
    blurb: 'Homes in on the kart ahead and spins it once.',
  },
  slick: {
    id: 'slick', name: 'Spilled-Tea Slick', colour: '#9b5de5',
    blurb: 'Drop it behind you. Anyone through it spins.',
  },
};

/**
 * Roll an item for a racer in `position` (1 = leading) of `fieldSize`.
 * The back of the field gets the strong comeback tools.
 */
export function rollItem(position, fieldSize, rand = Math.random) {
  const behind = (position - 1) / Math.max(1, fieldSize - 1); // 0 leader, 1 last
  const table = [
    ['boost', 26 + behind * 30],
    ['shield', 34 - behind * 14],
    ['dart', 12 + behind * 26],
    ['slick', 28 - behind * 18],
  ];
  let total = 0;
  for (const [, w] of table) total += w;
  let roll = rand() * total;
  for (const [id, w] of table) {
    roll -= w;
    if (roll <= 0) return ITEMS[id];
  }
  return ITEMS.boost;
}

/** Draw an item's icon centred at (x, y) inside a box of `size` px. */
export function drawItemIcon(ctx, itemId, x, y, size) {
  const s = size / 40;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (itemId === 'boost') {
    // Flame.
    const flame = ctx.createLinearGradient(0, 16, 0, -18);
    flame.addColorStop(0, '#fb5607');
    flame.addColorStop(0.6, '#ff9f1c');
    flame.addColorStop(1, '#ffd23f');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.quadraticCurveTo(13, -2, 10, 8);
    ctx.quadraticCurveTo(8, 16, 0, 16);
    ctx.quadraticCurveTo(-8, 16, -10, 8);
    ctx.quadraticCurveTo(-13, -2, 0, -18);
    ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.quadraticCurveTo(6, 4, 4, 10);
    ctx.quadraticCurveTo(2, 14, 0, 14);
    ctx.quadraticCurveTo(-2, 14, -4, 10);
    ctx.quadraticCurveTo(-6, 4, 0, -4);
    ctx.fill();
  } else if (itemId === 'shield') {
    // Lantern inside a bubble.
    ctx.strokeStyle = 'rgba(190,245,255,0.95)';
    ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(120,220,255,0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.ellipse(0, 1, 8, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(122,74,33,0.8)';
    ctx.lineWidth = 1.6;
    for (const k of [-0.5, 0, 0.5]) {
      ctx.beginPath();
      ctx.ellipse(0, 1, Math.max(1.5, 8 * (1 - Math.abs(k))), 11, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#7a4a21';
    ctx.fillRect(-4, -13, 8, 3.4);
    ctx.fillRect(-4, 11, 8, 3.4);
  } else if (itemId === 'dart') {
    // A cinder dart, point up-right with a spark trail.
    ctx.rotate(-0.6);
    ctx.fillStyle = '#ef476f';
    ctx.beginPath();
    ctx.moveTo(0, -19);
    ctx.lineTo(7, 6);
    ctx.lineTo(0, 1);
    ctx.lineTo(-7, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(0, -6, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,159,28,0.9)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const off of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.moveTo(off, 9);
      ctx.lineTo(off * 1.5, 17);
      ctx.stroke();
    }
  } else if (itemId === 'slick') {
    // A teacup tipping over a glossy puddle.
    ctx.fillStyle = '#7b2d8b';
    ctx.beginPath();
    ctx.ellipse(0, 11, 16, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(220,180,255,0.65)';
    ctx.beginPath();
    ctx.ellipse(-5, 9.5, 7, 2.6, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(2, -4);
    ctx.rotate(0.85);
    ctx.fillStyle = '#f3e9d2';
    ctx.beginPath();
    ctx.moveTo(-10, -6);
    ctx.lineTo(10, -6);
    ctx.quadraticCurveTo(9, 7, 0, 8);
    ctx.quadraticCurveTo(-9, 7, -10, -6);
    ctx.fill();
    ctx.strokeStyle = '#a4133c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(12.5, 0, 4.6, -1.2, 1.2);
    ctx.stroke();
    ctx.fillStyle = '#a4133c';
    ctx.fillRect(-10, -8.6, 20, 3);
    ctx.restore();
  }
  ctx.restore();
}

/**
 * A floating item box on the track: a glowing festival crate that bobs
 * and spins, with a starburst so it reads from far away.
 */
export function drawItemBox(ctx, x, y, time, phase) {
  const bob = Math.sin(time * 2.6 + phase) * 4;
  ctx.save();
  ctx.translate(x, y + bob);
  // Glow halo.
  const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
  halo.addColorStop(0, 'rgba(255,214,90,0.55)');
  halo.addColorStop(1, 'rgba(255,214,90,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.fill();
  // Rotating starburst behind the crate.
  ctx.save();
  ctx.rotate(time * 0.9 + phase);
  ctx.fillStyle = 'rgba(255,209,63,0.5)';
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(34, 0);
    ctx.lineTo(0, 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Crate with a question lantern.
  const squash = 1 + Math.sin(time * 3.4 + phase) * 0.05;
  ctx.scale(squash, 2 - squash > 1.1 ? 1 : 1 / squash);
  const crate = ctx.createLinearGradient(0, -19, 0, 19);
  crate.addColorStop(0, '#ffe29a');
  crate.addColorStop(0.55, '#ffb703');
  crate.addColorStop(1, '#fb8500');
  ctx.fillStyle = crate;
  ctx.beginPath();
  ctx.roundRect(-19, -19, 38, 38, 8);
  ctx.fill();
  ctx.strokeStyle = '#7a3b06';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(122,59,6,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-19, 0); ctx.lineTo(19, 0);
  ctx.moveTo(0, -19); ctx.lineTo(0, 19);
  ctx.stroke();
  ctx.fillStyle = '#5f0f40';
  ctx.font = '900 27px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 1.5);
  ctx.restore();
  // Ground shadow stays put while the crate bobs.
  ctx.fillStyle = 'rgba(8,10,24,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y + 20, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** A dropped tea slick on the tarmac. */
export function drawSlick(ctx, slick, time) {
  ctx.save();
  ctx.translate(slick.x, slick.y);
  ctx.rotate(slick.angle);
  const wobble = 1 + Math.sin(time * 3 + slick.phase) * 0.04;
  ctx.scale(wobble, 1);
  ctx.fillStyle = 'rgba(91,33,128,0.88)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(155,93,229,0.75)';
  ctx.beginPath();
  ctx.ellipse(-6, -4, 18, 10, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(230,205,255,0.8)';
  ctx.beginPath();
  ctx.ellipse(-11, -7, 8, 3.4, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A cinder dart in flight, trailing sparks. */
export function drawDart(ctx, dart, time) {
  ctx.save();
  ctx.translate(dart.x, dart.y);
  ctx.rotate(dart.heading);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
  glow.addColorStop(0, 'rgba(255,120,150,0.65)');
  glow.addColorStop(1, 'rgba(255,120,150,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ef476f';
  ctx.beginPath();
  ctx.moveTo(17, 0);
  ctx.lineTo(-8, -8);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-8, 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffe29a';
  ctx.beginPath();
  ctx.arc(3, 0, 4.2 + Math.sin(time * 30) * 0.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
