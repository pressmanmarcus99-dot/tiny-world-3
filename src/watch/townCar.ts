// Driving around town: a small car model on the flat. The wheels follow a bicycle model (steering turns the car more gently as it
// goes faster), the engine pushes up to the car's top speed, and anything solid stops it. Pure, so the tests can drive it.
export interface CarState {
  x: number;
  y: number;
  yaw: number;
  /** Signed speed along the car's nose, m/s. */
  v: number;
  /** Front wheel angle, radians. */
  steer: number;
}
export interface DriveInput {
  throttle: number;
  steer: number;
  brake: boolean;
}
export const WHEELBASE = 2.7;
/** Half-length and half-width used for hitting things. */
export const HALF = { l: 2.3, w: 1.0 };
export const MAX_STEER = 0.4;

export const newState = (x: number, y: number, yaw: number): CarState => ({ x, y, yaw, v: 0, steer: 0 });

/** Four corners and the nose and tail of the car at a pose. */
function corners(x: number, y: number, yaw: number): Array<[number, number]> {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const pts: Array<[number, number]> = [];
  for (const [l, w] of [[HALF.l, HALF.w], [HALF.l, -HALF.w], [-HALF.l, HALF.w], [-HALF.l, -HALF.w], [HALF.l, 0], [-HALF.l, 0]] as const) pts.push([x + c * l - s * w, y + s * l + c * w]);
  return pts;
}
export const hits = (x: number, y: number, yaw: number, blocked: (x: number, y: number) => boolean): boolean => corners(x, y, yaw).some(([px, py]) => blocked(px, py));

/** One step. Returns the speed lost to a collision (0 if none) so the caller can dent the car. */
export function step(s: CarState, inp: DriveInput, perf: { top: number; accel: number }, dt: number, blocked: (x: number, y: number) => boolean): number {
  // Steering is shaped like the racing game's keyboard steering (rises at 2.4/s, falls back at 3/s, reverses faster), and the
  // wheel angle is limited by grip (about 4.5 m/s^2 sideways), so the car turns where you point it at any speed: no sliding.
  const v = Math.abs(s.v);
  const lock = Math.min(MAX_STEER, Math.atan((WHEELBASE * 4.5) / Math.max(v * v, 1)));
  const want = inp.steer;
  const cur = s.steer / MAX_STEER;
  const reversing = want !== 0 && Math.sign(want) === -Math.sign(cur) && Math.abs(cur) > 0.02;
  const rate = want === 0 ? 3 : reversing ? 2.4 * 1.8 : 2.4;
  const norm = Math.abs(want - cur) <= rate * dt ? want : cur + Math.sign(want - cur) * rate * dt;
  s.steer = Math.max(-lock, Math.min(lock, norm * MAX_STEER));
  const drag = 0.002 * s.v * Math.abs(s.v) + 0.5 * Math.sign(s.v) * (Math.abs(s.v) > 0.05 ? 1 : 0);
  let a = 0;
  if (inp.throttle > 0) a = perf.accel * inp.throttle * Math.max(0, Math.min(1, (perf.top - s.v) / Math.max(1, perf.top * 0.2)));
  else if (inp.throttle < 0) a = s.v > 0.3 ? -9 : inp.throttle * perf.accel * 0.5 * Math.max(0, 1 - Math.max(0, -s.v) / 9);
  if (inp.brake) a -= Math.sign(s.v) * 10;
  const before = s.v;
  s.v += (a - drag) * dt;
  if (!inp.brake && inp.throttle === 0 && Math.abs(s.v) < 0.25) s.v = 0;
  if (inp.brake && Math.sign(before) !== Math.sign(s.v) && !inp.throttle) s.v = 0;
  if (perf.top <= 0 || perf.accel <= 0) s.v *= 0.97; // out of fuel: coasting
  const yawRate = (s.v / WHEELBASE) * Math.tan(s.steer); // the car always moves along its nose
  const yaw = s.yaw + yawRate * dt;
  const nx = s.x + Math.cos(yaw) * s.v * dt;
  const ny = s.y + Math.sin(yaw) * s.v * dt;
  if (hits(nx, ny, yaw, blocked)) {
    const lost = Math.abs(s.v);
    s.v = -s.v * 0.2;
    return lost;
  }
  s.x = nx;
  s.y = ny;
  s.yaw = yaw;
  return 0;
}

/** Somewhere to put a car near a door: out along the street side, then sideways, parallel to the street. */
export function spawnSpot(door: { x: number; y: number }, out: number, blocked: (x: number, y: number) => boolean): { x: number; y: number; yaw: number } | null {
  const ox = Math.cos(out);
  const oy = Math.sin(out);
  for (const dist of [6, 8, 10, 12]) {
    for (const side of [4, -4, 8, -8, 12, -12, 0]) {
      const x = door.x + ox * dist - oy * side;
      const y = door.y + oy * dist + ox * side;
      for (const yaw of [out + Math.PI / 2, out - Math.PI / 2]) if (!hits(x, y, yaw, blocked)) return { x, y, yaw };
    }
  }
  return null;
}
