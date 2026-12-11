import { CELL_CHASER_BASE, CELL_PLAYER, ToroidalGrid } from '../engine/grid';
import {
  add3,
  applyTurn,
  CARDINAL_DIRS,
  cloneOrientation,
  createDefaultOrientation,
  orientationFromForward,
  TurnAction,
  Vec3,
} from '../engine/math3d';
import { chooseChaserTurn, chooseDemoAutopilotTurn } from './ai';
import {
  Agent,
  DEFAULT_CONFIG,
  GameConfig,
  GameEvent,
  GameStatus,
  SPEED_STEP_MS,
} from './types';

export class KnotSimulation {
  public config: GameConfig;
  public grid: ToroidalGrid;
  public status: GameStatus = 'menu';
  public player: Agent;
  public chasers: Agent[] = [];

  public score = 0;
  public highScore = 0;
  public faults = 0;
  public chasersKnotted = 0;
  public ticks = 0;
  public maxDensityPercent = 0;
  public stepAccumulatorMs = 0;
  public stepProgress = 0; // [0..1] fraction into current step for smooth interpolation
  public recoveryTicks = 0; // Brief beat after a fault so player can reorient cleanly
  public lastBannerMessage = '';
  public bannerTimerMs = 0;

  private turnQueue: TurnAction[] = [];
  private readonly rng: () => number;

  constructor(config: Partial<GameConfig> = {}, rng: () => number = Math.random) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.rng = rng;
    this.grid = new ToroidalGrid(this.config.gridSize);
    this.player = this.createInitialPlayer();
    this.resetWorld();
  }

  private createInitialPlayer(): Agent {
    const mid = Math.floor(this.config.gridSize / 2);
    const startPos: Vec3 = { x: mid, y: mid, z: mid };
    const orient = createDefaultOrientation();
    return {
      id: CELL_PLAYER,
      isPlayer: true,
      pos: { ...startPos },
      prevPos: { ...startPos },
      orientation: cloneOrientation(orient),
      prevOrientation: cloneOrientation(orient),
      alive: true,
      respawnTicks: 0,
      stepsSinceTurn: 0,
    };
  }

  public startNewGame(overrides?: Partial<GameConfig>): void {
    if (overrides) {
      this.config = { ...this.config, ...overrides };
    }
    this.grid = new ToroidalGrid(this.config.gridSize);
    this.resetWorld();
    this.status = 'playing';
  }

  public resetWorld(): void {
    this.grid.clear();
    this.score = 0;
    this.faults = 0;
    this.chasersKnotted = 0;
    this.ticks = 0;
    this.maxDensityPercent = 0;
    this.stepAccumulatorMs = 0;
    this.stepProgress = 0;
    this.recoveryTicks = 0;
    this.turnQueue = [];
    this.lastBannerMessage = '';
    this.bannerTimerMs = 0;

    this.player = this.createInitialPlayer();
    this.grid.setAt(this.player.pos, CELL_PLAYER);

    // Spawn up to 4 computer-controlled chasers in distinct quadrants of the 16x16x16 cube
    const s = this.config.gridSize;
    const q1 = Math.floor(s * 0.25);
    const q3 = Math.floor(s * 0.75);
    const spawnSpecs: Array<{ pos: Vec3; dir: Vec3 }> = [
      { pos: { x: q1, y: q1, z: q3 }, dir: { x: 1, y: 0, z: 0 } },
      { pos: { x: q3, y: q3, z: q1 }, dir: { x: -1, y: 0, z: 0 } },
      { pos: { x: q3, y: q1, z: q3 }, dir: { x: 0, y: 1, z: 0 } },
      { pos: { x: q1, y: q3, z: q1 }, dir: { x: 0, y: -1, z: 0 } },
    ];

    this.chasers = [];
    const count = Math.max(0, Math.min(4, this.config.chaserCount));
    for (let i = 0; i < count; i++) {
      const spec = spawnSpecs[i];
      const orient = orientationFromForward(spec.dir);
      const id = CELL_CHASER_BASE + i;
      const chaser: Agent = {
        id,
        isPlayer: false,
        pos: { ...spec.pos },
        prevPos: { ...spec.pos },
        orientation: cloneOrientation(orient),
        prevOrientation: cloneOrientation(orient),
        alive: true,
        respawnTicks: 0,
        stepsSinceTurn: 0,
      };
      this.chasers.push(chaser);
      this.grid.setAt(chaser.pos, id);
    }

    this.updateDensityStats();
  }

  public getStepDurationMs(): number {
    return SPEED_STEP_MS[this.config.speed];
  }

  public queueTurn(action: TurnAction): boolean {
    if (this.status !== 'playing' || this.config.demoMode) return false;
    // Allow small 2-action input buffer so fast cornering feels crisp
    if (this.turnQueue.length >= 2) {
      this.turnQueue[this.turnQueue.length - 1] = action;
    } else {
      this.turnQueue.push(action);
    }
    return true;
  }

  public togglePause(): void {
    if (this.status === 'playing') {
      this.status = 'paused';
    } else if (this.status === 'paused') {
      this.status = 'playing';
    }
  }

  /**
   * Advance real-time accumulator by `dtMs` milliseconds, running 0+ discrete grid ticks.
   */
  public update(dtMs: number): GameEvent[] {
    if (this.bannerTimerMs > 0) {
      this.bannerTimerMs = Math.max(0, this.bannerTimerMs - dtMs);
      if (this.bannerTimerMs === 0) {
        this.lastBannerMessage = '';
      }
    }

    if (this.status !== 'playing') {
      return [];
    }

    const clampedDt = Math.min(dtMs, 250);
    this.stepAccumulatorMs += clampedDt;
    const stepMs = this.getStepDurationMs();
    const events: GameEvent[] = [];

    while (this.stepAccumulatorMs >= stepMs && this.status === 'playing') {
      this.stepAccumulatorMs -= stepMs;
      events.push(...this.stepTick());
    }

    this.stepProgress =
      this.status === 'playing' ? Math.min(1, this.stepAccumulatorMs / stepMs) : 1;

    return events;
  }

  /**
   * Execute exactly one discrete grid tick of the 16×16×16 Knot in 3D simulation.
   */
  public stepTick(): GameEvent[] {
    if (this.status !== 'playing') return [];

    const events: GameEvent[] = [];
    this.ticks++;

    // Snapshot previous state for smooth rendering interpolation
    this.player.prevPos = { ...this.player.pos };
    this.player.prevOrientation = cloneOrientation(this.player.orientation);
    for (const c of this.chasers) {
      c.prevPos = { ...c.pos };
      c.prevOrientation = cloneOrientation(c.orientation);
    }

    // 1. Determine player turn (user queue or demo autopilot)
    let turnAction: TurnAction | null = null;
    if (this.config.demoMode) {
      turnAction = chooseDemoAutopilotTurn(this.player, this.grid, this.rng);
    } else if (this.turnQueue.length > 0) {
      turnAction = this.turnQueue.shift() ?? null;
    }

    if (turnAction) {
      this.player.orientation = applyTurn(this.player.orientation, turnAction);
      this.player.stepsSinceTurn = 0;
      events.push({ type: turnAction === 'flip' ? 'flip' : 'turn', agentId: CELL_PLAYER });
    } else {
      this.player.stepsSinceTurn++;
    }

    // 2. Move player forward (unless pausing 1 recovery beat right after a fault)
    if (this.recoveryTicks > 0) {
      this.recoveryTicks--;
    } else {
      const nextPlayerPos = this.grid.wrapPos(add3(this.player.pos, this.player.orientation.forward));
      const occupant = this.grid.getAt(nextPlayerPos);

      if (occupant !== 0) {
        // FAULT! Player collided with an occupied cell
        this.faults++;
        events.push({
          type: 'player_fault',
          agentId: CELL_PLAYER,
          message: `FAULT ${this.faults}/${this.config.maxFaults}`,
        });

        if (this.faults >= this.config.maxFaults) {
          this.player.alive = false;
          this.status = 'lost';
          this.updateHighScore();
          events.push({ type: 'game_over', message: 'Alas!You have been KNOTted' });
          return events;
        }

        // Recover: pivot to clearest open neighbor or relocate if completely boxed in
        this.recoverPlayerFromFault();
        this.recoveryTicks = 1;
        this.turnQueue = [];
      } else {
        this.player.pos = nextPlayerPos;
        this.grid.setAt(this.player.pos, CELL_PLAYER);
        this.addScore(this.config.speed === 'fast' ? 3 : this.config.speed === 'medium' ? 2 : 1);
        events.push({ type: 'step', agentId: CELL_PLAYER });
      }
    }

    // 3. Move AI Chasers
    for (const chaser of this.chasers) {
      if (!chaser.alive) {
        chaser.respawnTicks--;
        if (chaser.respawnTicks <= 0) {
          this.respawnChaser(chaser, events);
        }
        continue;
      }

      const aiTurn = chooseChaserTurn(chaser, this.player, this.grid, this.rng);
      if (aiTurn) {
        chaser.orientation = applyTurn(chaser.orientation, aiTurn);
        chaser.stepsSinceTurn = 0;
      } else {
        chaser.stepsSinceTurn++;
      }

      const nextPos = this.grid.wrapPos(add3(chaser.pos, chaser.orientation.forward));
      const occupant = this.grid.getAt(nextPos);

      if (occupant !== 0) {
        // Chaser crashed!
        chaser.alive = false;
        chaser.respawnTicks = 4;
        if (occupant === CELL_PLAYER) {
          // Authentic Knot in 3D rule: big score when a chaser hits YOUR trail!
          const bonus = 100;
          this.chasersKnotted++;
          this.addScore(bonus);
          this.showBanner(`CHASER KNOTTED! +${bonus}`);
          events.push({
            type: 'chaser_hit_player_trail',
            agentId: chaser.id,
            points: bonus,
            message: `CHASER KNOTTED +${bonus}`,
          });
        } else {
          const bonus = 25;
          this.addScore(bonus);
          events.push({
            type: 'chaser_crashed',
            agentId: chaser.id,
            points: bonus,
          });
        }
      } else {
        chaser.pos = nextPos;
        this.grid.setAt(chaser.pos, chaser.id);
      }
    }

    this.updateDensityStats();

    // 4. Check victory condition ("Congratulations!They could KNOT tie you down")
    if (
      !this.config.endlessAfterWin &&
      !this.config.demoMode &&
      this.score >= this.config.targetScore
    ) {
      this.status = 'won';
      this.updateHighScore();
      events.push({
        type: 'victory',
        message: 'Congratulations!They could KNOT tie you down',
      });
    } else if (this.grid.getOccupiedCount() >= this.grid.totalCells - 2) {
      this.status = 'won';
      this.updateHighScore();
      events.push({
        type: 'victory',
        message: 'Congratulations!They could KNOT tie you down',
      });
    }

    return events;
  }

  private recoverPlayerFromFault(): void {
    // Try all 4 orthogonal turns first to find the clearest escape direction
    const turnOptions: TurnAction[] = ['left', 'right', 'up', 'down'];
    let bestAction: TurnAction | null = null;
    let bestClearance = 0;

    for (const action of turnOptions) {
      const candidate = applyTurn(this.player.orientation, action);
      const clearance = this.grid.rayClearance(this.player.pos, candidate.forward, 8);
      if (clearance > bestClearance) {
        bestClearance = clearance;
        bestAction = action;
      }
    }

    if (bestAction) {
      this.player.orientation = applyTurn(this.player.orientation, bestAction);
      this.showBanner('FAULT! AUTO-EVADE');
      return;
    }

    // Completely boxed in on all adjacent cells: emergency warp to an open cell
    const open = this.grid.findOpenCell(this.player.pos, 3, this.rng);
    if (open) {
      this.player.pos = open;
      this.player.prevPos = { ...open };
      this.grid.setAt(open, CELL_PLAYER);
      // Orient toward the direction with best clearance
      let bestDir = this.player.orientation.forward;
      let maxClear = -1;
      for (const dir of CARDINAL_DIRS) {
        const c = this.grid.rayClearance(open, dir, 8);
        if (c > maxClear) {
          maxClear = c;
          bestDir = dir;
        }
      }
      this.player.orientation = orientationFromForward(bestDir, this.player.orientation.up);
      this.player.prevOrientation = cloneOrientation(this.player.orientation);
      this.showBanner('BOXED IN! RELOCATED');
    }
  }

  private respawnChaser(chaser: Agent, events: GameEvent[]): void {
    const open = this.grid.findOpenCell(this.player.pos, 5, this.rng);
    if (!open) return;

    let bestDir = CARDINAL_DIRS[Math.floor(this.rng() * CARDINAL_DIRS.length)];
    let bestClear = -1;
    for (const dir of CARDINAL_DIRS) {
      const c = this.grid.rayClearance(open, dir, 6);
      if (c > bestClear) {
        bestClear = c;
        bestDir = dir;
      }
    }

    chaser.pos = open;
    chaser.prevPos = { ...open };
    chaser.orientation = orientationFromForward(bestDir);
    chaser.prevOrientation = cloneOrientation(chaser.orientation);
    chaser.alive = true;
    chaser.stepsSinceTurn = 0;
    this.grid.setAt(open, chaser.id);
    events.push({ type: 'chaser_respawn', agentId: chaser.id });
  }

  private addScore(points: number): void {
    this.score += points;
    this.updateHighScore();
  }

  private updateHighScore(): void {
    if (!this.config.demoMode && this.score > this.highScore) {
      this.highScore = this.score;
    }
  }

  private updateDensityStats(): void {
    const pct = Math.round(this.grid.getDensityPercent());
    if (pct > this.maxDensityPercent) {
      this.maxDensityPercent = pct;
    }
  }

  private showBanner(text: string): void {
    this.lastBannerMessage = text;
    this.bannerTimerMs = 1200;
  }

  /**
   * Distance in cells to the nearest obstacle straight ahead of the player (0 = immediate collision next tick).
   */
  public getForwardClearance(maxSteps = 8): number {
    return this.grid.rayClearance(this.player.pos, this.player.orientation.forward, maxSteps);
  }
}
