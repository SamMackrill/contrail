import { GameEvent } from '../game/types';

/**
 * Procedural 1-bit ZX Spectrum beeper synthesizer using the Web Audio API.
 * Zero external audio assets required.
 */
export class SpectrumAudio {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public playEvents(events: GameEvent[]): void {
    if (this.muted || events.length === 0) return;

    // Prioritize dramatic sound events over routine step ticks
    for (const ev of events) {
      switch (ev.type) {
        case 'game_over':
          this.playGameOver();
          return;
        case 'victory':
          this.playVictory();
          return;
        case 'player_fault':
          this.playFault();
          return;
        case 'chaser_hit_player_trail':
          this.playChaserKnotted();
          return;
        case 'flip':
          this.playFlip();
          return;
        case 'turn':
          this.playTurn();
          return;
        case 'step':
          this.playStepTick();
          break;
        default:
          break;
      }
    }
  }

  private beep(
    freq: number,
    durationSec: number,
    startOffsetSec = 0,
    gainLevel = 0.08,
    endFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffsetSec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.linearRampToValueAtTime(endFreq, now + durationSec);
    }

    gain.gain.setValueAtTime(gainLevel, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.005);
  }

  public playStepTick(): void {
    this.beep(190, 0.022, 0, 0.035, 140);
  }

  public playTurn(): void {
    this.beep(420, 0.045, 0, 0.065, 620);
  }

  public playFlip(): void {
    this.beep(660, 0.06, 0, 0.075, 280);
    this.beep(280, 0.06, 0.06, 0.075, 660);
  }

  public playFault(): void {
    // Classic harsh ZX Spectrum buzz
    this.beep(115, 0.09, 0, 0.14, 72);
    this.beep(88, 0.14, 0.09, 0.14, 54);
  }

  public playChaserKnotted(): void {
    // Crisp celebratory Spectrum arpeggio
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => this.beep(n, 0.055, idx * 0.05, 0.085));
  }

  public playVictory(): void {
    const melody = [523.25, 659.25, 783.99, 659.25, 1046.5, 1318.5];
    melody.forEach((n, idx) => this.beep(n, 0.11, idx * 0.095, 0.09));
  }

  public playGameOver(): void {
    const melody = [392.0, 349.23, 311.13, 261.63, 196.0];
    melody.forEach((n, idx) => this.beep(n, 0.14, idx * 0.12, 0.1));
  }
}
