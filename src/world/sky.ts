import { clamp } from '../core/math';
import { mulberry32, valueNoise2 } from '../core/random';
import { MeshBuilder, mixRGB, type MeshData, type RGB, type V3 } from '../engine/mesh';

export const HORIZON: RGB = [0.74, 0.85, 0.95];
const ZENITH: RGB = [0.16, 0.38, 0.8];

/** Sky dome (centred on the camera) with a sun disc. Unlit, drawn first. */
export function buildSkyDome(sunDir: V3, withSun = true): MeshData {
  const b = new MeshBuilder();
  const R = 4000;
  b.ellipsoid([0, 0, 0], R, R, R, 32, 20, (nz) => {
    if (nz <= 0) return HORIZON;
    return mixRGB(HORIZON, ZENITH, Math.pow(clamp(nz, 0, 1), 0.5));
  });
  if (!withSun) return b.build();
  // Sun: bright disc plus a larger soft halo, built facing the origin.
  const s = sunDir;
  const up: V3 = Math.abs(s[2]) > 0.95 ? [1, 0, 0] : [0, 0, 1];
  const ux = [s[1] * up[2] - s[2] * up[1], s[2] * up[0] - s[0] * up[2], s[0] * up[1] - s[1] * up[0]];
  const ul = Math.hypot(ux[0], ux[1], ux[2]);
  const ex: V3 = [ux[0] / ul, ux[1] / ul, ux[2] / ul];
  const ey: V3 = [s[1] * ex[2] - s[2] * ex[1], s[2] * ex[0] - s[0] * ex[2], s[0] * ex[1] - s[1] * ex[0]];
  const disc = (dist: number, radius: number, color: RGB, seg = 24) => {
    const c: V3 = [s[0] * dist, s[1] * dist, s[2] * dist];
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * Math.PI * 2;
      const a1 = ((k + 1) / seg) * Math.PI * 2;
      const p = (a: number): V3 => [
        c[0] + (ex[0] * Math.cos(a) + ey[0] * Math.sin(a)) * radius,
        c[1] + (ex[1] * Math.cos(a) + ey[1] * Math.sin(a)) * radius,
        c[2] + (ex[2] * Math.cos(a) + ey[2] * Math.sin(a)) * radius,
      ];
      const i0 = b.vertex(c, [0, 0, 1], color);
      const i1 = b.vertex(p(a0), [0, 0, 1], color);
      const i2 = b.vertex(p(a1), [0, 0, 1], color);
      b.tri(i0, i1, i2).tri(i0, i2, i1);
    }
  };
  disc(3800, 520, mixRGB(HORIZON, [1, 0.95, 0.8], 0.35));
  disc(3790, 170, [1, 0.98, 0.9]);
  return b.build();
}

/** Two layers of distant mountains around the camera (unlit, colours baked toward the horizon). */
export function buildMountains(): MeshData {
  const b = new MeshBuilder();
  const layers: Array<{ radius: number; height: number; color: RGB; seed: number }> = [
    { radius: 3300, height: 520, color: [0.58, 0.68, 0.8], seed: 3 },
    { radius: 2700, height: 330, color: [0.46, 0.58, 0.66], seed: 11 },
  ];
  const seg = 120;
  for (const L of layers) {
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * Math.PI * 2;
      const a1 = ((k + 1) / seg) * Math.PI * 2;
      const h = (a: number) => 40 + L.height * Math.pow(valueNoise2(Math.cos(a) * 3 + 20, Math.sin(a) * 3 + 20, L.seed), 1.4);
      const base: RGB = mixRGB(HORIZON, L.color, 0.15);
      const p = (a: number, z: number): V3 => [Math.cos(a) * L.radius, Math.sin(a) * L.radius, z];
      const i0 = b.vertex(p(a0, -80), [0, 0, 1], base);
      const i1 = b.vertex(p(a1, -80), [0, 0, 1], base);
      const i2 = b.vertex(p(a1, h(a1)), [0, 0, 1], L.color);
      const i3 = b.vertex(p(a0, h(a0)), [0, 0, 1], L.color);
      b.tri(i0, i1, i2).tri(i0, i2, i3);
    }
  }
  return b.build();
}

/** A handful of flat-bottomed clouds at fixed world positions. */
export function buildClouds(): MeshData {
  const b = new MeshBuilder();
  const rnd = mulberry32(77);
  for (let i = 0; i < 22; i++) {
    const ang = rnd() * Math.PI * 2;
    const dist = 400 + rnd() * 2600;
    const cx = 450 + Math.cos(ang) * dist;
    const cy = 300 + Math.sin(ang) * dist;
    const cz = 650 + rnd() * 450;
    const puffs = 3 + Math.floor(rnd() * 3);
    for (let p = 0; p < puffs; p++) {
      const rx = 150 + rnd() * 220;
      b.ellipsoid(
        [cx + (p - puffs / 2) * rx * 0.9, cy + (rnd() - 0.5) * 120, cz + rnd() * 30],
        rx,
        90 + rnd() * 80,
        45 + rnd() * 35,
        12,
        6,
        (nz) => mixRGB([0.8, 0.85, 0.92], [1, 1, 1], clamp(nz * 0.5 + 0.5, 0, 1)),
      );
    }
  }
  return b.build();
}

/** A flat disc facing the origin along +x at `dist`; a model matrix (see Game.celestial) turns it to any direction. */
function discAlongX(b: MeshBuilder, dist: number, radius: number, color: RGB, seg = 24): void {
  const c: V3 = [dist, 0, 0];
  for (let k = 0; k < seg; k++) {
    const a0 = (k / seg) * Math.PI * 2;
    const a1 = ((k + 1) / seg) * Math.PI * 2;
    const i0 = b.vertex(c, [-1, 0, 0], color);
    const i1 = b.vertex([dist, Math.cos(a0) * radius, Math.sin(a0) * radius], [-1, 0, 0], color);
    const i2 = b.vertex([dist, Math.cos(a1) * radius, Math.sin(a1) * radius], [-1, 0, 0], color);
    b.tri(i0, i1, i2).tri(i0, i2, i1);
  }
}
export const buildSunDisc = (): MeshData => {
  const b = new MeshBuilder();
  discAlongX(b, 3800, 520, mixRGB(HORIZON, [1, 0.95, 0.8], 0.35));
  discAlongX(b, 3790, 170, [1, 0.98, 0.9]);
  return b.build();
};
export const buildMoonDisc = (): MeshData => {
  const b = new MeshBuilder();
  discAlongX(b, 3800, 150, [0.62, 0.68, 0.85]);
  discAlongX(b, 3790, 110, [0.92, 0.94, 1]);
  return b.build();
};
/** Stars scattered over the upper sky. */
export function buildStars(): MeshData {
  const b = new MeshBuilder();
  const rnd = mulberry32(2024);
  for (let i = 0; i < 260; i++) {
    const a = rnd() * Math.PI * 2;
    const el = Math.asin(0.04 + rnd() * 0.96);
    const d: V3 = [Math.cos(a) * Math.cos(el), Math.sin(a) * Math.cos(el), Math.sin(el)];
    const r = 7 + rnd() * 13;
    const c: V3 = [d[0] * 3700, d[1] * 3700, d[2] * 3700];
    const up: V3 = Math.abs(d[2]) > 0.95 ? [1, 0, 0] : [0, 0, 1];
    const ex: V3 = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
    const l = Math.hypot(ex[0], ex[1], ex[2]);
    const e1: V3 = [ex[0] / l, ex[1] / l, ex[2] / l];
    const e2: V3 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
    const br = 0.6 + rnd() * 0.4;
    const col: RGB = [br, br, br];
    const p = (sx: number, sy: number): V3 => [c[0] + (e1[0] * sx + e2[0] * sy) * r, c[1] + (e1[1] * sx + e2[1] * sy) * r, c[2] + (e1[2] * sx + e2[2] * sy) * r];
    const i0 = b.vertex(p(-1, -1), [0, 0, 1], col);
    const i1 = b.vertex(p(1, -1), [0, 0, 1], col);
    const i2 = b.vertex(p(1, 1), [0, 0, 1], col);
    const i3 = b.vertex(p(-1, 1), [0, 0, 1], col);
    b.tri(i0, i1, i2).tri(i0, i2, i1).tri(i0, i2, i3).tri(i0, i3, i2);
  }
  return b.build();
}
