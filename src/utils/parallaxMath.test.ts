import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeParallaxOffset,
  computeBandProgress,
  computeCardTilt,
} from './parallaxMath.ts';

test('computeParallaxOffset scales scrollY and clamps cleanly', () => {
  assert.equal(computeParallaxOffset(200, 0.25, 100, false), 50);
  assert.equal(computeParallaxOffset(1000, 0.25, 100, false), 100);
  assert.equal(computeParallaxOffset(1000, -0.25, 100, false), -100);
  assert.equal(computeParallaxOffset(200, 0.25, 100, true), 0);
});

test('computeBandProgress returns 0 when centered and clamps to [-1, 1]', () => {
  // Element height 400 in viewport 800: top=200 => center=400 == viewportCenter 400
  assert.equal(computeBandProgress(200, 400, 800, false), 0);
  assert.equal(computeBandProgress(5000, 400, 800, false), -1);
  assert.equal(computeBandProgress(-5000, 400, 800, false), 1);
  assert.equal(computeBandProgress(100, 400, 800, true), 0);
});

test('computeCardTilt computes bounded 3D rotation and resets under reducedMotion', () => {
  const center = computeCardTilt(150, 150, 100, 100, 100, 100, 8, false);
  assert.equal(center.rotateX, 0);
  assert.equal(center.rotateY, 0);

  const corner = computeCardTilt(200, 100, 100, 100, 100, 100, 8, false);
  assert.equal(corner.rotateY, 8);
  assert.equal(corner.rotateX, 8);

  const reduced = computeCardTilt(200, 100, 100, 100, 100, 100, 8, true);
  assert.equal(reduced.rotateX, 0);
  assert.equal(reduced.rotateY, 0);
});
