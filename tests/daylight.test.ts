import assert from 'node:assert/strict';
import test from 'node:test';
import { daylight, lit } from '../src/watch/daylight';

const lum = (v: readonly number[]) => v[0] * 0.3 + v[1] * 0.6 + v[2] * 0.1;

test('noon is bright and midnight is dark', () => {
  const noon = daylight(12);
  const mid = daylight(0);
  assert.ok(lum(noon.skyAmbient) > lum(mid.skyAmbient) * 2);
  assert.ok(lum(noon.fogColor) > 0.6 && lum(mid.fogColor) < 0.1);
  assert.ok(noon.sun[2] > 0.9 && mid.sun[2] < 0);
  assert.ok(mid.moon[2] > 0.9, 'the moon is high at midnight');
  assert.ok(mid.night > 0.95 && noon.night < 0.05);
});

test('sunrise in the east side and sunset in the west, with warm light at the horizon', () => {
  const dawn = daylight(6);
  const dusk = daylight(18);
  assert.ok(dawn.sun[0] > 0.9 && dusk.sun[0] < -0.9);
  assert.ok(dusk.sunColor[0] > dusk.sunColor[2] * 1.5, 'warm');
  assert.ok(lum(daylight(5).tint) < lum(daylight(8).tint));
});

test('the light changes smoothly through the day and wraps at midnight', () => {
  let prev = daylight(0);
  for (let h = 0.05; h <= 24; h += 0.05) {
    const d = daylight(h);
    assert.ok(Math.abs(lum(d.skyAmbient) - lum(prev.skyAmbient)) < 0.03, `jump at ${h}`);
    assert.ok(Math.abs(d.fogColor[1] - prev.fogColor[1]) < 0.08, `fog jump at ${h}`);
    prev = d;
  }
  assert.deepEqual(daylight(24).skyAmbient, daylight(0).skyAmbient);
  assert.ok(daylight(12).lightDir[2] > 0.1 && daylight(0).lightDir[2] > 0.1, 'always lit from above');
});

test('lamps keep a room lit at night but do not dim the day', () => {
  const night = lit(daylight(0), 0.55);
  assert.ok(night.skyAmbient[0] >= 0.55);
  const noon = daylight(12);
  assert.deepEqual(lit(noon, 0.3).skyAmbient[2], noon.skyAmbient[2]);
});
