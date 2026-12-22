// karts.js — the eight Emberfall racers and how a kart is drawn:
// bodywork, turning front wheels, driver, spoiler, number roundel,
// shield bubble, boost flames and name tag, all in canvas paths.

/** Roster: index 0 is the player; the rest are AI rivals. */
export const RACERS = [
  { name: 'YOU',        driver: 'You',      body: '#ffcf3f', trim: '#e4572e', helmet: '#fff3d6', skill: 1.00, aggression: 0.5 },
  { name: 'MIRA',       driver: 'Mira',     body: '#ef476f', trim: '#8e1e4f', helmet: '#ffe5ec', skill: 0.985, aggression: 0.8 },
  { name: 'BRAM',       driver: 'Bram',     body: '#118ab2', trim: '#073b4c', helmet: '#caf0f8', skill: 0.972, aggression: 0.6 },
  { name: 'SOLENNE',    driver: 'Solenne',  body: '#9b5de5', trim: '#4a1d8f', helmet: '#f1e4ff', skill: 0.978, aggression: 0.7 },
  { name: 'KOBO',       driver: 'Kobo',     body: '#06d6a0', trim: '#046c50', helmet: '#d8fff3', skill: 0.958, aggression: 0.9 },
  { name: 'PETRA',      driver: 'Petra',    body: '#f4842c', trim: '#8a3b12', helmet: '#ffe8d6', skill: 0.966, aggression: 0.5 },
  { name: 'JUNIPER',    driver: 'Juniper',  body: '#5a9367', trim: '#274e36', helmet: '#e4f5e9', skill: 0.948, aggression: 0.4 },
  { name: 'VEX',        driver: 'Vex',      body: '#3a3f58', trim: '#c9184a', helmet: '#ffd6e0', skill: 0.990, aggression: 1.0 },
];

/** Player paint choices offered on the title screen. */
export const PLAYER_PAINTS = [
  { body: '#ffcf3f', trim: '#e4572e', label: 'Lantern Gold' },
  { body: '#ef476f', trim: '#5f0f40', label: 'Festival Pink' },
  { body: '#06d6a0', trim: '#073b4c', label: 'River Jade' },
  { body: '#4cc9f0', trim: '#3a0ca3', label: 'Dusk Blue' },
  { body: '#f4842c', trim: '#590d22', label: 'Ember Orange' },
  { body: '#e9e4d8', trim: '#a4133c', label: 'Paper Cream' },
];

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/**
 * Draw one kart centred on (kart.x, kart.y), nose along kart.heading.
 * `time` drives flame flicker and shield shimmer.
 */
export function drawKart(ctx, kart, time) {
  const spec = kart.spec;
  ctx.save();
  ctx.translate(kart.x, kart.y);

  // Soft contact shadow, offset toward the dusk light.
  ctx.fillStyle = 'rgba(8,10,24,0.38)';
  ctx.beginPath();
  ctx.ellipse(5, 8, 30, 19, kart.heading, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(kart.heading + (kart.spinVisual || 0));

  // Boost flames behind the exhausts.
  if (kart.boostTime > 0) {
    for (const side of [-9, 9]) {
      const flick = 26 + Math.sin(time * 42 + side) * 9 + kart.boostTime * 6;
      const flame = ctx.createLinearGradient(-24, side, -24 - flick - 22, side);
      flame.addColorStop(0, 'rgba(255,255,230,0.95)');
      flame.addColorStop(0.35, 'rgba(255,183,3,0.9)');
      flame.addColorStop(0.7, 'rgba(251,86,7,0.75)');
      flame.addColorStop(1, 'rgba(251,86,7,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-22, side - 6);
      ctx.lineTo(-24 - flick - 22, side);
      ctx.lineTo(-22, side + 6);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Wheels: rears fixed, fronts turned by the steering input.
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    ctx.fillStyle = '#191924';
    roundRectPath(ctx, -9, -5.5, 18, 11, 4);
    ctx.fill();
    ctx.fillStyle = '#3d405b';
    roundRectPath(ctx, -9, -5.5, 18, 4, 3);
    ctx.fill();
    ctx.fillStyle = '#e8e3d3';
    ctx.beginPath();
    ctx.arc(0, 0, 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  wheel(17, -19, kart.steerVisual * 0.5);
  wheel(17, 19, kart.steerVisual * 0.5);
  wheel(-16, -20, 0);
  wheel(-16, 20, 0);

  // Rear spoiler on two struts.
  ctx.fillStyle = spec.trim;
  ctx.fillRect(-27, -13, 5, 5);
  ctx.fillRect(-27, 8, 5, 5);
  roundRectPath(ctx, -31, -21, 9, 42, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(-31, -21, 3, 42);

  // Main body: tapered nose, wide hips.
  const bodyGrad = ctx.createLinearGradient(0, -20, 0, 20);
  bodyGrad.addColorStop(0, spec.body);
  bodyGrad.addColorStop(0.5, spec.body);
  bodyGrad.addColorStop(1, spec.trim);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.quadraticCurveTo(29, -13, 16, -16);
  ctx.lineTo(-6, -19);
  ctx.quadraticCurveTo(-24, -19, -24, -8);
  ctx.lineTo(-24, 8);
  ctx.quadraticCurveTo(-24, 19, -6, 19);
  ctx.lineTo(16, 16);
  ctx.quadraticCurveTo(29, 13, 30, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,40,0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Racing stripe down the nose.
  ctx.fillStyle = spec.trim;
  ctx.beginPath();
  ctx.moveTo(29, -4.5);
  ctx.lineTo(8, -4.5);
  ctx.lineTo(8, 4.5);
  ctx.lineTo(29, 4.5);
  ctx.quadraticCurveTo(31, 0, 29, -4.5);
  ctx.fill();

  // Side pods.
  ctx.fillStyle = spec.trim;
  roundRectPath(ctx, -14, -21, 24, 7, 3);
  ctx.fill();
  roundRectPath(ctx, -14, 14, 24, 7, 3);
  ctx.fill();

  // Cockpit, seat and driver.
  ctx.fillStyle = '#26233a';
  ctx.beginPath();
  ctx.ellipse(-4, 0, 14, 11.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = spec.trim;                       // driver suit shoulders
  ctx.beginPath();
  ctx.ellipse(-7, 0, 9, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Arms to the wheel.
  ctx.strokeStyle = spec.trim;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-4, -7); ctx.lineTo(7, -6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4, 7); ctx.lineTo(7, 6); ctx.stroke();
  // Steering wheel.
  ctx.strokeStyle = '#15131f';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.ellipse(9, 0, 4.6, 7.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Helmet with visor stripe and shine.
  ctx.fillStyle = spec.helmet;
  ctx.beginPath();
  ctx.arc(-6, 0, 8.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,40,0.35)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = spec.body;
  ctx.beginPath();
  ctx.ellipse(-6, 0, 8.6, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(-9.5, -3.6, 3.2, 2, -0.6, 0, Math.PI * 2);
  ctx.fill();

  // Number roundel on the nose.
  ctx.fillStyle = '#fff8e7';
  ctx.beginPath();
  ctx.arc(19, 0, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#26233a';
  ctx.font = '900 9.5px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.number), 19, 0.5);

  // Headlamp glow at dusk.
  const lamp = ctx.createRadialGradient(30, 0, 2, 30, 0, 34);
  lamp.addColorStop(0, 'rgba(255,240,180,0.34)');
  lamp.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = lamp;
  ctx.beginPath();
  ctx.arc(30, 0, 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Lantern shield bubble (screen-aligned, shimmers).
  if (kart.shieldTime > 0) {
    const pulse = 36 + Math.sin(time * 6 + kart.number) * 2.4;
    const bubble = ctx.createRadialGradient(kart.x, kart.y, 8, kart.x, kart.y, pulse);
    bubble.addColorStop(0, 'rgba(140,230,255,0.05)');
    bubble.addColorStop(0.8, 'rgba(140,230,255,0.13)');
    bubble.addColorStop(1, 'rgba(190,245,255,0.55)');
    ctx.fillStyle = bubble;
    ctx.beginPath();
    ctx.arc(kart.x, kart.y, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(210,250,255,0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

/** Floating name tag; the player's tag gets a bouncing marker arrow. */
export function drawNameTag(ctx, kart, time, isPlayer) {
  const label = isPlayer ? 'YOU' : kart.spec.name;
  ctx.save();
  ctx.font = '800 12px "Trebuchet MS", Verdana, sans-serif';
  const w = ctx.measureText(label).width + 16;
  const x = kart.x - w / 2;
  const y = kart.y - 52;
  ctx.fillStyle = isPlayer ? 'rgba(255,190,40,0.94)' : 'rgba(24,20,44,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 19, 9);
  ctx.fill();
  ctx.fillStyle = kart.spec.body;
  ctx.beginPath();
  ctx.arc(x + 10, y + 9.5, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isPlayer ? '#3a2200' : '#fff6e0';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 18, y + 10);
  if (isPlayer) {
    const bob = Math.sin(time * 5) * 3;
    ctx.fillStyle = '#ffbe28';
    ctx.beginPath();
    ctx.moveTo(kart.x - 8, y - 12 + bob);
    ctx.lineTo(kart.x + 8, y - 12 + bob);
    ctx.lineTo(kart.x, y - 2 + bob);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
