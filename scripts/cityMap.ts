// Draws the city plan as an SVG (roads, buildings, lots, trees) so the layout can be checked by eye.  npx tsx scripts/cityMap.ts out.svg
import { writeFileSync } from 'node:fs';
import { BUILDINGS, LOTS, ROADS, TOWN_BOUNDS, TREES, SIDEWALK } from '../src/watch/city';
const { x0, y0, x1, y1 } = TOWN_BOUNDS;
const sx = (x: number) => (x - x0).toFixed(1);
const sy = (y: number) => (y1 - y).toFixed(1);
const W = x1 - x0, H = y1 - y0;
let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 3}" height="${H * 3}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#5e9a52"/>`;
for (const r of ROADS) s += `<polyline fill="none" stroke="#b4b0a6" stroke-width="${r.w + SIDEWALK * 2}" stroke-linejoin="round" points="${r.line.map((p) => `${sx(p[0])},${sy(p[1])}`).join(' ')}"/>`;
for (const r of ROADS) s += `<polyline fill="none" stroke="#42454c" stroke-width="${r.w}" stroke-linejoin="round" points="${r.line.map((p) => `${sx(p[0])},${sy(p[1])}`).join(' ')}"/>`;
for (const r of ROADS) { const m = r.line[Math.floor(r.line.length / 2)]; s += `<text x="${sx(m[0])}" y="${sy(m[1])}" font-size="5" fill="#fff" text-anchor="middle">${r.name}</text>`; }
for (const t of TREES) s += `<circle cx="${sx(t.x)}" cy="${sy(t.y)}" r="1.6" fill="#2f7d3a"/>`;
for (const l of LOTS) if (l.cls !== 'U') s += `<rect x="${sx(l.x0)}" y="${sy(l.y1)}" width="${l.x1 - l.x0}" height="${l.y1 - l.y0}" fill="#d8c9a8" stroke="#8a5a34" stroke-width="0.4"/><circle cx="${sx(l.door.x)}" cy="${sy(l.door.y)}" r="1" fill="#f00"/>`;
const colour = (n: number) => '#' + n.toString(16).padStart(6, '0');
for (const q of BUILDINGS) s += `<rect x="${sx(q.x0)}" y="${sy(q.y1)}" width="${q.x1 - q.x0}" height="${q.y1 - q.y0}" fill="${colour(q.color)}" stroke="#000" stroke-width="0.3"/><circle cx="${sx(q.door.x)}" cy="${sy(q.door.y)}" r="1" fill="#ff0"/><text x="${sx((q.x0 + q.x1) / 2)}" y="${sy((q.y0 + q.y1) / 2)}" font-size="3" text-anchor="middle" fill="#000">${q.id}</text>`;
s += '</svg>';
writeFileSync(process.argv[2] ?? 'city.svg', s);
console.log(BUILDINGS.length, 'buildings', LOTS.length, 'lots', TREES.length, 'trees');
