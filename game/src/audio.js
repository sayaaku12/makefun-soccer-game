// Audio: every sound is synthesised with WebAudio — no files, no network.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._cheerNodes = [];
  }

  ensure() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  _tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  _noise(dur, vol, filterFreq, when = 0) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t0);
  }

  kick(power = 0.5) { this._tone(150 + power * 90, 0.09, 'sine', 0.35 + power * 0.3, 0, 60); this._noise(0.05, 0.15, 900); }
  pass() { this._tone(220, 0.07, 'triangle', 0.22, 0, 140); }
  whistle(long = false) { // referee's pea whistle: two-tone trill
    const n = long ? 3 : 1;
    for (let i = 0; i < n; i++) {
      this._tone(2350, 0.16, 'square', 0.12, i * 0.22);
      this._tone(2600, 0.16, 'square', 0.10, i * 0.22 + 0.08);
    }
  }
  cheer(big = false) { // crowd roar: layered filtered noise swells
    this._noise(big ? 2.4 : 1.2, big ? 0.5 : 0.28, 700);
    this._noise(big ? 2.0 : 1.0, 0.25, 1400, 0.08);
    if (big) { this._tone(523, 0.5, 'triangle', 0.10, 0.15); this._tone(659, 0.5, 'triangle', 0.10, 0.3); }
  }
  thud() { this._tone(90, 0.12, 'sine', 0.4, 0, 45); }
  click() { this._tone(660, 0.05, 'square', 0.08); }
  save() { this._tone(880, 0.18, 'triangle', 0.25, 0, 440); this._noise(0.3, 0.2, 2000); }
}
