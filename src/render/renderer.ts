import { KnotSimulation } from '../game/simulation';

/**
 * Swappable renderer interface so additional renderers (e.g., WebGL / Three.js / VR)
 * can be added later without changing the core simulation.
 */
export interface GameRenderer {
  render(sim: KnotSimulation, timeMs: number, overlayBanner?: string): void;
  resize?(): void;
}
