import { describe, expect, it } from 'vitest';
import {
  applyTurn,
  createDefaultOrientation,
  cross3,
  dot3,
  eq3,
  len3,
  Orientation,
  slerpOrientation,
  TurnAction,
} from '../src/engine/math3d';

function assertOrthonormal(o: Orientation) {
  expect(len3(o.forward)).toBeCloseTo(1, 5);
  expect(len3(o.up)).toBeCloseTo(1, 5);
  expect(len3(o.right)).toBeCloseTo(1, 5);
  expect(dot3(o.forward, o.up)).toBeCloseTo(0, 5);
  expect(dot3(o.forward, o.right)).toBeCloseTo(0, 5);
  expect(dot3(o.up, o.right)).toBeCloseTo(0, 5);
  // Invariant: right = cross(up, forward)
  const expectedRight = cross3(o.up, o.forward);
  expect(o.right.x).toBeCloseTo(expectedRight.x, 5);
  expect(o.right.y).toBeCloseTo(expectedRight.y, 5);
  expect(o.right.z).toBeCloseTo(expectedRight.z, 5);
}

describe('math3d Orientation', () => {
  it('preserves orthonormal basis invariant across every turn sequence', () => {
    const actions: TurnAction[] = [
      'left',
      'up',
      'right',
      'down',
      'rollLeft',
      'flip',
      'up',
      'up',
      'rollRight',
      'left',
    ];
    let o = createDefaultOrientation();
    assertOrthonormal(o);
    for (const a of actions) {
      o = applyTurn(o, a);
      assertOrthonormal(o);
    }
  });

  it('returns to initial orientation after 4 consecutive turns on any axis', () => {
    const start = createDefaultOrientation();
    for (const action of ['left', 'right', 'up', 'down', 'rollLeft', 'rollRight'] as TurnAction[]) {
      let o = start;
      for (let i = 0; i < 4; i++) {
        o = applyTurn(o, action);
      }
      expect(eq3(o.forward, start.forward)).toBe(true);
      expect(eq3(o.up, start.up)).toBe(true);
      expect(eq3(o.right, start.right)).toBe(true);
    }
  });

  it('flips 180 degrees around forward and restores after two flips', () => {
    const start = createDefaultOrientation();
    const flipped = applyTurn(start, 'flip');
    expect(eq3(flipped.forward, start.forward)).toBe(true);
    expect(flipped.up).toEqual({ x: 0, y: -1, z: 0 });
    expect(flipped.right).toEqual({ x: -1, y: 0, z: 0 });
    const restored = applyTurn(flipped, 'flip');
    expect(eq3(restored.up, start.up)).toBe(true);
    expect(eq3(restored.right, start.right)).toBe(true);
  });

  it('smoothly interpolates all cardinal turns while preserving orthonormality', () => {
    const start = createDefaultOrientation();
    for (const action of ['left', 'right', 'up', 'down', 'rollLeft', 'rollRight', 'flip'] as TurnAction[]) {
      const end = applyTurn(start, action);
      const mid = slerpOrientation(start, end, 0.5);
      assertOrthonormal(mid);
      const done = slerpOrientation(start, end, 1);
      expect(eq3(done.forward, end.forward)).toBe(true);
    }
  });
});
