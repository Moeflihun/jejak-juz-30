/**
 * Procedural Web Audio synthesizer for crisp, weight-scaled combat and recitation audio feedback.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public unlock(): void {
    this.ensureCtx();
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.14,
    delay = 0
  ): void {
    try {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Silent fallback
    }
  }

  private noise(duration: number, gainPeak = 0.1, filterFreq = 900, delay = 0): void {
    try {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      filter.Q.value = 1.2;
      const gain = ctx.createGain();
      const now = ctx.currentTime + delay;
      gain.gain.setValueAtTime(gainPeak, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
    } catch {
      // Silent fallback
    }
  }

  public jump(): void {
    this.tone(190, 420, 0.14, 'sine', 0.1);
  }

  public dash(): void {
    this.noise(0.12, 0.08, 1200);
    this.tone(240, 110, 0.12, 'triangle', 0.08);
  }

  public pisau(): void {
    this.noise(0.08, 0.12, 2400);
    this.tone(720, 290, 0.07, 'triangle', 0.1);
  }

  public pedang(): void {
    this.noise(0.14, 0.14, 1500);
    this.tone(420, 150, 0.16, 'sawtooth', 0.09);
    this.tone(860, 520, 0.1, 'sine', 0.06);
  }

  public panah(): void {
    this.tone(540, 190, 0.11, 'triangle', 0.12);
    this.noise(0.07, 0.08, 3000);
  }

  public pistol(): void {
    this.tone(880, 140, 0.12, 'square', 0.09);
    this.noise(0.08, 0.11, 1800);
  }

  public hit(heavy = false): void {
    this.noise(heavy ? 0.14 : 0.07, heavy ? 0.16 : 0.1, heavy ? 600 : 1200);
    this.tone(heavy ? 140 : 210, 55, heavy ? 0.18 : 0.09, 'sawtooth', heavy ? 0.15 : 0.1);
  }

  public playerHurt(): void {
    this.tone(220, 85, 0.24, 'sawtooth', 0.16);
    this.noise(0.16, 0.14, 500);
  }

  public enemyDefeat(): void {
    this.tone(260, 68, 0.25, 'sawtooth', 0.12);
    this.noise(0.22, 0.15, 700);
  }

  public wordMatch(): void {
    this.tone(523.25, 659.25, 0.09, 'sine', 0.11);
  }

  public ayatComplete(): void {
    // Warm pentatonic Hijaz-inspired chime
    this.tone(440, 440, 0.18, 'triangle', 0.12, 0);
    this.tone(554.37, 554.37, 0.18, 'triangle', 0.12, 0.09);
    this.tone(659.25, 659.25, 0.26, 'triangle', 0.13, 0.18);
    this.tone(880, 880, 0.4, 'sine', 0.11, 0.28);
  }

  public weaponUpgrade(): void {
    this.tone(330, 330, 0.14, 'triangle', 0.13, 0);
    this.tone(440, 440, 0.14, 'triangle', 0.13, 0.07);
    this.tone(554.37, 554.37, 0.16, 'triangle', 0.13, 0.14);
    this.tone(659.25, 880, 0.36, 'sine', 0.14, 0.22);
  }

  public weaponDissolve(): void {
    [784, 659, 587, 493, 392].forEach((f, idx) => {
      this.tone(f, f * 0.92, 0.22, 'sine', 0.09, idx * 0.07);
    });
  }

  public stageClear(): void {
    const notes = [392, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((f, i) => {
      this.tone(f, f, i === notes.length - 1 ? 0.65 : 0.22, 'triangle', 0.13, i * 0.1);
    });
  }

  public dragonRoar(): void {
    this.tone(135, 52, 0.65, 'sawtooth', 0.18);
    this.noise(0.55, 0.16, 360);
  }

  public uiClick(): void {
    this.tone(560, 420, 0.05, 'sine', 0.08);
  }

  public armorDeflect(): void {
    this.tone(1180, 740, 0.14, 'triangle', 0.13);
    this.tone(1620, 980, 0.09, 'sine', 0.08, 0.03);
  }

  public timerTick(): void {
    this.tone(840, 820, 0.04, 'sine', 0.07);
  }

  public timerFail(): void {
    this.tone(240, 120, 0.3, 'sawtooth', 0.16, 0);
    this.tone(180, 85, 0.4, 'sawtooth', 0.15, 0.18);
  }

  public enemyShot(): void {
    this.tone(480, 130, 0.13, 'sawtooth', 0.08);
    this.noise(0.06, 0.06, 1600);
  }

  public rockDrop(): void {
    this.tone(220, 95, 0.14, 'triangle', 0.09);
    this.noise(0.08, 0.06, 700);
  }

  public step(): void {
    this.noise(0.04, 0.028, 620);
  }

  public gameOver(): void {
    this.tone(293.66, 220, 0.25, 'triangle', 0.13, 0);
    this.tone(220, 146.83, 0.35, 'sawtooth', 0.1, 0.22);
  }
}

export const sfx = new SoundEngine();
