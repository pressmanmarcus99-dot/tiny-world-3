/**
 * The game running on a console: a title card on the TV, then the battle royale (public/br/index.html, built from games/br-game) in a full-screen frame.
 * The frame talks to us by postMessage: br-ready (send the Fake-Bucks balance), br-fb (it spent some: report the new balance), br-exit (back to the TV).
 */
import { ControllerView, cleanPad } from '../ui/controller';

export interface ConsoleHost {
  fb: () => number;
  /** The game says the balance is now `n` (only ever lower: Fake-Bucks are bought, not won). */
  onFb: (n: number) => void;
  /** The player left the game (or the card). */
  onLeave: () => void;
}

export const BR_URL = 'br/index.html?console=1';

export class ConsoleGame {
  private box: HTMLDivElement | null = null;
  private frame: HTMLIFrameElement | null = null;
  private padBox: HTMLDivElement | null = null;
  /** The controller the character holds (reused by every console game). */
  pad: ControllerView | null = null;
  private readonly listener = (e: MessageEvent): void => this.message(e);

  constructor(private readonly host: ConsoleHost) {}

  get open(): boolean {
    return !!this.box;
  }
  get playing(): boolean {
    return !!this.frame;
  }

  /** Show the title card (the TV is on the Games channel). */
  showCard(): void {
    if (this.box) return;
    const box = document.createElement('div');
    box.id = 'w-console';
    box.style.cssText = 'position:fixed;top:2vh;left:50%;transform:translateX(-50%);height:57vh;aspect-ratio:16/9;max-width:94vw;z-index:30;border:3px solid #000;border-radius:14px;overflow:hidden;box-shadow:0 0 0 6px #222,0 20px 60px #000c;background:radial-gradient(circle at 50% 30%,#1c2b55,#070b17);color:#fff;font-family:system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:1.4vh';
    const h = document.createElement('div');
    h.style.cssText = 'font-size:14px;letter-spacing:6px;color:#7dfcff';
    h.textContent = 'PIXELBOX';
    const t = document.createElement('div');
    t.style.cssText = 'font-size:clamp(22px,4vh,44px);font-weight:900';
    t.textContent = '3D Battle Royale';
    const s = document.createElement('div');
    s.id = 'w-console-fb';
    s.style.cssText = 'font-size:15px;opacity:.85;max-width:520px';
    const play = document.createElement('button');
    play.id = 'w-console-play';
    play.textContent = 'Play  (Enter)';
    play.style.cssText = 'font-size:20px;padding:12px 34px;border-radius:10px;border:0;background:#ffd34a;color:#222;font-weight:800;cursor:pointer';
    play.addEventListener('click', () => this.play());
    const hint = document.createElement('div');
    hint.style.cssText = 'font-size:13px;opacity:.7;max-width:560px';
    hint.textContent = 'Esc: back to the room  ·  Up/Down: change channel. On a console you do not win Fake-Bucks: buy them in the phone Store.';
    box.append(h, t, s, play, hint);
    document.body.append(box);
    this.box = box;
    const pb = document.createElement('div');
    pb.id = 'w-console-pad';
    pb.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:1vh;height:37vh;aspect-ratio:600/310;max-width:94vw;z-index:31;pointer-events:none;touch-action:none;filter:drop-shadow(0 10px 14px #0009)';
    this.pad = new ControllerView();
    this.pad.onInput = (p) => this.frame?.contentWindow?.postMessage({ type: 'padin', pad: p }, '*');
    pb.append(this.pad.root);
    document.body.append(pb);
    this.padBox = pb;
    this.refresh();
  }

  /** Update the balance line on the card. */
  refresh(): void {
    const s = this.box?.querySelector('#w-console-fb');
    if (s) s.textContent = `Solo match with bots · Fake-Bucks ◆ ${this.host.fb()}`;
  }

  play(): void {
    if (!this.box || this.frame) return;
    window.addEventListener('message', this.listener);
    const f = document.createElement('iframe');
    f.id = 'w-console-frame';
    f.src = BR_URL;
    f.allow = 'fullscreen; autoplay; pointer-lock';
    f.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;background:#000';
    this.box.append(f);
    this.frame = f;
    f.addEventListener('load', () => f.focus());
  }

  /** Tell the running game its balance (after buying Fake-Bucks while it is open). */
  pushFb(): void {
    this.frame?.contentWindow?.postMessage({ type: 'br-init', fb: this.host.fb() }, '*');
    this.refresh();
  }

  /** Close the game and the card. */
  hide(): void {
    window.removeEventListener('message', this.listener);
    this.frame?.remove();
    this.frame = null;
    this.box?.remove();
    this.box = null;
    this.padBox?.remove();
    this.padBox = null;
    this.pad = null;
  }

  /** Back from the game to the title card. */
  private stop(): void {
    window.removeEventListener('message', this.listener);
    this.frame?.remove();
    this.frame = null;
    this.refresh();
    this.pad?.set(cleanPad(null));
    window.focus();
  }

  private message(e: MessageEvent): void {
    if (!this.frame || e.source !== this.frame.contentWindow) return;
    const d = e.data as { type?: string; fb?: number } | null;
    if (!d || typeof d.type !== 'string') return;
    if (d.type === 'br-ready') this.pushFb();
    else if (d.type === 'br-fb') this.host.onFb(Number(d.fb));
    else if (d.type === 'br-exit') this.stop();
    else if (d.type === 'pad') this.pad?.set(cleanPad((d as { pad?: unknown }).pad));
  }
}
