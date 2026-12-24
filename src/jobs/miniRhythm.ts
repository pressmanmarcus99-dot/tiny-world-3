// Rhythm cues: marks slide toward a line and you hit the matching key as each one crosses it. Used for the studio
// director's "cut to camera", the fountain show and CPR on the ward (one steady beat, plus a breath every so often).
import { box, cyl, MiniSim, Edges, type MiniState, type Prop } from './mini';
import { rng, type JobInput, type JobResult } from './sim';

export interface RhythmCfg {
  id: string;
  lanes: 1 | 2 | 4;
  notes: number;
  gap: [number, number];
  speed: number;
  window: number;
  perfect: number;
  pattern: 'steady' | 'random';
  payMul: number;
  payCap: number;
  laneColors: number[];
  laneKeys: string[];
  scenery: 'studio' | 'fountain' | 'ward' | 'plant';
  floor: number;
  wall: number;
  words: { score: string; done: string; wait: string; again: string; brief: string; hit: string };
}
interface Note {
  t: number;
  lane: number;
  s: 0 | 1 | 2;
}

export class RhythmSim extends MiniSim {
  private notes: Note[] = [];
  private ed = new Edges();
  private combo = 0;
  private best = 0;
  private score = 0;
  private perfect = 0;
  private good = 0;
  private missed = 0;
  private flash: number[];
  constructor(private cfg: RhythmCfg, seed: number) {
    super(cfg.id, 0);
    const r = rng(seed);
    let t = 3;
    for (let i = 0; i < cfg.notes; i++) {
      t += cfg.gap[0] + r() * (cfg.gap[1] - cfg.gap[0]);
      let lane = 0;
      if (cfg.pattern === 'steady') lane = cfg.lanes > 1 && i % 8 === 7 ? 1 : 0;
      else lane = Math.floor(r() * cfg.lanes);
      this.notes.push({ t, lane, s: 0 });
      // a second mark at the same moment, never on the opposite key (A+D or W+S cancel out on a keyboard)
      if (cfg.pattern === 'random' && cfg.lanes === 4 && r() < 0.18) {
        const cand = [0, 1, 2, 3].filter((x) => x !== lane && x !== 3 - lane);
        this.notes.push({ t, lane: cand[Math.floor(r() * cand.length)], s: 0 });
      }
    }
    this.limit = t + 3;
    this.flash = new Array(cfg.lanes).fill(-9);
  }

  private pressed(inp: JobInput): boolean[] {
    const L = this.cfg.lanes;
    return L === 1 ? [inp.act > 0] : L === 2 ? [inp.act > 0, inp.fwd > 0] : [inp.turn > 0, inp.fwd > 0, inp.fwd < 0, inp.turn < 0];
  }

  protected update(inp: JobInput): void {
    const c = this.cfg;
    const p = this.pressed(inp);
    for (let l = 0; l < c.lanes; l++) {
      if (!this.ed.down('l' + l, p[l])) continue;
      let best: Note | null = null;
      for (const n of this.notes) if (n.lane === l && n.s === 0 && Math.abs(n.t - this.time) <= c.window && (!best || Math.abs(n.t - this.time) < Math.abs(best.t - this.time))) best = n;
      if (best) {
        best.s = 1;
        const pf = Math.abs(best.t - this.time) <= c.perfect;
        if (pf) this.perfect++;
        else this.good++;
        this.combo++;
        this.best = Math.max(this.best, this.combo);
        this.score += (pf ? 10 : 6) + Math.floor(this.combo / 5);
        this.flash[l] = this.time;
      } else {
        this.score = Math.max(0, this.score - 2);
        this.combo = 0;
        this.note('off the beat', true);
      }
    }
    for (const n of this.notes) {
      if (n.s === 0 && this.time > n.t + c.window) {
        n.s = 2;
        this.missed++;
        this.combo = 0;
        this.note('missed one', true);
      }
    }
    if (this.time > this.notes[this.notes.length - 1].t + 1) this.finish();
  }

  result(): JobResult {
    const total = this.notes.length;
    const hits = this.perfect + this.good;
    // the debrief is generous about stray presses (they already cost points) but a sloppy run does not pass
    const score = Math.max(0, this.score - this.mistakes * 2);
    return { score, pay: Math.min(this.cfg.payCap, Math.round(score * this.cfg.payMul)), stats: { hit: hits, perfect: this.perfect, missed: this.missed, mistakes: this.mistakes, combo: this.best, total, seconds: Math.round(this.time) }, complete: hits / total >= 0.75 };
  }

  state(): MiniState {
    const c = this.cfg;
    const L = c.lanes;
    const lx = (l: number) => (l - (L - 1) / 2) * 1.7;
    const props: Prop[] = [];
    const ahead = c.speed * 3.2;
    for (let l = 0; l < L; l++) {
      props.push(box(lx(l), ahead / 2, 0.02, 1.4, ahead, 0.04, 0x2a2e36));
      props.push(box(lx(l), 0, 0.06, 1.4, 0.18, 0.05, c.laneColors[l]));
      const lit = this.time - this.flash[l] < 0.25;
      if (lit) props.push(box(lx(l), 0, 0.5, 1.5, 0.4, 0.9, c.laneColors[l], { unlit: true, alpha: 0.55 }));
    }
    for (const n of this.notes) {
      if (n.s !== 0) continue;
      const d = n.t - this.time;
      if (d > 3.2 || d < -c.window) continue;
      props.push(box(lx(n.lane), d * c.speed, 0.2, 1.2, 0.4, 0.3, c.laneColors[n.lane], { unlit: true }));
    }
    const npcs: MiniState['npcs'] = [];
    if (c.scenery === 'studio') {
      props.push(box(0, ahead + 1, 1.6, 14, 0.3, 3.2, 0x1b1d26));
      for (let i = 0; i < 4; i++) props.push(box((i - 1.5) * 3.2, ahead + 0.7, 2.8, 1.0, 0.5, 0.5, c.laneColors[i % L], { unlit: true, alpha: this.time - (this.flash[i % L] ?? -9) < 0.4 ? 1 : 0.35 }));
    } else if (c.scenery === 'plant') {
      props.push(box(0, ahead / 2, 0.25, L * 1.7 + 1, ahead, 0.5, 0x3a3d44));
      for (let l = 0; l < L; l++) props.push(box(lx(l), -0.9, 0.5, 1.5, 1.0, 1.0, c.laneColors[l], { alpha: this.time - this.flash[l] < 0.25 ? 1 : 0.7 }));
      props.push(box(0, ahead + 1, 2, 12, 0.3, 4, 0x5a6068));
    } else if (c.scenery === 'fountain') {
      props.push(cyl(0, ahead - 2, 0, 5.5, 0.35, 0x8a8f99));
      props.push(cyl(0, ahead - 2, 0.3, 5.0, 0.1, 0x3a8fd0, { alpha: 0.85 }));
      for (let l = 0; l < L; l++) {
        const h = Math.max(0.3, 3.2 * Math.max(0, 1 - (this.time - this.flash[l]) / 0.9));
        props.push(cyl(lx(l) * 1.2, ahead - 2, 0.3, 0.22, h, 0xbfe6ff, { alpha: 0.8, unlit: true }));
      }
    } else {
      props.push(box(0, 2.6, 0.5, 1.4, 2.3, 0.5, 0xdfe6ea));
      npcs.push({ x: 0, y: 2.6, yaw: Math.PI / 2, color: 0xc86a6a, pose: 'lie', z: 0.85 });
      props.push(box(-3.4, 3, 1.2, 0.2, 5, 2.4, 0x9ec7c0));
      props.push(box(3.4, 3, 1.2, 0.2, 5, 2.4, 0x9ec7c0));
      // the patient's monitor: its bar rises with your streak
      props.push(box(2.4, 1.2, 1.1, 0.9, 0.12, 1.2, 0x15181f));
      props.push(box(2.4, 1.14, 0.55 + Math.min(this.combo, 20) * 0.05, 0.7, 0.05, Math.max(0.05, Math.min(this.combo, 20) * 0.1), 0x4cd964, { unlit: true }));
    }
    const w = c.words;
    return {
      ...this.base(),
      kind: 'rhythm',
      room: { x0: -9, y0: -4, x1: 9, y1: ahead + 2, floor: c.floor, wall: c.wall },
      props,
      me: { x: -(L * 1.7) / 2 - 1.8, y: -1.0, yaw: Math.PI / 2, color: 0x3a6ea8, pose: 'stand' },
      npcs,
      cam: { eye: [0, -5.6, 4.4], at: [0, 4.2, 0.4] },
      top: `<span>${w.score} <b>${this.score}</b></span><span>Combo <b>${this.combo}</b></span><span>Missed <b>${this.missed}</b></span><span>Stray <b>${this.mistakes - this.missed}</b></span>`,
      brief: w.brief,
      help: c.laneKeys.join(' · ') + ' · Esc leave',
      wait: w.wait,
      done: w.done,
      again: w.again,
      statLabels: { hit: w.hit, perfect: 'Perfect', missed: 'Missed', mistakes: 'Mistakes', combo: 'Best combo' },
    };
  }
}
