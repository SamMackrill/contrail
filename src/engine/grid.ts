import { Vec3 } from './math3d';

export const CELL_EMPTY = 0;
export const CELL_PLAYER = 1;
export const CELL_CHASER_BASE = 2; // Chasers use IDs 2, 3, 4, 5

export function isChaserCell(cellValue: number): boolean {
  return cellValue >= CELL_CHASER_BASE;
}

/**
 * Finite 3-torus cubic grid (default 16×16×16 = 4,096 cells), matching
 * the exact spatial volume of Malcolm Evans's 1983 ZX Spectrum Knot in 3D.
 */
export class ToroidalGrid {
  public readonly size: number;
  public readonly totalCells: number;
  private readonly cells: Uint8Array;
  private occupiedCount = 0;

  constructor(size = 16) {
    this.size = size;
    this.totalCells = size * size * size;
    this.cells = new Uint8Array(this.totalCells);
  }

  public wrap(n: number): number {
    const s = this.size;
    return ((n % s) + s) % s;
  }

  public wrapPos(p: Vec3): Vec3 {
    return {
      x: this.wrap(Math.round(p.x)),
      y: this.wrap(Math.round(p.y)),
      z: this.wrap(Math.round(p.z)),
    };
  }

  /**
   * Shortest signed wrapped displacement from `a` to `b` in [-size/2, size/2).
   */
  public signedDelta(a: number, b: number): number {
    const half = this.size / 2;
    let d = this.wrap(b) - this.wrap(a);
    if (d >= half) d -= this.size;
    if (d < -half) d += this.size;
    return d;
  }

  public index(x: number, y: number, z: number): number {
    const wx = this.wrap(x);
    const wy = this.wrap(y);
    const wz = this.wrap(z);
    return (wz * this.size + wy) * this.size + wx;
  }

  public get(x: number, y: number, z: number): number {
    return this.cells[this.index(x, y, z)];
  }

  public getAt(p: Vec3): number {
    return this.get(p.x, p.y, p.z);
  }

  public set(x: number, y: number, z: number, value: number): void {
    const idx = this.index(x, y, z);
    const prev = this.cells[idx];
    if (prev === CELL_EMPTY && value !== CELL_EMPTY) {
      this.occupiedCount++;
    } else if (prev !== CELL_EMPTY && value === CELL_EMPTY) {
      this.occupiedCount--;
    }
    this.cells[idx] = value;
  }

  public setAt(p: Vec3, value: number): void {
    this.set(p.x, p.y, p.z, value);
  }

  public isOccupied(x: number, y: number, z: number): boolean {
    return this.get(x, y, z) !== CELL_EMPTY;
  }

  public isOccupiedAt(p: Vec3): boolean {
    return this.getAt(p) !== CELL_EMPTY;
  }

  public clear(): void {
    this.cells.fill(CELL_EMPTY);
    this.occupiedCount = 0;
  }

  public getOccupiedCount(): number {
    return this.occupiedCount;
  }

  /** Fraction in [0, 1] of cells occupied. */
  public getDensity(): number {
    return this.occupiedCount / this.totalCells;
  }

  /** Percentage [0..100] of cells occupied. */
  public getDensityPercent(): number {
    return (this.occupiedCount / this.totalCells) * 100;
  }

  /**
   * Count consecutive empty cells starting 1 step ahead of `origin` along `dir`, up to `maxSteps`.
   */
  public rayClearance(origin: Vec3, dir: Vec3, maxSteps = 8): number {
    let steps = 0;
    let cx = origin.x;
    let cy = origin.y;
    let cz = origin.z;
    for (let i = 0; i < maxSteps; i++) {
      cx = this.wrap(cx + dir.x);
      cy = this.wrap(cy + dir.y);
      cz = this.wrap(cz + dir.z);
      if (this.isOccupied(cx, cy, cz)) break;
      steps++;
    }
    return steps;
  }

  /**
   * Find an empty cell, preferring cells at least `minDist` away from `avoidPos`.
   */
  public findOpenCell(avoidPos?: Vec3, minDist = 4, rng: () => number = Math.random): Vec3 | null {
    if (this.occupiedCount >= this.totalCells) return null;

    // Fast random sampling first
    for (let attempt = 0; attempt < 96; attempt++) {
      const x = Math.floor(rng() * this.size);
      const y = Math.floor(rng() * this.size);
      const z = Math.floor(rng() * this.size);
      if (this.isOccupied(x, y, z)) continue;
      if (avoidPos) {
        const dist =
          Math.abs(this.signedDelta(avoidPos.x, x)) +
          Math.abs(this.signedDelta(avoidPos.y, y)) +
          Math.abs(this.signedDelta(avoidPos.z, z));
        if (dist < minDist && attempt < 64) continue;
      }
      return { x, y, z };
    }

    // Deterministic scan fallback when grid is very dense
    for (let z = 0; z < this.size; z++) {
      for (let y = 0; y < this.size; y++) {
        for (let x = 0; x < this.size; x++) {
          if (!this.isOccupied(x, y, z)) {
            return { x, y, z };
          }
        }
      }
    }
    return null;
  }

  public rawCells(): Uint8Array {
    return this.cells;
  }
}
