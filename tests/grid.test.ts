import { describe, expect, it } from 'vitest';
import { CELL_EMPTY, CELL_PLAYER, ToroidalGrid } from '../src/engine/grid';

describe('ToroidalGrid (16×16×16)', () => {
  it('wraps negative and overflow coordinates cleanly across all 3 axes', () => {
    const grid = new ToroidalGrid(16);
    expect(grid.totalCells).toBe(4096);
    grid.set(-1, 16, 33, CELL_PLAYER);
    expect(grid.get(15, 0, 1)).toBe(CELL_PLAYER);
    expect(grid.getOccupiedCount()).toBe(1);
  });

  it('computes shortest signed wrapped deltas in [-8, 8)', () => {
    const grid = new ToroidalGrid(16);
    expect(grid.signedDelta(15, 0)).toBe(1);
    expect(grid.signedDelta(0, 15)).toBe(-1);
    expect(grid.signedDelta(2, 14)).toBe(-4);
    expect(grid.signedDelta(14, 2)).toBe(4);
  });

  it('tracks occupancy count and density accurately', () => {
    const grid = new ToroidalGrid(16);
    grid.set(1, 2, 3, CELL_PLAYER);
    grid.set(1, 2, 3, CELL_PLAYER); // Idempotent overwrite
    expect(grid.getOccupiedCount()).toBe(1);
    expect(grid.getDensity()).toBeCloseTo(1 / 4096, 8);
    grid.set(1, 2, 3, CELL_EMPTY);
    expect(grid.getOccupiedCount()).toBe(0);
  });

  it('measures wrapped ray clearance across boundaries', () => {
    const grid = new ToroidalGrid(16);
    grid.set(1, 8, 8, CELL_PLAYER); // 3 cells ahead of x=14 along +X (15, 0, 1)
    expect(grid.rayClearance({ x: 14, y: 8, z: 8 }, { x: 1, y: 0, z: 0 }, 8)).toBe(2);
  });
});
