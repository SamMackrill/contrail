import { describe, expect, it } from 'vitest';
import { CELL_PLAYER } from '../src/engine/grid';
import { KnotSimulation } from '../src/game/simulation';

// Deterministic LCG PRNG for reproducible tests
function makeRng(seed = 42): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe('KnotSimulation', () => {
  it('advances player forward, leaves permanent trail, and wraps toroidally', () => {
    const sim = new KnotSimulation({ chaserCount: 0, speed: 'medium' }, makeRng());
    sim.startNewGame();
    const startPos = { ...sim.player.pos };

    // Move 15 steps along +Z (leaving 16th cell = startPos directly ahead!)
    for (let i = 0; i < 15; i++) {
      const evs = sim.stepTick();
      expect(evs.some((e) => e.type === 'step')).toBe(true);
    }

    expect(sim.grid.getOccupiedCount()).toBe(16);
    expect(sim.player.pos.z).toBe((startPos.z + 15) % 16);

    // 16th step loops into our own starting trail -> FAULT!
    const faultEvs = sim.stepTick();
    expect(faultEvs.some((e) => e.type === 'player_fault')).toBe(true);
    expect(sim.faults).toBe(1);
  });

  it('triggers game over (KNOTted) when fault bar fills up', () => {
    const sim = new KnotSimulation({ chaserCount: 0, maxFaults: 2 }, makeRng());
    sim.startNewGame();

    // Block all 4 cells around player except none? Block immediate forward cell twice
    const p = sim.player.pos;
    sim.grid.set(p.x, p.y, p.z + 1, CELL_PLAYER);
    const ev1 = sim.stepTick();
    expect(ev1.some((e) => e.type === 'player_fault')).toBe(true);
    expect(sim.status).toBe('playing');

    // Clear recovery tick
    sim.stepTick();
    // Place obstacle directly ahead of current player heading
    const f = sim.player.orientation.forward;
    sim.grid.set(sim.player.pos.x + f.x, sim.player.pos.y + f.y, sim.player.pos.z + f.z, CELL_PLAYER);
    const ev2 = sim.stepTick();
    expect(ev2.some((e) => e.type === 'game_over')).toBe(true);
    expect(sim.status).toBe('lost');
  });

  it('awards +100 score when a chaser collides with the player trail', () => {
    const sim = new KnotSimulation({ chaserCount: 1, targetScore: 5000 }, makeRng());
    sim.startNewGame();
    const chaser = sim.chasers[0];

    // Box chaser in on all sides with PLAYER trail cells so its next move hits player trail
    const dirs = [
      { x: 1, y: 0, z: 0 },
      { x: -1, y: 0, z: 0 },
      { x: 0, y: 1, z: 0 },
      { x: 0, y: -1, z: 0 },
      { x: 0, y: 0, z: 1 },
      { x: 0, y: 0, z: -1 },
    ];
    for (const d of dirs) {
      sim.grid.set(chaser.pos.x + d.x, chaser.pos.y + d.y, chaser.pos.z + d.z, CELL_PLAYER);
    }

    const evs = sim.stepTick();
    expect(evs.some((e) => e.type === 'chaser_hit_player_trail')).toBe(true);
    expect(sim.chasersKnotted).toBe(1);
    expect(sim.score).toBeGreaterThanOrEqual(100);
  });

  it('triggers classic victory when reaching target score', () => {
    const sim = new KnotSimulation({ chaserCount: 0, targetScore: 10, speed: 'medium' }, makeRng());
    sim.startNewGame();
    for (let i = 0; i < 6; i++) {
      sim.stepTick();
    }
    expect(sim.status).toBe('won');
  });
});
