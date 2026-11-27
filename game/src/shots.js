// The screenshot scenes behind ?shot=cover|rings|pass|land. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by an autopilot that aims at the next ring or the runway, so the frame is
// what a real flight looks like and the same seed always gives the same frame.
import { PLANE, RINGS, RUNWAY, STEP } from './config.js';
import { resetWorld, stepWorld } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const COVER_SECONDS = 24;
const RINGS_SECONDS = 42;
const PASS_SECONDS = 88;
const LAND_APPROACH_SECONDS = 14;

/** Steer at the next ring; on the final leg, aim at the strip and flare. */
function autopilot(world) {
  const plane = world.plane;
  const state = world.state;
  const ring = RINGS[state.nextRing];
  let tx;
  let ty;
  let tz;
  if (ring) {
    tx = ring.x;
    ty = ring.y;
    tz = ring.z;
  } else {
    tx = RUNWAY.centreX;
    ty = 2;
    tz = (RUNWAY.z0 + RUNWAY.z1) / 2;
  }
  const dz = Math.max(1, tz - plane.z);
  const wantHeading = Math.atan2(tx - plane.x, dz);
  let headingErr = wantHeading - plane.heading;
  while (headingErr > Math.PI) headingErr -= Math.PI * 2;
  while (headingErr < -Math.PI) headingErr += Math.PI * 2;
  const bank = Math.max(-1, Math.min(1, headingErr * 2.2));
  const wantAlt = ty + (dz > 600 ? 14 : 0);
  const altErr = wantAlt - plane.y;
  const pitch = Math.max(-1, Math.min(1, altErr * 0.045));
  // Ease off the throttle near the strip so she settles instead of racing past.
  let throttleDelta = 0;
  if (!ring) {
    const wantThrottle = dz > 500 ? 0.55 : dz > 200 ? 0.3 : 0.12;
    throttleDelta = Math.max(-1, Math.min(1, (wantThrottle - plane.throttle) * 2));
  } else if (plane.throttle < 0.72) throttleDelta = 1;
  return { pitch, bank, throttleDelta, brake: false };
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * cover: mid-valley with a ring just ahead. rings: deeper in, two rings taken.
 * pass: inside the windy pass. land: on final approach to the lit strip.
 */
export function stageShot(name, world) {
  resetWorld(world);
  if (name === 'land') {
    // Stage the approach directly: 500 m out, low, slow, lined up on the strip.
    world.plane.z = RUNWAY.z0 - 520;
    world.plane.y = 62;
    world.plane.x = 12;
    world.plane.speed = 40;
    world.plane.throttle = 0.5;
    world.state.nextRing = 8;
    world.state.ringsTaken = 8;
    world.state.score = 800;
    for (let i = 0; i < LAND_APPROACH_SECONDS / STEP; i += 1) {
      stepWorld(world, autopilot(world), STEP);
      if (world.state.landed || world.state.crashed) break;
    }
    return { screen: world.state.landed ? SCREEN_OVER : SCREEN_PLAY, best: 1250 };
  }
  const seconds = name === 'pass' ? PASS_SECONDS : name === 'rings' ? RINGS_SECONDS : COVER_SECONDS;
  for (let i = 0; i < seconds / STEP; i += 1) {
    stepWorld(world, autopilot(world), STEP);
    if (world.state.landed || world.state.crashed) break;
  }
  const over = world.state.landed || world.state.crashed;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
