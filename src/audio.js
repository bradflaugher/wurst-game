// Procedural WebAudio synthesizer for Wurst Game — zero external audio assets.

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
  }

  setMuted(m) {
    this.muted = Boolean(m);
  }

  _ensure() {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer) {
      const len = this.ctx.sampleRate * 1.0;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  playStep() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.065);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  playTurn() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Crisp metallic fork clink
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(1640, now + 0.045);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playPatronBump(isMaid) {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Inharmonic resonances give the stein a glassy attack and a short ring.
    for (const [frequency, volume, decay] of [[1180, 0.06, 0.13], [2070, 0.04, 0.08], [3640, 0.025, 0.04]]) {
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + decay);
      tone.connect(gain).connect(ctx.destination);
      tone.start(now);
      tone.stop(now + decay);
    }

    const pitch = isMaid ? 335 : 145;
    for (const [delay, rise, volume] of [[0.04, 1.30, 0.20], [0.15, 1.10, 0.13]]) {
      const start = now + delay;
      const voice = ctx.createOscillator();
      voice.type = 'sawtooth';
      voice.frequency.setValueAtTime(pitch, start);
      voice.frequency.exponentialRampToValueAtTime(pitch * rise, start + 0.025);
      voice.frequency.exponentialRampToValueAtTime(pitch * 0.82, start + 0.105);

      const envelope = ctx.createGain();
      envelope.gain.setValueAtTime(0.001, start);
      envelope.gain.exponentialRampToValueAtTime(volume, start + 0.015);
      envelope.gain.exponentialRampToValueAtTime(0.001, start + 0.11);
      envelope.connect(ctx.destination);
      for (const [from, to, q] of isMaid ? [[650, 480, 4], [1650, 2100, 7]] : [[540, 350, 4], [1150, 800, 6]]) {
        const formant = ctx.createBiquadFilter();
        formant.type = 'bandpass';
        formant.Q.value = q;
        formant.frequency.setValueAtTime(from, start);
        formant.frequency.exponentialRampToValueAtTime(to, start + 0.1);
        voice.connect(formant).connect(envelope);
      }
      voice.start(start);
      voice.stop(start + 0.115);
    }
  }

  playRoll() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.05);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.11);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.125);
  }

  playButter() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playSizzle() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(4200, now);
    bp.Q.setValueAtTime(1.1, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    src.connect(bp).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.36);

    // Subtle warm "ding" harmonic for golden perfection
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, now + 0.02);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
    og.gain.setValueAtTime(0.05, now + 0.02);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(og).connect(ctx.destination);
    osc.start(now + 0.02);
    osc.stop(now + 0.19);
  }

  playBurn() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Harsh sizzle
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2200, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.14, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    src.connect(hp).connect(ng).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.4);

    // Sad descending brass buzz
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.linearRampToValueAtTime(115, now + 0.34);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(600, now);
    og.gain.setValueAtTime(0.1, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(lp).connect(og).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  playDrop() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime + 0.43;
    const osc = ctx.createOscillator();
    const thud = ctx.createGain();
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.10);
    thud.gain.setValueAtTime(0.13, now);
    thud.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(thud).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(490, now);
    filter.frequency.exponentialRampToValueAtTime(200, now + 0.13);
    const grass = ctx.createGain();
    grass.gain.setValueAtTime(0.11, now);
    grass.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter).connect(grass).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.17);
  }

  playBlocked() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(105, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.07);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playUndo() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.07);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playVictory() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Cheerful Bavarian polka/brass fanfare (C5 - E5 - G5 - C6 with oom-pah bass)
    const melody = [
      { f: 523.25, t: 0.0, d: 0.13 },
      { f: 659.25, t: 0.12, d: 0.13 },
      { f: 783.99, t: 0.24, d: 0.13 },
      { f: 1046.5, t: 0.36, d: 0.34 },
      { f: 783.99, t: 0.56, d: 0.12 },
      { f: 1046.5, t: 0.68, d: 0.42 },
    ];
    for (const n of melody) {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, now + n.t);
      gain.gain.setValueAtTime(0.001, now + n.t);
      gain.gain.linearRampToValueAtTime(0.085, now + n.t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
      osc.connect(lp).connect(gain).connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    }
    // Oom-pah tuba bass
    const bass = [
      { f: 130.81, t: 0.0, d: 0.2 },
      { f: 196.0, t: 0.24, d: 0.18 },
      { f: 130.81, t: 0.36, d: 0.35 },
      { f: 130.81, t: 0.68, d: 0.4 },
    ];
    for (const b of bass) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(b.f, now + b.t);
      gain.gain.setValueAtTime(0.11, now + b.t);
      gain.gain.exponentialRampToValueAtTime(0.001, now + b.t + b.d);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + b.t);
      osc.stop(now + b.t + b.d + 0.02);
    }
  }
}

export const sound = new SoundEngine();
