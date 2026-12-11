import { CELL_EMPTY, CELL_PLAYER, ToroidalGrid } from '../engine/grid';
import { ZX_PALETTE } from './palette';

/**
 * Interactive 3D orbit viewer of the 16×16×16 knot cube—displayed on Game Over / Victory
 * so the player can spin and admire the 3D knot they and the chasers wove.
 */
export class KnotOverviewRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  public yaw = 0.65;
  public pitch = 0.42;
  public autoRotate = true;

  private dragging = false;
  private lastX = 0;
  private lastY = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to initialize overview canvas context');
    this.ctx = ctx;

    canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.autoRotate = false;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.yaw += dx * 0.012;
      this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch + dy * 0.012));
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    canvas.addEventListener('pointerup', () => {
      this.dragging = false;
    });
  }

  public render(grid: ToroidalGrid, dtSec: number): void {
    if (this.autoRotate) {
      this.yaw += dtSec * 0.45;
    }

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.fillStyle = '#090c14';
    ctx.fillRect(0, 0, w, h);

    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);
    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);

    const half = (grid.size - 1) / 2;
    const scale = Math.min(w, h) * 0.82;
    const camDist = grid.size * 1.95;

    const project = (x: number, y: number, z: number) => {
      const rx = x * cosY - z * sinY;
      const rz = x * sinY + z * cosY;
      const ry = y * cosP - rz * sinP;
      const rz2 = y * sinP + rz * cosP + camDist;
      return {
        sx: w / 2 + (rx / rz2) * scale,
        sy: h / 2 - (ry / rz2) * scale,
        depth: rz2,
      };
    };

    // Draw outer 16×16×16 wireframe cube bounds
    const b = grid.size / 2;
    const corners = [
      project(-b, -b, -b),
      project(b, -b, -b),
      project(b, b, -b),
      project(-b, b, -b),
      project(-b, -b, b),
      project(b, -b, b),
      project(b, b, b),
      project(-b, b, b),
    ];
    const edges: Array<[number, number]> = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];

    ctx.strokeStyle = 'rgba(215, 215, 215, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [i, j] of edges) {
      ctx.moveTo(corners[i].sx, corners[i].sy);
      ctx.lineTo(corners[j].sx, corners[j].sy);
    }
    ctx.stroke();

    // Collect occupied voxels and draw back-to-front
    const points: Array<{ sx: number; sy: number; depth: number; size: number; isPlayer: boolean }> = [];
    for (let z = 0; z < grid.size; z++) {
      for (let y = 0; y < grid.size; y++) {
        for (let x = 0; x < grid.size; x++) {
          const val = grid.get(x, y, z);
          if (val === CELL_EMPTY) continue;
          const p = project(x - half, y - half, z - half);
          points.push({
            sx: p.sx,
            sy: p.sy,
            depth: p.depth,
            size: Math.max(2.5, (scale / p.depth) * 0.78),
            isPlayer: val === CELL_PLAYER,
          });
        }
      }
    }

    points.sort((a, b2) => b2.depth - a.depth);

    for (const pt of points) {
      const r = pt.size / 2;
      ctx.fillStyle = pt.isPlayer ? ZX_PALETTE.yellow : ZX_PALETTE.magenta;
      ctx.fillRect(pt.sx - r, pt.sy - r, pt.size, pt.size);
      ctx.fillStyle = pt.isPlayer ? ZX_PALETTE.green : ZX_PALETTE.red;
      ctx.fillRect(pt.sx - r, pt.sy - r, pt.size, Math.max(1, pt.size * 0.35));
    }
  }
}
