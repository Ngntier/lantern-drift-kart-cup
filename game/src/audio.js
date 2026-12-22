// audio.js — every sound is synthesised with WebAudio: a puttering kart
// engine, countdown beeps, pickup chimes, boost whoosh, spin-out thud
// and a little finish fanfare. No audio files, no background music.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.muted = false;
  }

  /** Create the context on the first user gesture (browser policy). */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.ctx.destination);
    this.startEngine();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.55;
    return this.muted;
  }

  startEngine() {
    const ctx = this.ctx;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 62;
    const putter = ctx.createOscillator();
    putter.type = 'square';
    putter.frequency.value = 31;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    filter.Q.value = 2.2;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const putterGain = ctx.createGain();
    putterGain.gain.value = 0.5;
    this.engineOsc.connect(filter);
    putter.connect(putterGain);
    putterGain.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    putter.start();
    this.putterOsc = putter;
    this.engineFilter = filter;
  }

  /** rpm01: 0 idle .. 1 flat out; load01: throttle. Called every frame. */
  setEngine(rpm01, load01, racing) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const freq = 58 + rpm01 * 168 + load01 * 16;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.045);
    this.putterOsc.frequency.setTargetAtTime(freq / 2, t, 0.045);
    this.engineFilter.frequency.setTargetAtTime(420 + rpm01 * 1500, t, 0.06);
    this.engineGain.gain.setTargetAtTime(racing ? 0.055 + load01 * 0.05 : 0.018, t, 0.09);
  }

  tone(freq, dur, { type = 'sine', gain = 0.22, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), start + dur);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(env);
    env.connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  noise(dur, { gain = 0.2, from = 400, to = 2400, delay = 0, type = 'bandpass' } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), start + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    src.start(start);
  }

  click() { this.tone(740, 0.07, { type: 'triangle', gain: 0.14 }); }
  countdownBeep(final) {
    this.tone(final ? 1046 : 523, final ? 0.42 : 0.16,
      { type: 'square', gain: 0.13 });
  }
  pickup() {
    this.tone(880, 0.1, { type: 'triangle', gain: 0.2 });
    this.tone(1318, 0.14, { type: 'triangle', gain: 0.2, delay: 0.07 });
    this.tone(1760, 0.2, { type: 'triangle', gain: 0.16, delay: 0.14 });
  }
  itemReady() { this.tone(1568, 0.12, { type: 'sine', gain: 0.15 }); }
  boost() {
    this.noise(0.55, { gain: 0.26, from: 500, to: 3600 });
    this.tone(220, 0.5, { type: 'sawtooth', gain: 0.07, slideTo: 660 });
  }
  shieldUp() {
    this.tone(660, 0.28, { type: 'sine', gain: 0.16, slideTo: 1320 });
    this.noise(0.3, { gain: 0.06, from: 2400, to: 4200 });
  }
  dartLaunch() {
    this.noise(0.4, { gain: 0.18, from: 900, to: 300 });
    this.tone(1180, 0.34, { type: 'sawtooth', gain: 0.06, slideTo: 320 });
  }
  slickDrop() { this.tone(320, 0.22, { type: 'sine', gain: 0.16, slideTo: 120 }); }
  spinOut() {
    this.tone(520, 0.55, { type: 'square', gain: 0.1, slideTo: 90 });
    this.noise(0.45, { gain: 0.16, from: 1800, to: 240, type: 'lowpass' });
  }
  shieldBlock() {
    this.tone(1568, 0.2, { type: 'triangle', gain: 0.2 });
    this.noise(0.18, { gain: 0.12, from: 3200, to: 5200 });
  }
  bump() { this.noise(0.12, { gain: 0.16, from: 300, to: 120, type: 'lowpass' }); }
  driftSpark(level) {
    this.noise(0.09, { gain: 0.045 + level * 0.05, from: 2600, to: 4600, type: 'highpass' });
  }
  lapBell(finalLap) {
    this.tone(finalLap ? 1318 : 1046, 0.34, { type: 'triangle', gain: 0.2 });
    this.tone(finalLap ? 1760 : 1318, 0.42, { type: 'triangle', gain: 0.18, delay: 0.13 });
  }
  fanfare(won) {
    const notes = won ? [523, 659, 784, 1046, 784, 1046] : [392, 523, 659, 784];
    notes.forEach((freq, i) => {
      this.tone(freq, 0.34, { type: 'triangle', gain: 0.2, delay: i * 0.14 });
      this.tone(freq / 2, 0.34, { type: 'sine', gain: 0.1, delay: i * 0.14 });
    });
  }
}
