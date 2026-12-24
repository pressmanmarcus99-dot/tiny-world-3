// Day and night, from the game hour. Pure: it only returns colours and directions; the game applies them to the renderer.
import type { V3 } from '../engine/mat4';

export interface Daylight {
  /** The light the world is lit by: the sun by day, the moon at night. */
  lightDir: V3;
  sunColor: V3;
  skyAmbient: V3;
  groundAmbient: V3;
  fogColor: V3;
  /** Multiplies the sky dome and the mountains. */
  tint: V3;
  /** Direction of the sun and moon discs (they set below the horizon when z < 0). */
  sun: V3;
  moon: V3;
  /** 0 by day .. 1 in the dead of night (how bright the stars are). */
  night: number;
  /** 0..1, how bright the day is. */
  day: number;
}

const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

const DAY = { sun: [1.15, 1.05, 0.9] as V3, sky: [0.38, 0.48, 0.68] as V3, ground: [0.2, 0.17, 0.13] as V3, fog: [0.74, 0.85, 0.95] as V3 };
const NIGHT = { sun: [0.3, 0.36, 0.55] as V3, sky: [0.15, 0.18, 0.32] as V3, ground: [0.07, 0.07, 0.12] as V3, fog: [0.03, 0.04, 0.09] as V3, tint: [0.05, 0.07, 0.17] as V3 };
const WARM: V3 = [1.25, 0.65, 0.35];

/** Sunrise at 6, noon at 12, sunset at 18, midnight at 0. */
export function daylight(hour: number): Daylight {
  const h = ((hour % 24) + 24) % 24;
  const phi = ((h - 6) / 12) * Math.PI;
  const s = Math.sin(phi);
  const day = smooth(-0.1, 0.3, s);
  const tw = Math.exp(-Math.pow(s / 0.2, 2)); // twilight: the sun is near the horizon
  const sun = norm([Math.cos(phi), -0.3, s]);
  const moon = norm([-Math.cos(phi), 0.3, -s]);
  const light = s >= 0 ? sun : moon;
  const lightDir = norm([light[0], light[1], Math.max(light[2], 0.15)]);
  let sunColor = mix(NIGHT.sun, DAY.sun, day);
  sunColor = mix(sunColor, WARM, tw * 0.55 * (s >= -0.05 ? 1 : 0));
  const skyAmbient = mix(NIGHT.sky, DAY.sky, day);
  const groundAmbient = mix(NIGHT.ground, DAY.ground, day);
  let fogColor = mix(NIGHT.fog, DAY.fog, day);
  fogColor = mix(fogColor, [0.92, 0.55, 0.4], tw * 0.45);
  let tint = mix(NIGHT.tint, [1, 1, 1], day);
  tint = mix(tint, [1, 0.62, 0.5], tw * 0.5);
  return { lightDir, sunColor, skyAmbient, groundAmbient, fogColor, tint, sun, moon, night: 1 - day, day };
}

/** Lamps keep rooms and cabins from going dark at night: an ambient floor for the given light. */
export function lit(d: Daylight, floor: number): Pick<Daylight, 'skyAmbient' | 'groundAmbient'> {
  const f = (a: V3, k: number): V3 => [Math.max(a[0], k), Math.max(a[1], k * 0.97), Math.max(a[2], k * 0.9)];
  return { skyAmbient: f(d.skyAmbient, floor), groundAmbient: f(d.groundAmbient, floor * 0.65) };
}
