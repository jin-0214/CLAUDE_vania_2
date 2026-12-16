import type { InputFrame } from '../core/player';

/** キーボードとタッチボタンをまとめて、固定ステップ用の入力に変換する。 */
export class InputCollector {
  private held = { left: false, right: false, jump: false };
  /** 押された瞬間を、次のステップで使われるまで覚えておく */
  private jumpQueued = false;

  constructor() {
    const map: Record<string, 'left' | 'right' | 'jump'> = {
      ArrowLeft: 'left', KeyA: 'left',
      ArrowRight: 'right', KeyD: 'right',
      Space: 'jump', KeyZ: 'jump', ArrowUp: 'jump', KeyW: 'jump',
    };
    window.addEventListener('keydown', (e) => {
      const k = map[e.code];
      if (!k || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      e.preventDefault();
      if (!e.repeat) this.set(k, true);
    });
    window.addEventListener('keyup', (e) => {
      const k = map[e.code];
      if (k) this.set(k, false);
    });
    window.addEventListener('blur', () => {
      this.held = { left: false, right: false, jump: false };
    });
  }

  set(k: 'left' | 'right' | 'jump', down: boolean): void {
    if (k === 'jump' && down && !this.held.jump) this.jumpQueued = true;
    this.held[k] = down;
  }

  /** 1 ステップ分の入力を取り出す。 */
  take(): InputFrame {
    const f: InputFrame = {
      left: this.held.left,
      right: this.held.right,
      jumpPressed: this.jumpQueued,
      jumpHeld: this.held.jump,
    };
    this.jumpQueued = false;
    return f;
  }

  /** タッチボタンを登録する（data-key 属性で left / right / jump を指定）。 */
  bindTouch(root: HTMLElement): void {
    root.querySelectorAll<HTMLElement>('[data-key]').forEach((btn) => {
      const k = btn.dataset.key as 'left' | 'right' | 'jump';
      const on = (e: PointerEvent) => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        btn.classList.add('on');
        this.set(k, true);
      };
      const off = () => {
        btn.classList.remove('on');
        this.set(k, false);
      };
      btn.addEventListener('pointerdown', on);
      btn.addEventListener('pointerup', off);
      btn.addEventListener('pointercancel', off);
      btn.addEventListener('lostpointercapture', off);
    });
  }
}
