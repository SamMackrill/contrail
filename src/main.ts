import './styles.css';
import { SpectrumAudio } from './engine/audio';
import { formatAxisLabel } from './engine/math3d';
import { KnotSimulation } from './game/simulation';
import { DEFAULT_CONFIG, GameConfig, GameEvent, RenderStyle, SpeedMode } from './game/types';
import { KnotOverviewRenderer } from './render/knotOverviewRenderer';
import { ZX_PALETTE } from './render/palette';
import { SpectrumRenderer } from './render/spectrumRenderer';
import { InputController } from './ui/input';

const HIGH_SCORE_KEY = 'contrail_knot_in_3d_highscore';

function loadHighScore(): number {
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_KEY);
    const val = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(score: number): void {
  try {
    window.localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

class ContrailApp {
  private readonly sim: KnotSimulation;
  private readonly audio = new SpectrumAudio();
  private readonly renderer: SpectrumRenderer;
  private readonly overviewRenderer: KnotOverviewRenderer;
  private readonly input: InputController;

  // DOM references
  private readonly borderEl: HTMLElement;
  private readonly crtEl: HTMLElement;
  private readonly menuOverlay: HTMLElement;
  private readonly pauseOverlay: HTMLElement;
  private readonly endOverlay: HTMLElement;
  private readonly telemetryBar: HTMLElement;

  // End screen refs
  private readonly endTitleEl: HTMLElement;
  private readonly endSummaryEl: HTMLElement;
  private readonly endStatsEl: HTMLElement;
  private readonly continueEndlessBtn: HTMLButtonElement;

  // Telemetry refs
  private readonly statScoreEl: HTMLElement;
  private readonly statHighEl: HTMLElement;
  private readonly statDensityEl: HTMLElement;
  private readonly statFaultsEl: HTMLElement;
  private readonly statHeadingEl: HTMLElement;
  private readonly statAheadEl: HTMLElement;

  // Toolbar buttons
  private readonly muteBtn: HTMLButtonElement;
  private readonly crtBtn: HTMLButtonElement;
  private readonly hudBtn: HTMLButtonElement;
  private readonly pauseBtn: HTMLButtonElement;

  // Background attract-mode simulation shown behind the title screen
  private readonly attractSim: KnotSimulation;

  private borderFlashColor: string = ZX_PALETTE.black;
  private borderFlashUntilMs = 0;
  private lastFrameMs = 0;

  constructor(root: HTMLElement) {
    const initialConfig: GameConfig = { ...DEFAULT_CONFIG };
    this.sim = new KnotSimulation(initialConfig);
    this.sim.highScore = loadHighScore();

    // Live 3D attract knot running gently behind the menu screen
    this.attractSim = new KnotSimulation({
      speed: 'medium',
      chaserCount: 4,
      demoMode: true,
      renderStyle: 'smooth',
      maxFaults: 999,
      endlessAfterWin: true,
    });
    this.attractSim.startNewGame();
    // Pre-seed ~35 ticks so the attract view immediately shows colorful 3D beams
    for (let i = 0; i < 35; i++) {
      this.attractSim.stepTick();
    }

    root.innerHTML = this.buildMarkup();

    const gameCanvas = root.querySelector<HTMLCanvasElement>('#game-canvas')!;
    const overviewCanvas = root.querySelector<HTMLCanvasElement>('#overview-canvas')!;
    this.renderer = new SpectrumRenderer(gameCanvas);
    this.overviewRenderer = new KnotOverviewRenderer(overviewCanvas);

    this.borderEl = root.querySelector('#spectrum-border')!;
    this.crtEl = root.querySelector('#crt-overlay')!;
    this.menuOverlay = root.querySelector('#menu-overlay')!;
    this.pauseOverlay = root.querySelector('#pause-overlay')!;
    this.endOverlay = root.querySelector('#end-overlay')!;
    this.telemetryBar = root.querySelector('#telemetry-bar')!;

    this.endTitleEl = root.querySelector('#end-title')!;
    this.endSummaryEl = root.querySelector('#end-summary')!;
    this.endStatsEl = root.querySelector('#end-stats')!;
    this.continueEndlessBtn = root.querySelector('#btn-endless')!;

    this.statScoreEl = root.querySelector('#stat-score')!;
    this.statHighEl = root.querySelector('#stat-high')!;
    this.statDensityEl = root.querySelector('#stat-density')!;
    this.statFaultsEl = root.querySelector('#stat-faults')!;
    this.statHeadingEl = root.querySelector('#stat-heading')!;
    this.statAheadEl = root.querySelector('#stat-ahead')!;

    this.muteBtn = root.querySelector('#btn-mute')!;
    this.crtBtn = root.querySelector('#btn-crt')!;
    this.hudBtn = root.querySelector('#btn-hud')!;
    this.pauseBtn = root.querySelector('#btn-pause')!;

    this.input = new InputController({
      onTurn: (action) => {
        this.audio.unlock();
        if (this.sim.status === 'playing' && this.sim.config.demoMode) {
          // Pressing a direction during Demo Mode hands control back or exits to menu
          return;
        }
        this.sim.queueTurn(action);
      },
      onPause: () => {
        if (this.sim.status === 'playing' || this.sim.status === 'paused') {
          this.sim.togglePause();
          this.syncOverlays();
        }
      },
      onMute: () => {
        this.audio.toggleMute();
        this.syncToolbar();
      },
      onQuickStart: () => {
        if (this.sim.status === 'menu' || this.sim.status === 'won' || this.sim.status === 'lost') {
          this.launchGame(false);
        }
      },
    });
    this.input.attachSwipeTarget(gameCanvas);

    this.wireControls(root);
    this.syncMenuPills(root);
    this.syncToolbar();
    this.syncOverlays();

    this.lastFrameMs = performance.now();
    requestAnimationFrame(this.loop);
  }

  private buildMarkup(): string {
    return `
      <header class="top-bar">
        <div class="brand">
          <div class="sinclair-stripes" aria-hidden="true">
            <span style="background:#D70000"></span>
            <span style="background:#D7D700"></span>
            <span style="background:#00D700"></span>
            <span style="background:#00D7D7"></span>
          </div>
          <div>
            <div class="brand-title">KNOT IN 3D <span style="color:#00D7D7;font-weight:400">// CONTRAIL</span></div>
            <div class="brand-sub">FAITHFUL 1983 ZX SPECTRUM REPRODUCTION &bull; 16&times;16&times;16 TOROIDAL MATRIX</div>
          </div>
        </div>
        <div class="toolbar">
          <button id="btn-pause" class="btn" title="Pause (H / Esc)">Pause</button>
          <button id="btn-mute" class="btn" title="Mute Beeper (M)">Audio: ON</button>
          <button id="btn-crt" class="btn btn-active" title="Toggle CRT Scanlines">CRT: ON</button>
          <button id="btn-hud" class="btn btn-active" title="Toggle Extra Telemetry Bar">HUD: ON</button>
          <button id="btn-menu" class="btn" title="Return to Title Menu">Menu</button>
        </div>
      </header>

      <main class="monitor-shell">
        <div id="spectrum-border" class="spectrum-border">
          <div class="screen-stage">
            <canvas id="game-canvas" width="512" height="384"></canvas>
            <div id="crt-overlay" class="crt-overlay"></div>

            <!-- Title / Setup Menu (faithful to 1983 prompts) -->
            <div id="menu-overlay" class="overlay">
              <div class="zx-card">
                <div class="zx-title-banner">This game is KNOT in 3D</div>
                <div class="zx-subtitle">NEW GENERATION SOFTWARE (1983) TRIBUTE &bull; CONTRAIL EDITION</div>

                <div class="zx-prompt-row">
                  <label>What speed is required? (f/m/s)</label>
                  <div class="pill-group" data-group="speed">
                    <button class="pill" data-val="slow">Slow</button>
                    <button class="pill" data-val="medium">Medium</button>
                    <button class="pill" data-val="fast">Fast</button>
                  </div>
                </div>

                <div class="zx-prompt-row">
                  <label>Computer chasers (1–4):</label>
                  <div class="pill-group" data-group="chasers">
                    <button class="pill" data-val="1">1</button>
                    <button class="pill" data-val="2">2</button>
                    <button class="pill" data-val="3">3</button>
                    <button class="pill" data-val="4">4</button>
                  </div>
                </div>

                <div class="zx-prompt-row">
                  <label>Visual style:</label>
                  <div class="pill-group" data-group="style">
                    <button class="pill" data-val="smooth">Smooth 3D</button>
                    <button class="pill" data-val="authentic">1983 Spectrum</button>
                  </div>
                </div>

                <div class="zx-actions">
                  <button id="btn-start" class="btn btn-primary">Play Game (Enter)</button>
                  <button id="btn-demo" class="btn">Demonstration Mode</button>
                </div>

                <div class="zx-hint">
                  <div><em>"The keyboard is easier anyway."</em> &mdash; Steer: <kbd>&larr;</kbd><kbd>&rarr;</kbd><kbd>&uarr;</kbd><kbd>&darr;</kbd>, <kbd>WASD</kbd>, or ZX <kbd>Q</kbd><kbd>Z</kbd><kbd>O</kbd><kbd>P</kbd> / <kbd>5678</kbd></div>
                  <div>Flip horizon: <kbd>Space</kbd> / <kbd>F</kbd> / ZX <kbd>0</kbd> &bull; Roll: <kbd>J</kbd>/<kbd>K</kbd> &bull; Trap chasers into your trail to fill <strong>SCORE</strong>!</div>
                </div>
              </div>
            </div>

            <!-- Pause Overlay -->
            <div id="pause-overlay" class="overlay hidden">
              <div class="zx-card" style="text-align:center;">
                <div class="zx-title-banner">GAME PAUSED</div>
                <p style="font-size:0.82rem;margin:0.8rem 0;">Press <strong>H</strong> or <strong>Esc</strong> to resume flight.</p>
                <div class="zx-actions">
                  <button id="btn-resume" class="btn btn-primary">Resume</button>
                  <button id="btn-restart-pause" class="btn">Restart</button>
                  <button id="btn-menu-pause" class="btn">Main Menu</button>
                </div>
              </div>
            </div>

            <!-- Victory / Game Over Overlay + 3D Knot Inspector -->
            <div id="end-overlay" class="overlay hidden">
              <div class="zx-card">
                <div id="end-title" class="zx-title-banner">Alas!You have been KNOTted</div>
                <div id="end-summary" class="zx-subtitle">You scored 0 with a maximum density of 0%</div>
                <div class="end-grid">
                  <div id="end-stats" class="end-stats"></div>
                  <div class="overview-box">
                    <canvas id="overview-canvas" width="220" height="190"></canvas>
                    <div class="overview-caption">Drag to orbit your 3D knot</div>
                  </div>
                </div>
                <div class="zx-actions">
                  <button id="btn-play-again" class="btn btn-primary">Play Again</button>
                  <button id="btn-endless" class="btn hidden">Continue Endless</button>
                  <button id="btn-menu-end" class="btn">Menu</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <!-- Live Telemetry Assist Strip (toggleable) -->
      <section id="telemetry-bar" class="telemetry-bar" aria-label="Telemetry">
        <div class="stat-tile">
          <div class="stat-label">Score / Target</div>
          <div id="stat-score" class="stat-val" style="color:#00D700">0 / 1000</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">High Score</div>
          <div id="stat-high" class="stat-val" style="color:#D7D700">0</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Grid Density</div>
          <div id="stat-density" class="stat-val" style="color:#00D7D7">0.0%</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Faults</div>
          <div id="stat-faults" class="stat-val">0 / 8</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">3D Heading / Up</div>
          <div id="stat-heading" class="stat-val">+Z / +Y</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Clear Ahead</div>
          <div id="stat-ahead" class="stat-val">8+ cells</div>
        </div>
      </section>

      <!-- Touch / Click Flight Pad + Color Key -->
      <section class="touch-controls">
        <div class="dpad" aria-label="On-screen flight controls">
          <button class="pad-btn" data-turn="rollLeft" title="Roll Left (J)">&#8634;</button>
          <button class="pad-btn" data-turn="up" title="Turn Up (Up / W / Q)">&uarr;</button>
          <button class="pad-btn" data-turn="rollRight" title="Roll Right (K)">&#8635;</button>
          <button class="pad-btn" data-turn="left" title="Turn Left (Left / A / O)">&larr;</button>
          <button class="pad-btn" data-turn="flip" title="Flip 180° (Space / F)">FLIP</button>
          <button class="pad-btn" data-turn="right" title="Turn Right (Right / D / P)">&rarr;</button>
          <span class="pad-empty"></span>
          <button class="pad-btn" data-turn="down" title="Turn Down (Down / S / Z)">&darr;</button>
          <span class="pad-empty"></span>
        </div>

        <div class="controls-legend">
          <div>
            <strong>Your Trail (World X/Y/Z):</strong>
            <span class="legend-swatches">
              <span class="swatch" style="background:#D7D700" title="±X face"></span>
              <span class="swatch" style="background:#00D700" title="±Y face"></span>
              <span class="swatch" style="background:#00D7D7" title="±Z face"></span>
            </span>
            Yellow / Green / Cyan
          </div>
          <div>
            <strong>Chaser Trails (World X/Y/Z):</strong>
            <span class="legend-swatches">
              <span class="swatch" style="background:#D700D7" title="±X face"></span>
              <span class="swatch" style="background:#0000D7" title="±Y face"></span>
              <span class="swatch" style="background:#D70000" title="±Z face"></span>
            </span>
            Magenta / Blue / Red
          </div>
          <div>
            <strong>Goal:</strong> Weave through the 16&times;16&times;16 wrap-around cube. Lure chasers into your trail (+100 pts) and fill the <strong>SCORE</strong> gauge before <strong>FAULTS</strong> fills up!
          </div>
        </div>
      </section>
    `;
  }

  private wireControls(root: HTMLElement): void {
    // Menu option pills
    root.querySelectorAll<HTMLButtonElement>('[data-group="speed"] .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sim.config.speed = btn.dataset.val as SpeedMode;
        this.syncMenuPills(root);
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-group="chasers"] .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sim.config.chaserCount = Number(btn.dataset.val);
        this.syncMenuPills(root);
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-group="style"] .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sim.config.renderStyle = btn.dataset.val as RenderStyle;
        this.attractSim.config.renderStyle = this.sim.config.renderStyle;
        this.syncMenuPills(root);
      });
    });

    // Menu buttons
    root.querySelector('#btn-start')!.addEventListener('click', () => this.launchGame(false));
    root.querySelector('#btn-demo')!.addEventListener('click', () => this.launchGame(true));

    // Pause buttons
    root.querySelector('#btn-resume')!.addEventListener('click', () => {
      this.sim.togglePause();
      this.syncOverlays();
    });
    root.querySelector('#btn-restart-pause')!.addEventListener('click', () =>
      this.launchGame(this.sim.config.demoMode)
    );
    root.querySelector('#btn-menu-pause')!.addEventListener('click', () => this.returnToMenu());

    // End buttons
    root.querySelector('#btn-play-again')!.addEventListener('click', () => this.launchGame(false));
    this.continueEndlessBtn.addEventListener('click', () => {
      this.sim.config.endlessAfterWin = true;
      this.sim.status = 'playing';
      this.syncOverlays();
    });
    root.querySelector('#btn-menu-end')!.addEventListener('click', () => this.returnToMenu());

    // Top toolbar
    this.pauseBtn.addEventListener('click', () => {
      if (this.sim.status === 'playing' || this.sim.status === 'paused') {
        this.sim.togglePause();
        this.syncOverlays();
      }
    });
    this.muteBtn.addEventListener('click', () => {
      this.audio.toggleMute();
      this.syncToolbar();
    });
    this.crtBtn.addEventListener('click', () => {
      this.sim.config.crtEffect = !this.sim.config.crtEffect;
      this.syncToolbar();
    });
    this.hudBtn.addEventListener('click', () => {
      this.sim.config.assistHud = !this.sim.config.assistHud;
      this.syncToolbar();
    });
    root.querySelector('#btn-menu')!.addEventListener('click', () => this.returnToMenu());

    // On-screen flight pad
    root.querySelectorAll<HTMLButtonElement>('[data-turn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        const action = btn.dataset.turn as
          | 'left'
          | 'right'
          | 'up'
          | 'down'
          | 'flip'
          | 'rollLeft'
          | 'rollRight';
        this.sim.queueTurn(action);
      });
    });

    // Keyboard shortcuts on menu screen (F/M/S for speed, D for demo — just like 1983!)
    window.addEventListener('keydown', (e) => {
      if (this.sim.status !== 'menu') return;
      const k = e.key.toLowerCase();
      if (k === 'f') {
        this.sim.config.speed = 'fast';
        this.syncMenuPills(root);
      } else if (k === 'm') {
        this.sim.config.speed = 'medium';
        this.syncMenuPills(root);
      } else if (k === 's') {
        this.sim.config.speed = 'slow';
        this.syncMenuPills(root);
      } else if (k === 'd') {
        this.launchGame(true);
      }
    });
  }

  private syncMenuPills(root: HTMLElement): void {
    root.querySelectorAll<HTMLButtonElement>('[data-group="speed"] .pill').forEach((b) => {
      b.classList.toggle('active', b.dataset.val === this.sim.config.speed);
    });
    root.querySelectorAll<HTMLButtonElement>('[data-group="chasers"] .pill').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.val) === this.sim.config.chaserCount);
    });
    root.querySelectorAll<HTMLButtonElement>('[data-group="style"] .pill').forEach((b) => {
      b.classList.toggle('active', b.dataset.val === this.sim.config.renderStyle);
    });
  }

  private syncToolbar(): void {
    this.muteBtn.textContent = this.audio.muted ? 'Audio: OFF' : 'Audio: ON';
    this.muteBtn.classList.toggle('btn-active', !this.audio.muted);

    this.crtBtn.textContent = this.sim.config.crtEffect ? 'CRT: ON' : 'CRT: OFF';
    this.crtBtn.classList.toggle('btn-active', this.sim.config.crtEffect);
    this.crtEl.classList.toggle('hidden', !this.sim.config.crtEffect);

    this.hudBtn.textContent = this.sim.config.assistHud ? 'HUD: ON' : 'HUD: OFF';
    this.hudBtn.classList.toggle('btn-active', this.sim.config.assistHud);
    this.telemetryBar.classList.toggle('hidden', !this.sim.config.assistHud);
  }

  private launchGame(demoMode: boolean): void {
    this.audio.unlock();
    this.sim.startNewGame({
      demoMode,
      endlessAfterWin: false,
    });
    this.borderFlashColor = ZX_PALETTE.black;
    this.syncOverlays();
  }

  private returnToMenu(): void {
    this.sim.status = 'menu';
    this.borderFlashColor = ZX_PALETTE.black;
    this.syncOverlays();
  }

  private syncOverlays(): void {
    const s = this.sim.status;
    this.menuOverlay.classList.toggle('hidden', s !== 'menu');
    this.pauseOverlay.classList.toggle('hidden', s !== 'paused');
    this.endOverlay.classList.toggle('hidden', s !== 'won' && s !== 'lost');
    this.pauseBtn.disabled = s !== 'playing' && s !== 'paused';
    this.pauseBtn.textContent = s === 'paused' ? 'Resume' : 'Pause';

    if (s === 'won' || s === 'lost') {
      saveHighScore(this.sim.highScore);
      const won = s === 'won';
      this.endTitleEl.textContent = won
        ? 'Congratulations!They could KNOT tie you down'
        : 'Alas!You have been KNOTted';
      this.endTitleEl.style.background = won ? ZX_PALETTE.green : ZX_PALETTE.red;
      this.endTitleEl.style.color = won ? '#000' : '#fff';

      this.endSummaryEl.textContent = `You scored ${this.sim.score} with a maximum density of ${this.sim.maxDensityPercent}%`;
      this.endStatsEl.innerHTML = `
        <div>Score: <strong>${this.sim.score}</strong></div>
        <div>High Score: <strong>${this.sim.highScore}</strong></div>
        <div>Chasers Knotted: <strong>${this.sim.chasersKnotted}</strong></div>
        <div>Max Density: <strong>${this.sim.maxDensityPercent}%</strong> (${this.sim.grid.getOccupiedCount()} / ${this.sim.grid.totalCells} cubes)</div>
        <div>Faults: <strong>${this.sim.faults} / ${this.sim.config.maxFaults}</strong></div>
        <div>Steps Survived: <strong>${this.sim.ticks}</strong></div>
      `;
      this.continueEndlessBtn.classList.toggle('hidden', !won);
      this.overviewRenderer.autoRotate = true;
    }
  }

  private handleEvents(events: GameEvent[], nowMs: number): void {
    this.audio.playEvents(events);

    for (const ev of events) {
      if (ev.type === 'player_fault' || ev.type === 'game_over') {
        this.flashBorder(ZX_PALETTE.red, nowMs, 380);
      } else if (ev.type === 'chaser_hit_player_trail') {
        this.flashBorder(ZX_PALETTE.cyan, nowMs, 320);
      } else if (ev.type === 'victory') {
        this.flashBorder(ZX_PALETTE.green, nowMs, 600);
      }

      if (ev.type === 'game_over' || ev.type === 'victory') {
        this.syncOverlays();
      }
    }
  }

  private flashBorder(color: string, nowMs: number, durationMs: number): void {
    this.borderFlashColor = color;
    this.borderFlashUntilMs = nowMs + durationMs;
  }

  private updateTelemetry(): void {
    const activeSim = this.sim.status === 'menu' ? this.attractSim : this.sim;
    const scoreTarget = this.sim.config.endlessAfterWin ? 'ENDLESS' : String(this.sim.config.targetScore);
    this.statScoreEl.textContent = `${activeSim.score} / ${scoreTarget}`;
    this.statHighEl.textContent = String(this.sim.highScore);
    this.statDensityEl.textContent = `${activeSim.grid.getDensityPercent().toFixed(1)}%`;
    this.statFaultsEl.textContent = `${activeSim.faults} / ${activeSim.config.maxFaults}`;
    this.statFaultsEl.classList.toggle(
      'danger',
      activeSim.faults >= activeSim.config.maxFaults - 2
    );

    const fwd = formatAxisLabel(activeSim.player.orientation.forward);
    const up = formatAxisLabel(activeSim.player.orientation.up);
    this.statHeadingEl.textContent = `${fwd} / ${up}`;

    const clear = activeSim.getForwardClearance(8);
    this.statAheadEl.textContent = clear >= 8 ? '8+ cells' : `${clear} cell${clear === 1 ? '' : 's'}`;
    this.statAheadEl.classList.toggle('danger', clear <= 1);
  }

  private readonly loop = (nowMs: number): void => {
    const dtMs = Math.min(100, Math.max(0, nowMs - this.lastFrameMs));
    this.lastFrameMs = nowMs;

    if (this.sim.status === 'menu') {
      this.attractSim.update(dtMs);
      // Reset attract cube once very dense so it stays visually vibrant
      if (this.attractSim.grid.getDensityPercent() > 28) {
        this.attractSim.resetWorld();
        for (let i = 0; i < 20; i++) this.attractSim.stepTick();
      }
      this.renderer.render(this.attractSim, nowMs, 'This game is KNOT in 3D');
    } else {
      const events = this.sim.update(dtMs);
      if (events.length > 0) {
        this.handleEvents(events, nowMs);
      }
      const demoBanner =
        this.sim.status === 'playing' && this.sim.config.demoMode
          ? 'DEMONSTRATION MODE (MENU TO PLAY)'
          : undefined;
      this.renderer.render(this.sim, nowMs, demoBanner);

      if (this.sim.status === 'won' || this.sim.status === 'lost') {
        this.overviewRenderer.render(this.sim.grid, dtMs / 1000);
      }
    }

    // Update Spectrum BORDER register color
    const borderColor =
      nowMs < this.borderFlashUntilMs ? this.borderFlashColor : ZX_PALETTE.black;
    this.borderEl.style.setProperty('--border-flash', borderColor);

    this.updateTelemetry();
    requestAnimationFrame(this.loop);
  };
}

const appRoot = document.getElementById('app');
if (appRoot) {
  new ContrailApp(appRoot);
}
