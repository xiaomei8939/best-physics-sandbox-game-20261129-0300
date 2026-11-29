// Tiny collision sounds, synthesized with WebAudio — no audio files, no
// network. Created lazily on the first user gesture (browsers block audio
// before one) and silent in screenshot mode.
export class Sound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.lastPlay = 0;
  }

  ensure() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  // A short wooden knock; pitch falls with impact strength.
  knock(strength) {
    if (!this.enabled || !this.ctx) return;
    const now = performance.now();
    if (now - this.lastPlay < 60) return; // throttle: one knock per 60ms
    this.lastPlay = now;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const freq = Math.max(90, 320 - strength * 0.35);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(50, freq * 0.5), ctx.currentTime + 0.09);
    gain.gain.setValueAtTime(Math.min(0.16, strength / 2400), ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.11);
  }

  // A bright two-note chime for a completed challenge.
  chime() {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    [523, 784].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.12;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }
}
