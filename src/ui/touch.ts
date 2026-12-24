// Touchscreen mode. An on-screen stick and buttons that press the same keys as the keyboard, by sending real
// KeyboardEvents to the window, so every mode (driving, walking, jobs, boxing, menus) works without its own touch code.
// Honest limits: the stick is digital (8 directions, not analogue), there is no gyro steering, and boxing uses buttons
// (punch / heavy / block / dodge) with the camera turned by the ◀ ▶ buttons.

const KEY_OF: Record<string, string> = { W: 'KeyW', A: 'KeyA', S: 'KeyS', D: 'KeyD' };

export interface TouchOpts {
  doc?: Document;
  /** Force on or off; otherwise it follows ?touch=1 / a saved choice / a coarse pointer. */
  force?: boolean;
}

interface Btn {
  code: string;
  label: string;
  cls?: string;
}

const MAIN: Btn[] = [
  { code: 'KeyE', label: 'E', cls: 'big' },
  { code: 'Space', label: '␣', cls: 'big' },
  { code: 'KeyF', label: 'F' },
  { code: 'KeyQ', label: 'Q' },
];
const MORE: Btn[] = [
  { code: 'KeyJ', label: 'Punch' },
  { code: 'KeyC', label: 'C' },
  { code: 'KeyV', label: 'V' },
  { code: 'KeyR', label: 'R' },
  { code: 'KeyG', label: 'G' },
  { code: 'KeyX', label: 'X' },
  { code: 'KeyZ', label: 'Z' },
  { code: 'Tab', label: 'Tab' },
  { code: 'Enter', label: '⏎' },
  { code: 'ShiftLeft', label: '⇧' },
  { code: 'Digit1', label: '1' },
  { code: 'Digit2', label: '2' },
  { code: 'Digit3', label: '3' },
];
const TOP: Btn[] = [
  { code: 'Escape', label: 'Menu' },
  { code: 'KeyP', label: '📱' },
];

export function wantTouch(win: Window): boolean {
  try {
    const q = new URLSearchParams(win.location.search);
    if (q.get('touch') === '1') return true;
    if (q.get('touch') === '0') return false;
    const saved = win.localStorage.getItem('touch');
    if (saved === '1') return true;
    if (saved === '0') return false;
  } catch {
    /* storage can be blocked */
  }
  return !!win.matchMedia?.('(pointer: coarse)').matches;
}

const CSS = `
#touch{position:fixed;inset:0;pointer-events:none;z-index:60;font-family:system-ui,sans-serif;-webkit-user-select:none;user-select:none;touch-action:none}
#touch.off .tc{display:none}
#touch .tc{pointer-events:auto;touch-action:none}
#touch .stick{position:absolute;left:calc(env(safe-area-inset-left,0px) + 26px);bottom:calc(env(safe-area-inset-bottom,0px) + 26px);width:150px;height:150px;border-radius:50%;background:rgba(255,255,255,.10);border:2px solid rgba(255,255,255,.28)}
#touch .knob{position:absolute;left:50px;top:50px;width:50px;height:50px;border-radius:50%;background:rgba(255,255,255,.45);border:2px solid rgba(255,255,255,.7)}
#touch .btns{position:absolute;right:calc(env(safe-area-inset-right,0px) + 20px);bottom:calc(env(safe-area-inset-bottom,0px) + 24px);display:grid;grid-template-columns:repeat(2,auto);gap:12px}
#touch .b{min-width:58px;height:58px;padding:0 10px;border-radius:29px;background:rgba(20,24,34,.55);color:#fff;border:2px solid rgba(255,255,255,.4);font-size:18px;font-weight:700;display:flex;align-items:center;justify-content:center}
#touch .b.big{min-width:76px;height:76px;border-radius:38px;font-size:24px;background:rgba(40,110,200,.55)}
#touch .b.on{background:rgba(255,255,255,.55);color:#111}
#touch .top{position:absolute;right:calc(env(safe-area-inset-right,0px) + 12px);top:calc(env(safe-area-inset-top,0px) + 10px);display:flex;gap:8px}
#touch .top .b{min-width:46px;height:40px;border-radius:20px;font-size:14px}
#touch .more{position:absolute;right:calc(env(safe-area-inset-right,0px) + 20px);bottom:calc(env(safe-area-inset-bottom,0px) + 200px);display:none;flex-wrap:wrap;gap:8px;max-width:260px;justify-content:flex-end}
#touch .more.open{display:flex}
#touch .more .b{min-width:46px;height:44px;border-radius:22px;font-size:15px}
#touch .turn{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom,0px) + 70px);display:flex;gap:14px}
#touch .tog{position:absolute;left:50%;margin-left:-17px;bottom:calc(env(safe-area-inset-bottom,0px) + 14px);pointer-events:auto;min-width:34px;height:34px;border-radius:17px;background:rgba(20,24,34,.45);color:#fff;border:1px solid rgba(255,255,255,.35);font-size:15px;display:flex;align-items:center;justify-content:center;opacity:.55}
`;

/** Press / release a key on the window as if it came from a keyboard. */
export function sendKey(win: Window, type: 'keydown' | 'keyup', code: string): void {
  const key = code.startsWith('Key') ? code.slice(3).toLowerCase() : code === 'Space' ? ' ' : code;
  win.dispatchEvent(new KeyboardEvent(type, { code, key, bubbles: true, cancelable: true }));
}

function cap(el: Element, id: number): void {
  try {
    el.setPointerCapture?.(id);
  } catch {
    /* no active pointer (synthetic events) */
  }
}

export class TouchControls {
  readonly root: HTMLElement;
  private readonly win: Window;
  private held = new Set<string>();
  private stick: HTMLElement;
  private knob: HTMLElement;
  private stickId = -1;
  private more: HTMLElement;
  enabled: boolean;

  constructor(opts: TouchOpts = {}) {
    const doc = opts.doc ?? document;
    this.win = doc.defaultView as Window;
    this.enabled = opts.force ?? wantTouch(this.win);
    const style = doc.createElement('style');
    style.textContent = CSS;
    doc.head.appendChild(style);
    const root = (this.root = doc.createElement('div'));
    root.id = 'touch';
    const mk = (cls: string, parent: HTMLElement, text = ''): HTMLElement => {
      const e = doc.createElement('div');
      e.className = cls;
      e.textContent = text;
      parent.appendChild(e);
      return e;
    };
    // stick
    this.stick = mk('tc stick', root);
    this.knob = mk('knob', this.stick);
    this.stick.addEventListener('pointerdown', (e) => this.stickDown(e));
    this.stick.addEventListener('pointermove', (e) => this.stickMove(e));
    const up = (e: PointerEvent): void => this.stickUp(e);
    this.stick.addEventListener('pointerup', up);
    this.stick.addEventListener('pointercancel', up);
    // buttons
    const btns = mk('tc btns', root);
    for (const b of MAIN) this.button(btns, b);
    const toggleMore = mk('b', btns, '⋯');
    toggleMore.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.more.classList.toggle('open');
    });
    this.more = mk('tc more', root);
    for (const b of MORE) this.button(this.more, b);
    const turn = mk('tc turn', root);
    this.button(turn, { code: 'ArrowLeft', label: '◀' });
    this.button(turn, { code: 'ArrowRight', label: '▶' });
    const top = mk('tc top', root);
    for (const b of TOP) this.button(top, b);
    // on/off switch (always reachable)
    const tog = mk('tog', root, '👆');
    tog.title = 'Touch controls on/off';
    tog.addEventListener('click', () => this.set(!this.enabled));
    doc.body.appendChild(root);
    this.set(this.enabled, false);
    this.win.addEventListener('blur', () => this.releaseAll());
  }

  set(on: boolean, save = true): void {
    this.enabled = on;
    this.root.classList.toggle('off', !on);
    if (!on) this.releaseAll();
    if (save) {
      try {
        this.win.localStorage.setItem('touch', on ? '1' : '0');
      } catch {
        /* ignore */
      }
    }
  }

  private press(code: string): void {
    if (this.held.has(code)) return;
    this.held.add(code);
    sendKey(this.win, 'keydown', code);
  }
  private release(code: string): void {
    if (!this.held.delete(code)) return;
    sendKey(this.win, 'keyup', code);
  }
  releaseAll(): void {
    for (const c of [...this.held]) this.release(c);
    this.knob.style.transform = '';
  }

  private button(parent: HTMLElement, b: Btn): void {
    const e = this.root.ownerDocument.createElement('div');
    e.className = `b ${b.cls ?? ''}`;
    e.textContent = b.label;
    e.dataset.key = b.code;
    const down = (ev: Event): void => {
      ev.preventDefault();
      e.classList.add('on');
      this.press(b.code);
    };
    const up = (ev: Event): void => {
      ev.preventDefault();
      e.classList.remove('on');
      this.release(b.code);
    };
    e.addEventListener('pointerdown', (ev) => {
      cap(ev.target as Element, ev.pointerId);
      down(ev);
    });
    e.addEventListener('pointerup', up);
    e.addEventListener('pointercancel', up);
    e.addEventListener('contextmenu', (ev) => ev.preventDefault());
    parent.appendChild(e);
  }

  private stickDown(e: PointerEvent): void {
    if (this.stickId !== -1) return;
    this.stickId = e.pointerId;
    cap(this.stick, e.pointerId);
    this.stickMove(e);
    e.preventDefault();
  }
  private stickMove(e: PointerEvent): void {
    if (e.pointerId !== this.stickId) return;
    const r = this.stick.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const len = Math.hypot(dx, dy);
    const k = len > 1 ? 1 / len : 1;
    this.knob.style.transform = `translate(${dx * k * 50}px,${dy * k * 50}px)`;
    this.setDir(dx, dy, len);
  }
  private stickUp(e: PointerEvent): void {
    if (e.pointerId !== this.stickId) return;
    this.stickId = -1;
    this.setDir(0, 0, 0);
    this.knob.style.transform = '';
  }
  /** Hysteresis: a direction turns on past 0.35 and off below 0.2, so the stick does not flicker near the edge. */
  private setDir(dx: number, dy: number, len: number): void {
    const dead = len < 0.2;
    const t = (code: string, v: number): void => {
      const on = this.held.has(code);
      if (!dead && (v > 0.35 || (on && v > 0.2))) this.press(code);
      else this.release(code);
    };
    t(KEY_OF.W, -dy);
    t(KEY_OF.S, dy);
    t(KEY_OF.A, -dx);
    t(KEY_OF.D, dx);
  }

  /** Test hook: which keys are held right now. */
  get keysHeld(): string[] {
    return [...this.held];
  }
}
