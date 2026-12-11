/**
 * Authentic Sinclair ZX Spectrum 15-color hardware palette.
 * Standard (BRIGHT=0) uses 0xD7 (~215) channel intensity; BRIGHT=1 uses 0xFF (255).
 */
export const ZX_PALETTE = {
  black: '#000000',
  blue: '#0000D7',
  red: '#D70000',
  magenta: '#D700D7',
  green: '#00D700',
  cyan: '#00D7D7',
  yellow: '#D7D700',
  white: '#D7D7D7',

  brightBlue: '#0000FF',
  brightRed: '#FF0000',
  brightMagenta: '#FF00FF',
  brightGreen: '#00FF00',
  brightCyan: '#00FFFF',
  brightYellow: '#FFFF00',
  brightWhite: '#FFFFFF',
} as const;

export type WorldAxis = 'x' | 'y' | 'z';

/**
 * Exact 1983 Knot in 3D world-axis face color mapping verified directly from both
 * original ZX Spectrum snapshots (.SP and .Z80):
 *   Player trail  -> ±X: Yellow,  ±Y: Green, ±Z: Cyan
 *   Chaser trails -> ±X: Magenta, ±Y: Blue,  ±Z: Red
 *
 * Locking face colors to world axes serves as a built-in 3D compass and keeps
 * block faces color-consistent during smooth 90° turns.
 */
export function getCubeFaceColor(
  isPlayer: boolean,
  axis: WorldAxis,
  isHead = false
): string {
  if (isPlayer) {
    switch (axis) {
      case 'x':
        return isHead ? ZX_PALETTE.brightYellow : ZX_PALETTE.yellow;
      case 'y':
        return isHead ? ZX_PALETTE.brightGreen : ZX_PALETTE.green;
      case 'z':
        return isHead ? ZX_PALETTE.brightCyan : ZX_PALETTE.cyan;
    }
  } else {
    switch (axis) {
      case 'x':
        return isHead ? ZX_PALETTE.brightMagenta : ZX_PALETTE.magenta;
      case 'y':
        return isHead ? ZX_PALETTE.brightBlue : ZX_PALETTE.blue;
      case 'z':
        return isHead ? ZX_PALETTE.brightRed : ZX_PALETTE.red;
    }
  }
}
