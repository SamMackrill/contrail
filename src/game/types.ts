import { Orientation, TurnAction, Vec3 } from '../engine/math3d';

export type SpeedMode = 'slow' | 'medium' | 'fast';
export type RenderStyle = 'authentic' | 'smooth';
export type GameStatus = 'menu' | 'playing' | 'paused' | 'won' | 'lost';

export interface GameConfig {
  gridSize: number;
  speed: SpeedMode;
  chaserCount: number; // 1..4 (original supports up to 4 chasers)
  maxFaults: number; // Number of faults before KNOTted
  targetScore: number; // Score that fills the SCORE gauge to trigger victory
  demoMode: boolean; // Faithful "Demonstration required? y/n" autopilot
  renderStyle: RenderStyle;
  crtEffect: boolean;
  assistHud: boolean;
  endlessAfterWin: boolean;
}

export const SPEED_STEP_MS: Record<SpeedMode, number> = {
  slow: 420,
  medium: 280,
  fast: 175,
};

export const DEFAULT_CONFIG: GameConfig = {
  gridSize: 16,
  speed: 'medium',
  chaserCount: 4,
  maxFaults: 8,
  targetScore: 1000,
  demoMode: false,
  renderStyle: 'smooth',
  crtEffect: true,
  assistHud: true,
  endlessAfterWin: false,
};

export interface Agent {
  id: number; // CELL_PLAYER (1) or CELL_CHASER_BASE + idx (2..5)
  isPlayer: boolean;
  pos: Vec3;
  prevPos: Vec3;
  orientation: Orientation;
  prevOrientation: Orientation;
  alive: boolean;
  respawnTicks: number;
  stepsSinceTurn: number;
}

export type GameEventType =
  | 'step'
  | 'turn'
  | 'flip'
  | 'player_fault'
  | 'chaser_hit_player_trail'
  | 'chaser_crashed'
  | 'chaser_respawn'
  | 'victory'
  | 'game_over';

export interface GameEvent {
  type: GameEventType;
  points?: number;
  agentId?: number;
  message?: string;
}

export interface KeyBindings {
  left: string[];
  right: string[];
  up: string[];
  down: string[];
  flip: string[];
  rollLeft: string[];
  rollRight: string[];
  pause: string[];
  mute: string[];
}

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  left: ['ArrowLeft', 'KeyA', 'KeyO', 'Digit5'],
  right: ['ArrowRight', 'KeyD', 'KeyP', 'Digit8'],
  up: ['ArrowUp', 'KeyW', 'KeyQ', 'Digit7'],
  down: ['ArrowDown', 'KeyS', 'KeyZ', 'Digit6'],
  flip: ['Space', 'KeyF', 'Digit0'],
  rollLeft: ['KeyJ'],
  rollRight: ['KeyK'],
  pause: ['KeyH', 'Escape'],
  mute: ['KeyM'],
};

export interface QueuedTurn {
  action: TurnAction;
}
