import type { SimEvent } from '../../shared/protocol.ts';

export class StadiumAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private crowdGain: GainNode | null = null;
  private crowdBaseGain = 0.032;
  private muted = false;
  private unlocked = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.crowdGain && this.ctx) {
      this.crowdGain.gain.setTargetAtTime(muted ? 0 : this.crowdBaseGain, this.ctx.currentTime, 0.08);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.unlocked = true;
      this.createNoiseBuffer();
      this.startCrowdAmbience();
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    // Soft pink-ish noise
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.08) * 1.4;
    }
    this.noiseBuffer = buf;
  }

  private startCrowdAmbience(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.65;

    const gain = this.ctx.createGain();
    gain.gain.value = this.muted ? 0 : this.crowdBaseGain;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
    this.crowdGain = gain;
  }

  public playEvent(ev: SimEvent): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const v = Math.min(1, Math.max(0.1, ev.intensity));

    switch (ev.type) {
      case 'kick':
        this.playKick(t, v, 1.0);
        break;
      case 'pass':
        this.playKick(t, v * 0.65, 1.28);
        break;
      case 'lob':
        this.playKick(t, v * 0.85, 0.82);
        break;
      case 'bounce':
        this.playBounce(t, v * 0.55);
        break;
      case 'wall':
        this.playWall(t, v * 0.6);
        break;
      case 'post':
        this.playPostClang(t, v);
        this.swellCrowd(0.13, 0.9);
        break;
      case 'net':
        this.playNetRustle(t, v);
        break;
      case 'tackle':
        this.playSlideScrape(t, v);
        break;
      case 'save':
        this.playKick(t, v * 0.9, 1.15);
        this.swellCrowd(0.16, 1.1);
        break;
      case 'whistle':
      case 'fulltime':
        this.playWhistle(t, ev.type === 'fulltime' ? 0.65 : 0.34);
        break;
      case 'goal':
        this.playWhistle(t, 0.42);
        this.swellCrowd(0.28, 3.0);
        break;
      case 'kickoff':
        this.swellCrowd(0.08, 0.8);
        break;
    }
  }

  private playKick(t: number, intensity: number, pitchScale: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165 * pitchScale, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.13);

    gain.gain.setValueAtTime(0.45 * intensity, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.17);

    // Leather slap transient
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(1250 * pitchScale, t);
      f.Q.value = 1.4;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.22 * intensity, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      n.connect(f);
      f.connect(ng);
      ng.connect(this.ctx.destination);
      n.start(t);
      n.stop(t + 0.07);
    }
  }

  private playBounce(t: number, intensity: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.075);
    gain.gain.setValueAtTime(0.2 * intensity, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  private playWall(t: number, intensity: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.09);
    gain.gain.setValueAtTime(0.18 * intensity, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  private playPostClang(t: number, intensity: number): void {
    if (!this.ctx) return;
    const freqs = [318, 692, 1140];
    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freqs[i], t);
      g.gain.setValueAtTime((0.24 / (i + 1)) * intensity, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55 - i * 0.1);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.6);
    }
  }

  private playNetRustle(t: number, intensity: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.setValueAtTime(900, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, t);
    g.gain.linearRampToValueAtTime(0.18 * intensity, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    n.connect(f);
    f.connect(g);
    g.connect(this.ctx.destination);
    n.start(t);
    n.stop(t + 0.3);
  }

  private playSlideScrape(t: number, intensity: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(750, t);
    f.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18 * intensity, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    n.connect(f);
    f.connect(g);
    g.connect(this.ctx.destination);
    n.start(t);
    n.stop(t + 0.28);
  }

  private playWhistle(t: number, duration: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(2860, t);
    lfo.frequency.setValueAtTime(34, t);
    lfoGain.gain.setValueAtTime(110, t);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.11, t + 0.025);
    gain.gain.setValueAtTime(0.11, t + duration - 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    lfo.start(t);
    osc.stop(t + duration + 0.02);
    lfo.stop(t + duration + 0.02);
  }

  private swellCrowd(peak: number, holdSec: number): void {
    if (!this.ctx || !this.crowdGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.crowdGain.gain.cancelScheduledValues(t);
    this.crowdGain.gain.setTargetAtTime(peak, t, 0.14);
    this.crowdGain.gain.setTargetAtTime(this.crowdBaseGain, t + holdSec, 0.9);
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.unlocked = false;
  }
}
