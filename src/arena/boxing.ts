// Boxing rules on top of the fight engine: three rounds with a bell and a rest, knockdowns with a standing count,
// a three-knockdown rule (TKO) and a decision on the scorecard (the "10-point must" system) if nobody is stopped.
// Pure and deterministic, run by the server's ArenaRoom.
import type { Fighter } from './combat/fighter';

export const ROUNDS = 3;
export const ROUND_SECONDS = 90;
export const REST_SECONDS = 8;
export const COUNT_SECONDS = 8;
export const MAX_DOWNS = 3;
/** The longest a whole bout can run (rounds + rests + a count per allowed knockdown, with some slack). */
export const BOUT_MAX_SECONDS = ROUNDS * ROUND_SECONDS + (ROUNDS - 1) * REST_SECONDS + MAX_DOWNS * 2 * COUNT_SECONDS + 20;

export interface Card { id: number; pts: number }

export class Bout {
  round = 1;
  roundLeft = ROUND_SECONDS;
  rest = 0;
  /** Seconds left in a standing count, and who is down. */
  count = 0;
  countId = -1;
  /** Damage landed this round, knockdowns suffered this round and in the bout, and the running scorecard. */
  readonly dealt = new Map<number, number>();
  readonly downsRound = new Map<number, number>();
  readonly downs = new Map<number, number>();
  readonly card = new Map<number, number>();
  /** Set when the last round ends: 'decision' or null while still going. */
  ended = false;
  readonly log: string[] = [];

  constructor(ids: number[]) {
    for (const id of ids) this.card.set(id, 0);
  }

  get frozen(): boolean {
    return this.rest > 0 || this.count > 0;
  }

  landed(attacker: number | undefined, dmg: number | undefined): void {
    if (attacker === undefined || !dmg || dmg <= 0) return;
    this.dealt.set(attacker, (this.dealt.get(attacker) ?? 0) + dmg);
  }

  /** A fighter's health ran out. Returns true if it is a knockdown (they get a count); false if the bout is over (TKO). */
  knockdown(f: Fighter): boolean {
    const n = (this.downs.get(f.id) ?? 0) + 1;
    this.downs.set(f.id, n);
    this.downsRound.set(f.id, (this.downsRound.get(f.id) ?? 0) + 1);
    if (n >= MAX_DOWNS) {
      this.log.push(`${f.name} is stopped (three knockdowns)`);
      return false;
    }
    f.health = Math.max(8, f.maxHealth * (0.42 - 0.1 * (n - 1)));
    f.stamina = f.maxStamina * 0.35;
    f.poise = f.maxPoise * 0.5;
    f.action = 'stagger';
    f.staggerKind = 'hit';
    f.staggerT = COUNT_SECONDS;
    f.attack = null;
    f.buffer = null;
    f.downT = COUNT_SECONDS;
    f.vel.x = f.vel.z = 0;
    this.count = COUNT_SECONDS;
    this.countId = f.id;
    this.log.push(`${f.name} is down (${n})`);
    return true;
  }

  /** Advance by h seconds of play. Returns what happened that the room should announce. */
  step(h: number, fighters: Fighter[]): 'bell' | 'rest' | 'up' | 'end' | null {
    if (this.ended) return null;
    if (this.count > 0) {
      this.count -= h;
      const d = fighters.find((f) => f.id === this.countId);
      if (d) d.downT = Math.max(0, this.count);
      if (this.count <= 0) {
        this.count = 0;
        this.countId = -1;
        if (d && !d.dead) {
          d.downT = 0;
          if (d.action === 'stagger') {
            d.action = 'idle';
            d.staggerT = 0;
          }
        }
        return 'up';
      }
      return null;
    }
    if (this.rest > 0) {
      this.rest -= h;
      for (const f of fighters) {
        if (f.dead) continue;
        f.stamina = Math.min(f.maxStamina, f.stamina + h * 18);
        f.health = Math.min(f.maxHealth, f.health + h * 2.2);
        f.poise = f.maxPoise;
      }
      if (this.rest <= 0) {
        this.rest = 0;
        this.round++;
        this.roundLeft = ROUND_SECONDS;
        return 'bell';
      }
      return null;
    }
    this.roundLeft -= h;
    if (this.roundLeft > 0) return null;
    this.roundLeft = 0;
    this.scoreRound(fighters);
    if (this.round >= ROUNDS) {
      this.ended = true;
      return 'end';
    }
    this.rest = REST_SECONDS;
    return 'rest';
  }

  /** 10-9 to whoever landed more (by a clear margin), 10-10 if close, minus a point for each knockdown suffered in the round. */
  private scoreRound(fighters: Fighter[]): void {
    const teams = new Map<number, number>();
    for (const f of fighters) teams.set(f.team, (teams.get(f.team) ?? 0) + (this.dealt.get(f.id) ?? 0));
    const best = Math.max(...teams.values());
    const sorted = [...teams.values()].sort((a, b) => b - a);
    const clear = sorted.length < 2 || sorted[0] - sorted[1] >= Math.max(3, sorted[0] * 0.08);
    for (const f of fighters) {
      const mine = teams.get(f.team) ?? 0;
      let pts = 10;
      if (clear && mine < best) pts = 9;
      pts -= this.downsRound.get(f.id) ?? 0;
      this.card.set(f.id, (this.card.get(f.id) ?? 0) + pts);
    }
    this.dealt.clear();
    this.downsRound.clear();
  }

  /** The decision: the fighter with the best card, or null for a draw. */
  decision(fighters: Fighter[]): Fighter | null {
    const live = fighters.filter((f) => !f.dead);
    if (!live.length) return null;
    const sc = (f: Fighter): number => this.card.get(f.id) ?? 0;
    const top = Math.max(...live.map(sc));
    const lead = live.filter((f) => sc(f) === top);
    if (lead.length === 1) return lead[0];
    // tie on cards: the one who was never put down, else the draw
    const clean = lead.filter((f) => !(this.downs.get(f.id) ?? 0));
    return clean.length === 1 ? clean[0] : null;
  }
}
