/**
 * The game controller the character holds while playing a console game (a Switch-2-Pro-style pad), drawn as SVG.
 * Every console game reports what the pad is doing as a PadState and the view shows it: buttons light up and sink,
 * sticks tilt, thumbs follow the sticks. One system for all console games: a game only has to map its own actions to buttons.
 */
export const PAD_BUTTONS = ['A', 'B', 'X', 'Y', 'L', 'R', 'ZL', 'ZR', 'plus', 'minus', 'home', 'capture', 'up', 'down', 'left', 'right', 'lsc', 'rsc'] as const;
export type PadButton = (typeof PAD_BUTTONS)[number];

export interface PadState {
  btn: PadButton[];
  /** Left and right stick, each -1..1 (y down is positive). */
  ls: [number, number];
  rs: [number, number];
}

export const emptyPad = (): PadState => ({ btn: [], ls: [0, 0], rs: [0, 0] });

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);

/** Anything a game frame sends is untrusted: keep only known button names and clamp the sticks. */
export function cleanPad(x: unknown): PadState {
  const o = (x ?? {}) as { btn?: unknown; ls?: unknown; rs?: unknown };
  const btn = Array.isArray(o.btn) ? (o.btn.filter((b) => (PAD_BUTTONS as readonly unknown[]).includes(b)) as PadButton[]) : [];
  const pair = (v: unknown): [number, number] => (Array.isArray(v) ? [num(v[0]), num(v[1])] : [0, 0]);
  return { btn: [...new Set(btn)], ls: pair(o.ls), rs: pair(o.rs) };
}

const NS = 'http://www.w3.org/2000/svg';
const STICK = 13; // how far a stick cap travels (svg units)

function svg(tag: string, attrs: Record<string, string | number>, parent?: Element): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  parent?.append(e);
  return e as SVGElement;
}

export class ControllerView {
  readonly root: SVGSVGElement;
  private readonly keys = new Map<PadButton, { g: SVGElement; dy: number }>();
  private readonly lsCap: SVGElement;
  private readonly rsCap: SVGElement;
  private readonly lThumb: SVGElement;
  private readonly rThumb: SVGElement;
  private readonly lsc: SVGElement;
  private readonly rsc: SVGElement;
  private state: PadState = emptyPad();
  /** Called with the pad as it is being touched (a finger on a button or stick). Set by the console to drive the game. */
  onInput: ((p: PadState) => void) | null = null;
  private readonly touch = new Map<number, { btn?: PadButton; stick?: 'ls' | 'rs' }>();
  private readonly held = new Set<PadButton>();
  private readonly sticks: { ls: [number, number]; rs: [number, number] } = { ls: [0, 0], rs: [0, 0] };

  constructor() {
    const s = svg('svg', { viewBox: '0 0 600 310', width: '100%', height: '100%', id: 'w-pad' }) as SVGSVGElement;
    this.root = s;
    const body = '#23252c';
    // shoulder triggers sit behind the body, at the top
    this.key(s, 'ZL', 'rect', { x: 92, y: 14, width: 120, height: 46, rx: 18 }, 'ZL', 152, 42);
    this.key(s, 'ZR', 'rect', { x: 388, y: 14, width: 120, height: 46, rx: 18 }, 'ZR', 448, 42);
    this.key(s, 'L', 'rect', { x: 84, y: 54, width: 130, height: 26, rx: 12 }, 'L', 149, 72);
    this.key(s, 'R', 'rect', { x: 386, y: 54, width: 130, height: 26, rx: 12 }, 'R', 451, 72);
    // body with two grips
    svg('path', { d: 'M110 76 H490 Q548 80 560 150 L578 250 Q584 296 540 298 Q500 298 482 262 L458 214 H142 L118 262 Q100 298 60 298 Q16 296 22 250 L40 150 Q52 80 110 76 Z', fill: body, stroke: '#0c0d10', 'stroke-width': 3 }, s);
    svg('path', { d: 'M120 90 H480', stroke: '#3a3d47', 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' }, s);
    // left stick
    svg('circle', { cx: 150, cy: 132, r: 34, fill: '#111216' }, s);
    this.lsc = svg('g', {}, s);
    this.lsCap = svg('circle', { cx: 150, cy: 132, r: 25, fill: '#4b4f5c', stroke: '#8b90a0', 'stroke-width': 2 }, this.lsc);
    // right stick (lower right, like a Pro controller)
    svg('circle', { cx: 392, cy: 196, r: 34, fill: '#111216' }, s);
    this.rsc = svg('g', {}, s);
    this.rsCap = svg('circle', { cx: 392, cy: 196, r: 25, fill: '#4b4f5c', stroke: '#8b90a0', 'stroke-width': 2 }, this.rsc);
    // d-pad (lower left)
    this.key(s, 'up', 'rect', { x: 196, y: 150, width: 22, height: 26, rx: 5 }, '', 0, 0);
    this.key(s, 'down', 'rect', { x: 196, y: 196, width: 22, height: 26, rx: 5 }, '', 0, 0);
    this.key(s, 'left', 'rect', { x: 170, y: 176, width: 26, height: 22, rx: 5 }, '', 0, 0);
    this.key(s, 'right', 'rect', { x: 218, y: 176, width: 26, height: 22, rx: 5 }, '', 0, 0);
    // face buttons: X top, B bottom, Y left, A right
    this.round(s, 'X', 450, 108, 'X');
    this.round(s, 'B', 450, 168, 'B');
    this.round(s, 'Y', 420, 138, 'Y');
    this.round(s, 'A', 480, 138, 'A');
    // middle buttons
    this.key(s, 'minus', 'rect', { x: 246, y: 108, width: 26, height: 10, rx: 5 }, '', 0, 0);
    this.key(s, 'plus', 'rect', { x: 328, y: 108, width: 26, height: 10, rx: 5 }, '', 0, 0);
    this.key(s, 'capture', 'rect', { x: 270, y: 150, width: 20, height: 20, rx: 4 }, '', 0, 0);
    this.key(s, 'home', 'circle', { cx: 330, cy: 160, r: 11 }, '', 0, 0);
    // hands: palms on the grips, thumbs on the sticks (they follow them)
    const skin = '#e2b48c';
    svg('ellipse', { cx: 78, cy: 252, rx: 52, ry: 44, fill: skin, stroke: '#a97c55', 'stroke-width': 2 }, s);
    svg('ellipse', { cx: 522, cy: 252, rx: 52, ry: 44, fill: skin, stroke: '#a97c55', 'stroke-width': 2 }, s);
    this.lThumb = svg('ellipse', { cx: 150, cy: 132, rx: 15, ry: 19, fill: skin, stroke: '#a97c55', 'stroke-width': 2, opacity: 0.92 }, s);
    this.rThumb = svg('ellipse', { cx: 392, cy: 196, rx: 15, ry: 19, fill: skin, stroke: '#a97c55', 'stroke-width': 2, opacity: 0.92 }, s);
    this.set(emptyPad());
    s.style.touchAction = 'none';
    s.style.pointerEvents = 'auto';
    s.style.userSelect = 'none';
    s.addEventListener('pointerdown', (e) => this.down(e));
    s.addEventListener('pointermove', (e) => this.move(e));
    s.addEventListener('pointerup', (e) => this.up(e));
    s.addEventListener('pointercancel', (e) => this.up(e));
  }

  /** Pointer position in svg units. */
  private at(e: PointerEvent): { x: number; y: number } {
    const r = this.root.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 600, y: ((e.clientY - r.top) / r.height) * 310 };
  }

  private down(e: PointerEvent): void {
    e.preventDefault();
    const hit = (e.target as Element).closest('[data-btn]');
    const p = this.at(e);
    let t: { btn?: PadButton; stick?: 'ls' | 'rs' } | null = null;
    const near = (cx: number, cy: number): boolean => Math.hypot(p.x - cx, p.y - cy) < 46;
    if (near(150, 132)) t = { stick: 'ls' };
    else if (near(392, 196)) t = { stick: 'rs' };
    else if (hit) t = { btn: hit.getAttribute('data-btn') as PadButton };
    if (!t) return;
    this.touch.set(e.pointerId, t);
    try {
      this.root.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic pointer: no capture */
    }
    if (t.btn) {
      this.held.add(t.btn);
      this.emit();
    } else this.move(e);
  }

  private move(e: PointerEvent): void {
    const t = this.touch.get(e.pointerId);
    if (!t?.stick) return;
    const c = t.stick === 'ls' ? [150, 132] : [392, 196];
    const p = this.at(e);
    let dx = (p.x - c[0]) / 34;
    let dy = (p.y - c[1]) / 34;
    const l = Math.hypot(dx, dy);
    if (l > 1) {
      dx /= l;
      dy /= l;
    }
    this.sticks[t.stick] = [dx, dy];
    this.emit();
  }

  private up(e: PointerEvent): void {
    const t = this.touch.get(e.pointerId);
    if (!t) return;
    this.touch.delete(e.pointerId);
    if (t.btn) this.held.delete(t.btn);
    if (t.stick) this.sticks[t.stick] = [0, 0];
    this.emit();
  }

  private emit(): void {
    const p: PadState = { btn: [...this.held], ls: [...this.sticks.ls], rs: [...this.sticks.rs] };
    this.set(p);
    this.onInput?.(p);
  }

  private key(parent: Element, id: PadButton, tag: string, attrs: Record<string, string | number>, label: string, lx: number, ly: number): void {
    const g = svg('g', { 'data-btn': id }, parent);
    svg(tag, { ...attrs, fill: '#2e313a', stroke: '#8b90a0', 'stroke-width': 2, class: 'cap' }, g);
    if (label) {
      const t = svg('text', { x: lx, y: ly + 5, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 700, fill: '#c9cdd9', 'font-family': 'system-ui,sans-serif' }, g);
      t.textContent = label;
    }
    // a bigger invisible target so a fingertip can hit the small buttons
    const n = (k: string): number => Number(attrs[k] ?? 0);
    if (tag === 'rect') svg('rect', { x: n('x') - 9, y: n('y') - 9, width: n('width') + 18, height: n('height') + 18, rx: 12, fill: 'transparent' }, g);
    else svg('circle', { cx: n('cx'), cy: n('cy'), r: n('r') + 9, fill: 'transparent' }, g);
    this.keys.set(id, { g, dy: id === 'ZL' || id === 'ZR' || id === 'L' || id === 'R' ? 5 : 2 });
  }

  private round(parent: Element, id: PadButton, cx: number, cy: number, label: string): void {
    const g = svg('g', { 'data-btn': id }, parent);
    svg('circle', { cx, cy, r: 18, fill: '#2e313a', stroke: '#8b90a0', 'stroke-width': 2, class: 'cap' }, g);
    svg('circle', { cx, cy, r: 24, fill: 'transparent' }, g);
    const t = svg('text', { x: cx, y: cy + 6, 'text-anchor': 'middle', 'font-size': 17, 'font-weight': 800, fill: '#c9cdd9', 'font-family': 'system-ui,sans-serif' }, g);
    t.textContent = label;
    this.keys.set(id, { g, dy: 2 });
  }

  /** Pressed buttons sink and light up; sticks tilt; thumbs follow the sticks. */
  set(p: PadState): void {
    this.state = p;
    const down = new Set(p.btn);
    for (const [id, k] of this.keys) {
      const on = down.has(id);
      k.g.setAttribute('transform', on ? `translate(0 ${k.dy})` : '');
      k.g.setAttribute('data-down', on ? '1' : '0');
      const cap = k.g.querySelector('.cap');
      cap?.setAttribute('fill', on ? '#ffd34a' : '#2e313a');
      const text = k.g.querySelector('text');
      text?.setAttribute('fill', on ? '#222' : '#c9cdd9');
    }
    const place = (cap: SVGElement, thumb: SVGElement, v: [number, number], click: boolean, ox: number, oy: number): void => {
      const dx = v[0] * STICK;
      const dy = v[1] * STICK;
      cap.setAttribute('transform', `translate(${dx} ${dy + (click ? 3 : 0)})`);
      cap.setAttribute('fill', click ? '#ffd34a' : '#4b4f5c');
      thumb.setAttribute('transform', `translate(${dx} ${dy + (click ? 3 : 0)})`);
      void ox;
      void oy;
    };
    place(this.lsCap, this.lThumb, p.ls, down.has('lsc'), 150, 132);
    place(this.rsCap, this.rThumb, p.rs, down.has('rsc'), 392, 196);
  }

  get current(): PadState {
    return this.state;
  }
}
