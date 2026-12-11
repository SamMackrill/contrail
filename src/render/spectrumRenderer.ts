import { CELL_EMPTY, CELL_PLAYER } from '../engine/grid';
import {
  Orientation,
  slerpOrientation,
  Vec3,
} from '../engine/math3d';
import { KnotSimulation } from '../game/simulation';
import { getCubeFaceColor, WorldAxis, ZX_PALETTE } from './palette';
import { GameRenderer } from './renderer';

interface FaceDef {
  normal: Vec3;
  verts: [Vec3, Vec3, Vec3, Vec3];
}

// 6 unit-cube faces (half-extent 0.5) centered at origin
const CUBE_FACES: readonly FaceDef[] = [
  {
    normal: { x: 1, y: 0, z: 0 },
    verts: [
      { x: 0.5, y: -0.5, z: -0.5 },
      { x: 0.5, y: 0.5, z: -0.5 },
      { x: 0.5, y: 0.5, z: 0.5 },
      { x: 0.5, y: -0.5, z: 0.5 },
    ],
  },
  {
    normal: { x: -1, y: 0, z: 0 },
    verts: [
      { x: -0.5, y: -0.5, z: 0.5 },
      { x: -0.5, y: 0.5, z: 0.5 },
      { x: -0.5, y: 0.5, z: -0.5 },
      { x: -0.5, y: -0.5, z: -0.5 },
    ],
  },
  {
    normal: { x: 0, y: 1, z: 0 },
    verts: [
      { x: -0.5, y: 0.5, z: -0.5 },
      { x: -0.5, y: 0.5, z: 0.5 },
      { x: 0.5, y: 0.5, z: 0.5 },
      { x: 0.5, y: 0.5, z: -0.5 },
    ],
  },
  {
    normal: { x: 0, y: -1, z: 0 },
    verts: [
      { x: -0.5, y: -0.5, z: 0.5 },
      { x: -0.5, y: -0.5, z: -0.5 },
      { x: 0.5, y: -0.5, z: -0.5 },
      { x: 0.5, y: -0.5, z: 0.5 },
    ],
  },
  {
    normal: { x: 0, y: 0, z: 1 },
    verts: [
      { x: 0.5, y: -0.5, z: 0.5 },
      { x: 0.5, y: 0.5, z: 0.5 },
      { x: -0.5, y: 0.5, z: 0.5 },
      { x: -0.5, y: -0.5, z: 0.5 },
    ],
  },
  {
    normal: { x: 0, y: 0, z: -1 },
    verts: [
      { x: -0.5, y: -0.5, z: -0.5 },
      { x: -0.5, y: 0.5, z: -0.5 },
      { x: 0.5, y: 0.5, z: -0.5 },
      { x: 0.5, y: -0.5, z: -0.5 },
    ],
  },
];

interface SortableCube {
  wx: number;
  wy: number;
  wz: number;
  gx: number;
  gy: number;
  gz: number;
  owner: number;
  isHead: boolean;
  distSq: number;
}

const NEAR_Z = 0.08;
const VIEW_RANGE = 8; // Covers half of the 16×16×16 toroidal cube seamlessly

/**
 * Faithful 256×192 ZX Spectrum first-person 3D solid-beam renderer & trapezoid HUD console.
 * Supports both 'authentic' (native 256×192 stepped pixels) and 'smooth' (512×384 60fps interpolated).
 */
export class SpectrumRenderer implements GameRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private currentScale = 2;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;
    this.setResolutionScale(2);
  }

  private setResolutionScale(scale: number): void {
    if (this.currentScale === scale && this.canvas.width === 256 * scale) return;
    this.currentScale = scale;
    this.canvas.width = 256 * scale;
    this.canvas.height = 192 * scale;
    this.ctx.imageSmoothingEnabled = false;
  }

  public render(sim: KnotSimulation, timeMs: number, overlayBanner?: string): void {
    const isAuthentic = sim.config.renderStyle === 'authentic';
    const scale = isAuthentic ? 1 : 2;
    this.setResolutionScale(scale);

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(scale, scale);

    // 1. Viewport background (exact ZX Spectrum white paper #D7D7D7 + 8px black left gutter)
    ctx.fillStyle = ZX_PALETTE.black;
    ctx.fillRect(0, 0, 256, 192);

    ctx.fillStyle = ZX_PALETTE.white;
    ctx.fillRect(8, 0, 248, 168);

    // Clip 3D rendering strictly to the 248×168 viewport (cols 1..31, rows 0..20)
    ctx.save();
    ctx.beginPath();
    ctx.rect(8, 0, 248, 168);
    ctx.clip();

    this.render3DWorld(ctx, sim, timeMs, isAuthentic);
    this.renderCrosshair(ctx, sim, timeMs);

    // In-viewport classic Spectrum banner strip (e.g. "This game is KNOT in 3D")
    const banner = overlayBanner ?? (sim.lastBannerMessage || undefined);
    if (banner) {
      this.renderCenterBanner(ctx, banner);
    }

    ctx.restore();

    // 2. Authentic bottom trapezoidal dashboard (rows 21..23, y = 168..191)
    this.renderBottomDashboard(ctx, sim);

    ctx.restore();
  }

  private render3DWorld(
    ctx: CanvasRenderingContext2D,
    sim: KnotSimulation,
    timeMs: number,
    isAuthentic: boolean
  ): void {
    const grid = sim.grid;
    const player = sim.player;

    // Camera pose (stepped in authentic 1983 mode, smoothly interpolated in smooth mode)
    const t = isAuthentic || sim.status !== 'playing' ? 1 : sim.stepProgress;
    const turnT = Math.min(1, t * 1.65); // Crisp turn completion within first 60% of step

    const moveDx = grid.signedDelta(player.prevPos.x, player.pos.x);
    const moveDy = grid.signedDelta(player.prevPos.y, player.pos.y);
    const moveDz = grid.signedDelta(player.prevPos.z, player.pos.z);

    // Base integer cell is player.prevPos; fractional offset is moveDelta * t
    const baseX = player.prevPos.x;
    const baseY = player.prevPos.y;
    const baseZ = player.prevPos.z;
    const fracX = moveDx * t;
    const fracY = moveDy * t;
    const fracZ = moveDz * t;

    const camOrient: Orientation = isAuthentic
      ? player.orientation
      : slerpOrientation(player.prevOrientation, player.orientation, turnT);

    // Subtle distance vanishing-point guides (very faint in smooth mode only, pure clean white in authentic mode)
    const cxScreen = 132;
    const cyScreen = 84;
    const focal = 112;

    if (!isAuthentic) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.05)';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(cxScreen, cyScreen);
      ctx.moveTo(256, 0);
      ctx.lineTo(cxScreen, cyScreen);
      ctx.moveTo(8, 168);
      ctx.lineTo(cxScreen, cyScreen);
      ctx.moveTo(256, 168);
      ctx.lineTo(cxScreen, cyScreen);
      ctx.stroke();
    }

    // Build lookup set of active chaser heads for bright pulsing highlight
    const chaserHeadKeys = new Set<number>();
    for (const c of sim.chasers) {
      if (c.alive) {
        chaserHeadKeys.add(grid.index(c.pos.x, c.pos.y, c.pos.z));
      }
    }
    const pulseOn = Math.floor(timeMs / 180) % 2 === 0;

    // Collect occupied cubes within the toroidal cube [-8..7]^3 around basePos
    const cubes: SortableCube[] = [];
    const half = Math.floor(grid.size / 2);

    for (let dz = -half; dz < half; dz++) {
      for (let dy = -half; dy < half; dy++) {
        for (let dx = -half; dx < half; dx++) {
          const gx = grid.wrap(baseX + dx);
          const gy = grid.wrap(baseY + dy);
          const gz = grid.wrap(baseZ + dz);
          const owner = grid.get(gx, gy, gz);
          if (owner === CELL_EMPTY) continue;

          // Skip player's own immediate body cell(s) so camera isn't blocked from inside
          if (dx === 0 && dy === 0 && dz === 0) continue;
          if (dx === moveDx && dy === moveDy && dz === moveDz) continue;

          // Camera-relative world displacement
          const wx = dx - fracX;
          const wy = dy - fracY;
          const wz = dz - fracZ;

          // Transform center into camera basis
          const camZ =
            wx * camOrient.forward.x + wy * camOrient.forward.y + wz * camOrient.forward.z;
          if (camZ < -0.5 || camZ > VIEW_RANGE + 0.5) continue;

          const camX =
            wx * camOrient.right.x + wy * camOrient.right.y + wz * camOrient.right.z;
          const camY =
            wx * camOrient.up.x + wy * camOrient.up.y + wz * camOrient.up.z;

          // Broad frustum cull (generous margin for 0.5 half-extent cubes)
          const zBound = Math.max(0.4, camZ) + 0.7;
          if (Math.abs(camX) > zBound * 1.45 || Math.abs(camY) > zBound * 1.1) continue;

          const distSq = wx * wx + wy * wy + wz * wz;
          const isHead =
            owner !== CELL_PLAYER && pulseOn && chaserHeadKeys.has(grid.index(gx, gy, gz));

          cubes.push({ wx, wy, wz, gx, gy, gz, owner, isHead, distSq });
        }
      }
    }

    // Exact painter's algorithm for axis-aligned voxel grid: farthest cube first
    cubes.sort((a, b) => b.distSq - a.distSq);

    for (let i = 0; i < cubes.length; i++) {
      const cube = cubes[i];
      const isPlayer = cube.owner === CELL_PLAYER;

      for (let f = 0; f < 6; f++) {
        const face = CUBE_FACES[f];
        const n = face.normal;

        // Backface cull: face center relative to camera is (wx + 0.5*nx, wy + 0.5*ny, wz + 0.5*nz)
        const fcx = cube.wx + n.x * 0.5;
        const fcy = cube.wy + n.y * 0.5;
        const fcz = cube.wz + n.z * 0.5;
        if (fcx * n.x + fcy * n.y + fcz * n.z >= 0) continue;

        // Neighbor cull: merge adjacent same-team cubes into sleek unbroken beams
        const neighborOwner = grid.get(cube.gx + n.x, cube.gy + n.y, cube.gz + n.z);
        const sameTeam =
          neighborOwner !== CELL_EMPTY &&
          (neighborOwner === CELL_PLAYER) === isPlayer;
        if (sameTeam) continue;

        // Transform 4 face vertices into camera space
        const camVerts: Vec3[] = [];
        let allBehind = true;
        for (let v = 0; v < 4; v++) {
          const lv = face.verts[v];
          const px = cube.wx + lv.x;
          const py = cube.wy + lv.y;
          const pz = cube.wz + lv.z;
          const vx =
            px * camOrient.right.x + py * camOrient.right.y + pz * camOrient.right.z;
          const vy =
            px * camOrient.up.x + py * camOrient.up.y + pz * camOrient.up.z;
          const vz =
            px * camOrient.forward.x + py * camOrient.forward.y + pz * camOrient.forward.z;
          if (vz > NEAR_Z) allBehind = false;
          camVerts.push({ x: vx, y: vy, z: vz });
        }
        if (allBehind) continue;

        // Clip quad against near plane z = NEAR_Z so side beams smoothly pass beside camera
        const clipped = clipPolygonNearPlane(camVerts, NEAR_Z);
        if (clipped.length < 3) continue;

        // World-axis face color (verified from original 1983 .SP and .Z80 snapshots)
        const worldAxis = classifyWorldAxis(n);
        const fillColor = getCubeFaceColor(isPlayer, worldAxis, cube.isHead);

        ctx.beginPath();
        for (let p = 0; p < clipped.length; p++) {
          const pt = clipped[p];
          const sx = cxScreen + (pt.x / pt.z) * focal;
          const sy = cyScreen - (pt.y / pt.z) * focal;
          if (p === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fillStyle = fillColor;
        ctx.fill();

        // Tiny same-color stroke eliminates subpixel seams between adjacent merged beam faces
        if (!isAuthentic) {
          ctx.strokeStyle = fillColor;
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }
      }
    }
  }

  private renderCrosshair(ctx: CanvasRenderingContext2D, sim: KnotSimulation, timeMs: number): void {
    // Authentic small diagonal '×' crosshair dead center at (132, 84) with 1px center gap
    const cx = 132;
    const cy = 84;
    const clearance = sim.status === 'playing' ? sim.getForwardClearance(3) : 3;
    const dangerFlash = clearance === 0 && Math.floor(timeMs / 100) % 2 === 0;

    ctx.strokeStyle = dangerFlash ? ZX_PALETTE.brightRed : ZX_PALETTE.black;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    // Top-left arm
    ctx.moveTo(cx - 4, cy - 4);
    ctx.lineTo(cx - 1.5, cy - 1.5);
    // Top-right arm
    ctx.moveTo(cx + 4, cy - 4);
    ctx.lineTo(cx + 1.5, cy - 1.5);
    // Bottom-left arm
    ctx.moveTo(cx - 4, cy + 4);
    ctx.lineTo(cx - 1.5, cy + 1.5);
    // Bottom-right arm
    ctx.moveTo(cx + 4, cy + 4);
    ctx.lineTo(cx + 1.5, cy + 1.5);
    ctx.stroke();
  }

  private renderCenterBanner(ctx: CanvasRenderingContext2D, text: string): void {
    // Classic ZX Spectrum row-12 black-on-white paper strip (matching "This game is KNOT in 3D")
    const y = 96;
    const h = 9;
    ctx.font = 'bold 8px "Courier New", monospace';
    const textWidth = Math.min(236, Math.ceil(ctx.measureText(text).width) + 8);
    const x = Math.floor(132 - textWidth / 2);

    ctx.fillStyle = ZX_PALETTE.white;
    ctx.fillRect(x, y, textWidth, h);

    ctx.fillStyle = ZX_PALETTE.black;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 132, y + h / 2 + 0.5, 232);
  }

  private renderBottomDashboard(ctx: CanvasRenderingContext2D, sim: KnotSimulation): void {
    // Exact bottom trapezoidal dashboard from the 1983 ZX Spectrum Knot in 3D screen (y = 168..191)
    ctx.fillStyle = ZX_PALETTE.black;
    ctx.fillRect(0, 168, 256, 24);

    // Outer white trapezoid bezel
    ctx.strokeStyle = ZX_PALETTE.white;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(7.5, 191.5);
    ctx.lineTo(14.5, 170.5);
    ctx.lineTo(248.5, 170.5);
    ctx.lineTo(255.5, 191.5);
    ctx.stroke();

    // Gauge bar geometry (x = 27..192, width = 165px, height = 9px)
    const barX = 27;
    const barY = 176;
    const barW = 165;
    const barH = 9;

    // Quarter tick marks above the gauge bar (25%, 50%, 75%)
    ctx.fillStyle = ZX_PALETTE.white;
    for (let q = 1; q <= 3; q++) {
      const tx = Math.round(barX + (barW * q) / 4);
      ctx.fillRect(tx, barY - 2, 1, 2);
    }

    // White gauge strip background
    ctx.fillStyle = ZX_PALETTE.white;
    ctx.fillRect(barX, barY, barW, barH);

    // Track 1 (top 3px): SCORE progress toward targetScore
    const scoreFrac = Math.max(0, Math.min(1, sim.score / Math.max(1, sim.config.targetScore)));
    const scoreW = Math.round(scoreFrac * barW);
    if (scoreW > 0) {
      ctx.fillStyle = ZX_PALETTE.black;
      ctx.fillRect(barX, barY, scoreW, 2);
      ctx.fillStyle = ZX_PALETTE.green;
      ctx.fillRect(barX, barY, Math.max(0, scoreW - 1), 1);
    }

    // Track 2 (middle 3px): DENSITY (grid occupancy %)
    const densityFrac = Math.max(0, Math.min(1, sim.grid.getDensity()));
    const densityW = Math.round(densityFrac * barW);
    if (densityW > 0) {
      ctx.fillStyle = ZX_PALETTE.blue;
      ctx.fillRect(barX, barY + 3, densityW, 3);
    }

    // Track 3 (bottom 3px): FAULTS (fills red left-to-right until game over)
    const faultFrac = Math.max(0, Math.min(1, sim.faults / Math.max(1, sim.config.maxFaults)));
    const faultW = Math.round(faultFrac * barW);
    if (faultW > 0) {
      ctx.fillStyle = ZX_PALETTE.red;
      ctx.fillRect(barX, barY + 6, faultW, 3);
    }

    // Three angled white pointer lines connecting the 3 tracks to SCORE / DENSITY / FAULTS
    ctx.strokeStyle = ZX_PALETTE.white;
    ctx.lineWidth = 1;
    ctx.beginPath();
    // Top -> SCORE
    ctx.moveTo(194, 177.5);
    ctx.lineTo(203, 173.5);
    // Middle -> DENSITY
    ctx.moveTo(194, 180.5);
    ctx.lineTo(203, 180.5);
    // Bottom -> FAULTS
    ctx.moveTo(194, 183.5);
    ctx.lineTo(203, 187.5);
    ctx.stroke();

    // Right-hand stacked labels matching original layout
    ctx.fillStyle = ZX_PALETTE.white;
    ctx.font = 'bold 6.5px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('SCORE', 206, 174);
    ctx.fillText('DENSITY', 206, 181);
    ctx.fillText('FAULTS', 206, 188);
  }
}

function classifyWorldAxis(normal: Vec3): WorldAxis {
  if (Math.abs(normal.x) > 0.5) return 'x';
  if (Math.abs(normal.y) > 0.5) return 'y';
  return 'z';
}

function clipPolygonNearPlane(verts: Vec3[], nearZ: number): Vec3[] {
  const out: Vec3[] = [];
  const count = verts.length;
  for (let i = 0; i < count; i++) {
    const curr = verts[i];
    const prev = verts[(i + count - 1) % count];
    const currIn = curr.z >= nearZ;
    const prevIn = prev.z >= nearZ;

    if (currIn !== prevIn) {
      const t = (nearZ - prev.z) / (curr.z - prev.z);
      out.push({
        x: prev.x + (curr.x - prev.x) * t,
        y: prev.y + (curr.y - prev.y) * t,
        z: nearZ,
      });
    }
    if (currIn) {
      out.push(curr);
    }
  }
  return out;
}
