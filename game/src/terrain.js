// The valley itself: a river winding down the middle, ridges rising on both
// sides, and one flattened strip of ground at the far end where the mail
// lands. All of it is fixed sine sums, so the same valley is there every run.
import { RUNWAY, VALLEY_HALF } from './config.js';

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(a, b, v) {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Where the river runs at this distance down the valley. It bends east
 * around the mail strip, so the runway never sits in the water. */
export function riverX(z) {
  const base = 42 * Math.sin(z * 0.0016 + 0.8) + 18 * Math.sin(z * 0.004 + 2.1);
  const bend = 150 * smoothstep(4900, 5250, z) * (1 - smoothstep(5560, 5850, z));
  return base + bend;
}

/** The ridge profile: flat floor, then rising ground toward both crests. */
function ridgeProfile(x) {
  const a = Math.abs(x);
  return smoothstep(150, VALLEY_HALF, a) * 195 + smoothstep(260, VALLEY_HALF, a) * 55;
}

/** Small rolling bumps so the floor is never a flat sheet. */
function bumps(x, z) {
  return (
    14 * Math.sin(x * 0.021 + z * 0.004) +
    9 * Math.sin(x * 0.043 - z * 0.009 + 1.7) +
    6 * Math.sin(z * 0.017 + x * 0.008 + 0.4)
  );
}

/** How much the runway flattens the ground near it (1 = fully flat). */
function runwayBlend(x, z) {
  if (z < RUNWAY.z0 - 260 || z > RUNWAY.z1 + 220) return 0;
  const along = smoothstep(RUNWAY.z0 - 260, RUNWAY.z0 - 40, z) * (1 - smoothstep(RUNWAY.z1 + 40, RUNWAY.z1 + 220, z));
  const across = 1 - smoothstep(28, 90, Math.abs(x - RUNWAY.centreX));
  return along * across;
}

/** Ground height in metres at (x, z). */
export function terrainHeight(x, z) {
  const raw = ridgeProfile(x) + bumps(x, z) * (0.25 + 0.75 * ridgeProfile(x) / 250);
  const blend = runwayBlend(x, z);
  return raw * (1 - blend);
}

/** The pass narrows the valley between rings 6 and 8: gusts push the plane sideways. */
export function gustAt(z, t) {
  if (z < 3400 || z > 4700) return 0;
  const strength = Math.sin((z - 3400) / 1300 * Math.PI); // swells, then dies
  return strength * 7 * Math.sin(t * 0.9 + z * 0.01);
}

/** Is (x, z) on the runway strip itself? */
export function onRunway(x, z) {
  return z >= RUNWAY.z0 && z <= RUNWAY.z1 && Math.abs(x - RUNWAY.centreX) <= RUNWAY.halfWidth;
}
