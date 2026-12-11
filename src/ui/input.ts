import { TurnAction } from '../engine/math3d';
import { DEFAULT_KEY_BINDINGS, KeyBindings } from '../game/types';

export interface InputCallbacks {
  onTurn: (action: TurnAction) => void;
  onPause: () => void;
  onMute: () => void;
  onQuickStart?: () => void;
}

export class InputController {
  public bindings: KeyBindings;
  private readonly callbacks: InputCallbacks;
  private touchStartX = 0;
  private touchStartY = 0;
  private touchActive = false;

  constructor(callbacks: InputCallbacks, bindings: KeyBindings = DEFAULT_KEY_BINDINGS) {
    this.callbacks = callbacks;
    this.bindings = { ...bindings };
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
  }

  public attachSwipeTarget(element: HTMLElement): void {
    element.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        this.touchActive = true;
        this.touchStartX = e.touches[0].clientX;
        this.touchStartY = e.touches[0].clientY;
      },
      { passive: true }
    );

    element.addEventListener(
      'touchend',
      (e) => {
        if (!this.touchActive || e.changedTouches.length === 0) return;
        this.touchActive = false;
        const dx = e.changedTouches[0].clientX - this.touchStartX;
        const dy = e.changedTouches[0].clientY - this.touchStartY;
        const threshold = 28;
        if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

        if (Math.abs(dx) > Math.abs(dy)) {
          this.callbacks.onTurn(dx > 0 ? 'right' : 'left');
        } else {
          this.callbacks.onTurn(dy > 0 ? 'down' : 'up');
        }
      },
      { passive: true }
    );
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    // Do not intercept typing inside form inputs
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    const code = e.code;

    if (this.bindings.left.includes(code)) {
      e.preventDefault();
      this.callbacks.onTurn('left');
    } else if (this.bindings.right.includes(code)) {
      e.preventDefault();
      this.callbacks.onTurn('right');
    } else if (this.bindings.up.includes(code)) {
      e.preventDefault();
      this.callbacks.onTurn('up');
    } else if (this.bindings.down.includes(code)) {
      e.preventDefault();
      this.callbacks.onTurn('down');
    } else if (this.bindings.flip.includes(code)) {
      e.preventDefault();
      this.callbacks.onTurn('flip');
    } else if (this.bindings.rollLeft.includes(code)) {
      e.preventDefault();
      this.callbacks.onTurn('rollLeft');
    } else if (this.bindings.rollRight.includes(code)) {
      e.preventDefault();
      this.callbacks.onTurn('rollRight');
    } else if (this.bindings.pause.includes(code)) {
      e.preventDefault();
      this.callbacks.onPause();
    } else if (this.bindings.mute.includes(code)) {
      e.preventDefault();
      this.callbacks.onMute();
    } else if (code === 'Enter' && this.callbacks.onQuickStart) {
      this.callbacks.onQuickStart();
    }
  };

  public destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
  }
}
