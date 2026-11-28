// Every sound in Rimfall Isle is synthesized here: no files, no samples, no network.
// The context is only created after a user gesture, as browsers require.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noise = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      this.ctx = new Ctx();
    } catch {
      return;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    const length = Math.floor(this.ctx.sampleRate * 1.2);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone({ freq = 440, type = 'sine', dur = 0.2, gain = 0.2, slide = 0, delay = 0 }) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  hiss({ dur = 0.2, gain = 0.2, freq = 700, q = 1, sweep = 0, delay = 0 }) {
    if (!this.ctx || this.muted || !this.noise) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t);
    filter.Q.value = q;
    if (sweep) filter.frequency.exponentialRampToValueAtTime(Math.max(60, freq + sweep), t + dur);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(amp).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  dig(id) {
    this.unlock();
    if (id === 8) this.hiss({ dur: 0.16, freq: 1800, q: 0.6, gain: 0.14 });
    else if (id === 5 || id === 7) this.hiss({ dur: 0.1, freq: 900, q: 0.8, gain: 0.16 });
    else this.hiss({ dur: 0.1, freq: 420, q: 0.9, gain: 0.2 });
    this.tone({ freq: id === 3 ? 110 : 150, type: 'triangle', dur: 0.09, gain: 0.16, slide: -55 });
  }

  place() {
    this.unlock();
    this.tone({ freq: 330, type: 'square', dur: 0.06, gain: 0.1, slide: -80 });
    this.hiss({ dur: 0.05, freq: 1200, gain: 0.07 });
  }

  plant() {
    this.unlock();
    this.hiss({ dur: 0.18, freq: 2400, q: 0.7, gain: 0.1 });
    this.tone({ freq: 520, type: 'sine', dur: 0.14, gain: 0.12, slide: 180 });
  }

  sprout() {
    this.unlock();
    this.tone({ freq: 640, type: 'sine', dur: 0.16, gain: 0.13, slide: 260 });
    this.tone({ freq: 960, type: 'sine', dur: 0.2, gain: 0.1, slide: 220, delay: 0.07 });
  }

  grow() {
    this.unlock();
    this.tone({ freq: 720, type: 'triangle', dur: 0.1, gain: 0.07, slide: 120 });
  }

  crumble() {
    this.unlock();
    this.hiss({ dur: 1.05, freq: 260, q: 0.6, gain: 0.34, sweep: -170 });
    this.tone({ freq: 70, type: 'sawtooth', dur: 0.9, gain: 0.18, slide: -28 });
    this.tone({ freq: 120, type: 'sine', dur: 0.7, gain: 0.12, slide: -60, delay: 0.18 });
  }

  chime() {
    this.unlock();
    const notes = [880, 1174.7, 1568];
    notes.forEach((f, i) => this.tone({ freq: f, type: 'sine', dur: 0.6, gain: 0.16, delay: i * 0.07 }));
    this.tone({ freq: 2349, type: 'sine', dur: 0.5, gain: 0.06, delay: 0.2 });
  }

  jump() {
    this.unlock();
    this.tone({ freq: 240, type: 'sine', dur: 0.11, gain: 0.07, slide: 90 });
  }

  win() {
    this.unlock();
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      this.tone({ freq: f, type: 'triangle', dur: 0.55, gain: 0.15, delay: i * 0.12 });
      this.tone({ freq: f * 2, type: 'sine', dur: 0.35, gain: 0.05, delay: i * 0.12 });
    });
  }

  lose() {
    this.unlock();
    const notes = [330, 262, 208, 156];
    notes.forEach((f, i) => this.tone({ freq: f, type: 'sawtooth', dur: 0.5, gain: 0.12, delay: i * 0.15, slide: -18 }));
    this.hiss({ dur: 1.2, freq: 300, q: 0.5, gain: 0.12, sweep: -200, delay: 0.3 });
  }
}
