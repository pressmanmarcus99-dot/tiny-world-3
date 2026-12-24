// A person wearing a Look: skin, hair, top, trousers, hat, glasses and shoes, in the three poses.
import { MeshBuilder, hex, type MeshData } from '../engine/mesh';
import { mat4Multiply, mat4RotationY, mat4Translation } from '../engine/mat4';
import { HAIR_COLORS, PALETTE, SKINS, type Look } from './wardrobe';

import type { RGB } from '../engine/mesh';
const shade = (c: RGB, k: number): RGB => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];

function hair(b: MeshBuilder, style: string, col: RGB): void {
  const cap = () => b.box(-0.02, 0, 1.68, 0.25, 0.25, 0.1, col);
  switch (style) {
    case 'bald': return;
    case 'buzz': b.box(-0.01, 0, 1.69, 0.235, 0.235, 0.05, col); return;
    case 'short': cap(); b.box(0.11, 0, 1.66, 0.04, 0.22, 0.06, col); return;
    case 'long': cap(); b.box(-0.13, 0, 1.5, 0.05, 0.26, 0.46, col); b.box(-0.02, 0.13, 1.56, 0.2, 0.04, 0.3, col); b.box(-0.02, -0.13, 1.56, 0.2, 0.04, 0.3, col); return;
    case 'spiky': cap(); for (let i = -2; i <= 2; i++) b.cone(0 + (i % 2 ? 0.04 : -0.04), i * 0.045, 1.72, 0.05, 0.16, 5, col); return;
    case 'bun': cap(); b.ellipsoid([-0.08, 0, 1.84], 0.1, 0.1, 0.1, 8, 6, () => col); return;
    case 'afro': b.ellipsoid([-0.02, 0, 1.66], 0.23, 0.26, 0.24, 10, 8, () => col); return;
    case 'mohawk': b.box(0, 0, 1.76, 0.22, 0.05, 0.14, col); b.box(-0.01, 0, 1.69, 0.235, 0.235, 0.03, shade(col, 0.6)); return;
    case 'ponytail': cap(); b.box(-0.15, 0, 1.52, 0.05, 0.07, 0.3, col); b.ellipsoid([-0.15, 0, 1.68], 0.05, 0.06, 0.06, 6, 4, () => col); return;
    case 'bob': cap(); b.box(-0.02, 0.13, 1.56, 0.22, 0.04, 0.2, col); b.box(-0.02, -0.13, 1.56, 0.22, 0.04, 0.2, col); b.box(-0.13, 0, 1.56, 0.05, 0.26, 0.2, col); return;
  }
}

function hat(b: MeshBuilder, style: string, col: RGB): void {
  switch (style) {
    case 'none': return;
    case 'headband': b.box(0, 0, 1.66, 0.25, 0.25, 0.04, col); return;
    case 'beanie': b.ellipsoid([0, 0, 1.66], 0.145, 0.145, 0.13, 10, 6, () => col); b.ellipsoid([0, 0, 1.82], 0.04, 0.04, 0.04, 6, 4, () => shade(col, 1.3)); return;
    case 'cap': b.box(0, 0, 1.74, 0.25, 0.25, 0.1, col); b.box(0.17, 0, 1.7, 0.14, 0.22, 0.025, shade(col, 0.8)); return;
    case 'sunhat': b.cylinderZ(0, 0, 1.69, 0.4, 0.02, 16, col); b.cylinderZ(0, 0, 1.69, 0.15, 0.12, 12, col); b.cylinderZ(0, 0, 1.7, 0.155, 0.03, 12, shade(col, 0.6)); return;
    case 'chef': b.cylinderZ(0, 0, 1.69, 0.14, 0.1, 12, col); b.ellipsoid([0, 0, 1.92], 0.19, 0.19, 0.14, 10, 6, () => col); return;
    case 'hardhat': b.ellipsoid([0, 0, 1.7], 0.15, 0.15, 0.11, 10, 6, () => col); b.box(0.1, 0, 1.69, 0.12, 0.26, 0.025, col); b.box(0, 0, 1.79, 0.04, 0.05, 0.08, shade(col, 0.8)); return;
    case 'fedora': b.cylinderZ(0, 0, 1.69, 0.28, 0.02, 14, col); b.cylinderZ(0, 0, 1.7, 0.14, 0.12, 10, col); b.cylinderZ(0, 0, 1.7, 0.145, 0.03, 10, shade(col, 0.5)); return;
    case 'helmet': b.ellipsoid([0, 0, 1.6], 0.16, 0.16, 0.19, 10, 8, () => col); b.box(0.13, 0, 1.6, 0.04, 0.2, 0.06, [0.1, 0.1, 0.15]); return;
    case 'cowboy': b.cylinderZ(0, 0, 1.69, 0.4, 0.02, 16, col); b.cylinderZ(0, 0, 1.7, 0.15, 0.16, 10, col); b.cylinderZ(0, 0, 1.7, 0.155, 0.03, 10, shade(col, 0.5)); return;
    case 'tophat': b.cylinderZ(0, 0, 1.69, 0.27, 0.02, 14, col); b.cylinderZ(0, 0, 1.7, 0.16, 0.32, 12, col); b.cylinderZ(0, 0, 1.72, 0.165, 0.05, 12, [0.75, 0.15, 0.15]); return;
    case 'crown': b.cylinderZ(0, 0, 1.69, 0.15, 0.08, 10, [0.95, 0.78, 0.2]); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.cone(Math.cos(a) * 0.12, Math.sin(a) * 0.12, 1.77, 0.045, 0.13, 5, [0.98, 0.82, 0.25]); } b.ellipsoid([0.12, 0, 1.73], 0.03, 0.03, 0.03, 5, 4, () => [0.9, 0.1, 0.2]); return;
  }
}

function glasses(b: MeshBuilder, style: string): void {
  const dark: RGB = [0.07, 0.07, 0.09];
  switch (style) {
    case 'none': return;
    case 'round': for (const s of [-1, 1]) { b.box(0.118, s * 0.06, 1.6, 0.02, 0.075, 0.075, dark); b.box(0.12, s * 0.06, 1.6, 0.02, 0.05, 0.05, [0.7, 0.85, 0.95]); } b.box(0.118, 0, 1.6, 0.02, 0.03, 0.015, dark); return;
    case 'shades': b.box(0.12, 0, 1.6, 0.02, 0.2, 0.06, dark); return;
    case 'visor': b.box(0.13, 0, 1.63, 0.06, 0.22, 0.05, [0.2, 0.6, 0.95]); b.box(0.12, 0, 1.66, 0.02, 0.24, 0.02, dark); return;
    case 'goggles': b.box(0, 0, 1.62, 0.235, 0.24, 0.035, dark); for (const s of [-1, 1]) b.box(0.125, s * 0.065, 1.62, 0.03, 0.09, 0.08, [1, 0.8, 0.2]); return;
    case 'monocle': b.box(0.118, 0.06, 1.6, 0.02, 0.08, 0.08, [0.8, 0.7, 0.2]); b.box(0.12, 0.06, 1.6, 0.02, 0.055, 0.055, [0.8, 0.9, 1]); b.box(0.1, 0.1, 1.52, 0.01, 0.01, 0.14, [0.8, 0.7, 0.2]); return;
  }
}

/** The shoe for one foot, built with the foot at the origin (toes towards +x). */
function shoe(b: MeshBuilder, id: string, col: RGB, y: number): void {
  const sole: RGB = [0.95, 0.95, 0.95];
  const dark: RGB = [0.09, 0.09, 0.11];
  const skin: RGB = [0.85, 0.65, 0.52];
  const base = (len = 0.27, h = 0.07, up = 0, c: RGB = col, s: RGB = sole) => {
    b.box(0.06, y, 0.02 + up, len, 0.15, 0.04, s);
    b.box(0.05, y, 0.04 + h / 2 + up, len - 0.03, 0.14, h, c);
  };
  switch (id) {
    case 'trainers': case 'canvas': case 'jelly': base(); b.box(0.15, y, 0.08, 0.06, 0.12, 0.05, sole); return;
    case 'flip': b.box(0.06, y, 0.015, 0.27, 0.14, 0.03, col); b.box(0.1, y, 0.04, 0.03, 0.13, 0.03, [0.9, 0.9, 0.9]); return;
    case 'slides': b.box(0.06, y, 0.02, 0.28, 0.15, 0.04, col); b.box(0.1, y, 0.06, 0.12, 0.15, 0.05, shade(col, 1.2)); return;
    case 'sandals': b.box(0.06, y, 0.02, 0.27, 0.14, 0.04, dark); for (const dx of [0.0, 0.1]) b.box(0.06 + dx - 0.02, y, 0.05, 0.03, 0.15, 0.03, col); return;
    case 'loafers': base(0.27, 0.06, 0, [0.22, 0.14, 0.1], dark); return;
    case 'boots': base(0.28, 0.07, 0, col, dark); b.box(0.0, y, 0.15, 0.17, 0.15, 0.2, col); return;
    case 'hiking': base(0.29, 0.08, 0, col, [0.2, 0.2, 0.2]); b.box(0.0, y, 0.17, 0.18, 0.15, 0.24, col); b.box(0.08, y, 0.12, 0.04, 0.1, 0.01, [0.95, 0.9, 0.3]); return;
    case 'cowboy': base(0.3, 0.07, 0, col, [0.3, 0.18, 0.1]); b.box(0.0, y, 0.2, 0.17, 0.15, 0.32, col); b.box(0.2, y, 0.05, 0.06, 0.1, 0.05, shade(col, 1.2)); b.box(-0.06, y, 0.02, 0.05, 0.12, 0.05, [0.3, 0.18, 0.1]); return;
    case 'heels': b.box(0.08, y, 0.1, 0.22, 0.13, 0.04, col); b.box(0.2, y, 0.06, 0.08, 0.12, 0.06, col); b.box(-0.04, y, 0.06, 0.03, 0.04, 0.12, dark); return;
    case 'skate': base(0.3, 0.07, 0, col, [0.85, 0.8, 0.6]); b.box(0.0, y, 0.12, 0.1, 0.14, 0.1, shade(col, 1.2)); return;
    case 'hightop': case 'court': base(0.28, 0.07, 0, col, sole); b.box(0.0, y, 0.15, 0.15, 0.15, 0.18, col); b.box(0.0, y, 0.25, 0.16, 0.16, 0.03, sole); return;
    case 'cleats': base(0.29, 0.06, 0.03, col, dark); for (const dx of [-0.05, 0.05, 0.14]) for (const dy of [-0.05, 0.05]) b.box(0.06 + dx, y + dy, 0.01, 0.025, 0.025, 0.03, [0.8, 0.8, 0.8]); return;
    case 'runner': base(0.29, 0.06, 0, col, sole); b.box(0.05, y, 0.075, 0.18, 0.145, 0.01, [1, 1, 1]); b.box(-0.07, y, 0.06, 0.04, 0.1, 0.06, shade(col, 0.7)); return;
    case 'trail': base(0.3, 0.07, 0.01, col, [0.15, 0.15, 0.15]); b.box(0.15, y, 0.09, 0.06, 0.12, 0.05, [1, 0.5, 0.1]); return;
    case 'sprint': b.box(0.06, y, 0.025, 0.3, 0.14, 0.03, col); b.box(0.04, y, 0.06, 0.2, 0.13, 0.04, shade(col, 1.15)); for (const dx of [0.1, 0.17]) for (const dy of [-0.04, 0.04]) b.cone(0.06 + dx, y + dy, 0.0, 0.01, 0.025, 4, [0.85, 0.85, 0.9]); return;
    case 'roller': base(0.27, 0.07, 0.07, col, dark); b.box(0.0, y, 0.2, 0.16, 0.15, 0.12, col); for (const dx of [-0.05, 0.16]) for (const dy of [-0.065, 0.065]) b.box(0.06 + dx, y + dy, 0.03, 0.07, 0.03, 0.07, [0.95, 0.4, 0.1]); b.box(0.06, y, 0.06, 0.28, 0.1, 0.03, [0.3, 0.3, 0.3]); return;
    case 'neon': base(0.3, 0.07, 0, [0.1, 0.1, 0.13], [1, 0.2, 0.8]); b.box(0.06, y, 0.075, 0.2, 0.15, 0.015, col); b.box(0.06, y, 0.0, 0.3, 0.155, 0.015, [0.2, 1, 0.9]); return;
    case 'moon': b.ellipsoid([0.04, y, 0.13], 0.2, 0.12, 0.15, 10, 8, () => col); b.box(0.04, y, 0.02, 0.36, 0.2, 0.03, [0.9, 0.9, 0.95]); return;
    case 'rocket': base(0.28, 0.07, 0, col, dark); b.box(0.0, y, 0.15, 0.17, 0.15, 0.2, col); b.cylinderZ(-0.16, y, 0.04, 0.045, 0.2, 8, [0.55, 0.55, 0.6]); b.cone(-0.16, y, -0.1, 0.05, 0.16, 6, [1, 0.55, 0.1]); b.cone(-0.16, y, -0.06, 0.03, 0.1, 6, [1, 0.9, 0.3]); return;
    case 'gold': base(0.29, 0.07, 0, [0.96, 0.8, 0.22], [1, 0.9, 0.5]); b.box(0.15, y, 0.08, 0.06, 0.12, 0.05, [1, 0.92, 0.55]); return;
    case 'winged': b.box(0.06, y, 0.02, 0.27, 0.14, 0.04, [0.85, 0.7, 0.2]); b.box(0.06, y, 0.05, 0.03, 0.15, 0.03, [0.9, 0.75, 0.25]); for (const s of [-1, 1]) { b.box(-0.04, y + s * 0.1, 0.2, 0.16, 0.02, 0.14, [0.97, 0.97, 1]); b.box(-0.1, y + s * 0.12, 0.27, 0.12, 0.02, 0.1, [0.9, 0.92, 1]); } b.box(0.0, y, 0.12, 0.05, 0.05, 0.2, skin); return;
    case 'wellies': base(0.29, 0.07, 0, col, [0.1, 0.1, 0.1]); b.box(0.0, y, 0.2, 0.18, 0.16, 0.36, col); return;
    case 'clogs': base(0.29, 0.07, 0, [0.72, 0.52, 0.3], [0.5, 0.35, 0.2]); b.box(0.0, y, 0.11, 0.16, 0.12, 0.06, [0.72, 0.52, 0.3]); return;
    default: base(); return;
  }
}

export function buildLookAvatar(look: Look, pose: 'stand' | 'sit' | 'lie'): MeshData {
  const b = new MeshBuilder();
  const skin = hex(SKINS[look.skin]);
  const topC = hex(PALETTE[look.topColor]);
  const botC = hex(PALETTE[look.bottomColor]);
  const hairC = hex(HAIR_COLORS[look.hairColor]);
  const hatC = hex(PALETTE[look.hatColor]);
  const shoeC = hex(PALETTE[look.shoeColor]);
  const white: RGB = [0.95, 0.95, 0.95];
  const sleeves = { tee: 0.2, jersey: 0.2, polo: 0.2, tank: 0, vest: 0, overalls: 0.2, hoodie: 0.5, jacket: 0.5, suit: 0.5, labcoat: 0.5 }[look.top] ?? 0.2;
  const shirtUnder = look.top === 'vest' || look.top === 'suit' || look.top === 'jacket';
  const upper = (): void => {
    // torso
    const torso = shirtUnder && look.top !== 'jacket' ? white : topC;
    b.box(0, 0, 1.12, 0.26, 0.44, 0.58, look.top === 'overalls' ? white : torso);
    if (look.top === 'overalls') {
      b.box(0.135, 0, 1.0, 0.02, 0.3, 0.32, botC);
      for (const s of [-1, 1]) b.box(0.0, s * 0.12, 1.2, 0.27, 0.05, 0.4, botC);
    }
    if (look.top === 'vest') { b.box(0.135, 0, 1.12, 0.02, 0.44, 0.58, topC); b.box(0.136, 0, 1.12, 0.02, 0.03, 0.58, shade(topC, 0.6)); }
    if (look.top === 'suit') { b.box(0.14, 0, 1.12, 0.03, 0.44, 0.58, shade(topC, 0.9)); b.box(0.15, 0, 1.2, 0.02, 0.12, 0.34, white); b.box(0.16, 0, 1.15, 0.02, 0.045, 0.3, [0.75, 0.1, 0.15]); }
    if (look.top === 'jacket') { b.box(0.14, 0, 1.12, 0.03, 0.16, 0.58, white); b.box(0.15, 0.105, 1.12, 0.02, 0.012, 0.58, shade(topC, 0.5)); b.box(0.15, -0.105, 1.12, 0.02, 0.012, 0.58, shade(topC, 0.5)); }
    if (look.top === 'hoodie') { b.box(-0.14, 0, 1.45, 0.12, 0.3, 0.2, shade(topC, 0.9)); b.box(0.14, 0, 0.98, 0.03, 0.3, 0.14, shade(topC, 0.8)); }
    if (look.top === 'polo') b.box(0.12, 0, 1.4, 0.04, 0.22, 0.05, shade(topC, 1.25));
    if (look.top === 'jersey') { b.box(0.135, 0, 1.14, 0.02, 0.22, 0.26, white); b.box(0.135, 0, 1.3, 0.02, 0.44, 0.03, white); }
    if (look.top === 'labcoat') { b.box(0, 0, 0.78, 0.3, 0.46, 0.5, topC); b.box(0.15, 0, 0.95, 0.02, 0.025, 0.85, shade(topC, 0.7)); }
    if (look.top === 'tank') b.box(0, 0, 1.38, 0.27, 0.46, 0.05, skin); // shoulders show
    // arms: sleeves in the top's colour, bare skin below
    for (const s of [-1, 1]) {
      const sl = sleeves;
      if (sl > 0) b.box(0, s * 0.3, 1.38 - sl / 2, 0.12, 0.1, sl, shirtUnder && look.top !== 'jacket' ? topC : look.top === 'overalls' ? white : topC);
      if (sl < 0.58) b.box(0, s * 0.3, 1.38 - sl - (0.58 - sl) / 2, 0.1, 0.09, 0.58 - sl, skin);
      b.box(0, s * 0.3, 0.78, 0.1, 0.09, 0.08, skin);
    }
    // head, hair, hat, glasses
    b.box(0, 0, 1.58, 0.22, 0.22, 0.24, skin);
    hair(b, look.hair, hairC);
    hat(b, look.hat, hatC);
    glasses(b, look.glasses);
  };
  const legsStand = (): void => {
    const jeans = look.bottom;
    for (const s of [-1, 1]) {
      const y = s * 0.1;
      if (jeans === 'shorts') {
        b.box(0.02, y, 0.62, 0.17, 0.16, 0.36, botC);
        b.box(0.02, y, 0.22, 0.12, 0.12, 0.44, skin);
      } else if (jeans === 'skirt' || jeans === 'kilt') {
        b.box(0.02, y, 0.36, 0.12, 0.12, 0.72, skin);
      } else {
        b.box(0.02, y, 0.4, jeans === 'joggers' ? 0.15 : 0.16, jeans === 'joggers' ? 0.14 : 0.15, 0.8, botC);
        if (jeans === 'joggers') b.box(0.02, y, 0.07, 0.17, 0.16, 0.08, shade(botC, 0.75));
        if (jeans === 'cargo') b.box(0.02, y + s * 0.08, 0.5, 0.1, 0.03, 0.16, shade(botC, 0.8));
        if (jeans === 'slacks') b.box(0.1, y, 0.4, 0.015, 0.02, 0.78, shade(botC, 0.7));
      }
    }
    if (jeans === 'skirt') b.box(0.02, 0, 0.72, 0.3, 0.44, 0.24, botC);
    if (jeans === 'kilt') { b.box(0.02, 0, 0.66, 0.3, 0.44, 0.34, botC); for (let i = -2; i <= 2; i++) b.box(0.171, i * 0.08, 0.66, 0.005, 0.02, 0.34, shade(botC, 0.55)); b.box(0.02, 0, 0.82, 0.3, 0.44, 0.03, [0.2, 0.15, 0.1]); }
    if (jeans === 'shorts' || jeans === 'jeans' || jeans === 'joggers' || jeans === 'cargo' || jeans === 'slacks') b.box(0.02, 0, 0.8, 0.27, 0.44, 0.06, botC); // waist
    for (const s of [-1, 1]) shoe(b, look.shoes, shoeC, s * 0.1);
  };
  if (pose === 'stand' || pose === 'lie') {
    if (pose === 'lie') b.setTransform(mat4Multiply(mat4Translation(1.03, 0, 0.13), mat4RotationY(-Math.PI / 2)));
    upper();
    legsStand();
  } else {
    // seated: hips on the seat at 0.46 m
    b.setTransform(mat4Translation(0, 0, -0.3));
    upper();
    b.setTransform(null);
    const short = look.bottom === 'shorts' || look.bottom === 'skirt' || look.bottom === 'kilt';
    for (const s of [-1, 1]) {
      b.box(0.2, s * 0.1, 0.48, 0.42, 0.15, 0.14, look.bottom === 'skirt' || look.bottom === 'kilt' ? skin : botC);
      b.box(0.4, s * 0.1, 0.22, 0.14, 0.15, 0.44, short ? skin : botC);
    }
    if (look.bottom === 'skirt' || look.bottom === 'kilt') b.box(0.22, 0, 0.58, 0.46, 0.44, 0.06, botC);
    b.box(0, 0, 0.5, 0.27, 0.44, 0.06, botC);
    b.setTransform(mat4Translation(0.4, 0, 0));
    for (const s of [-1, 1]) shoe(b, look.shoes, shoeC, s * 0.1);
    b.setTransform(null);
  }
  return b.build();
}
