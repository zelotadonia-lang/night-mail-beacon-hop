// The sortie: one flight down the valley in three legs — the open valley
// rings, the windy pass, then the landing. Rings, fuel, damage, gusts and
// the score live here; the plane itself lives in plane.js.
import { COURSE_END, LAND_POINTS, PLANE, RINGS, RUNWAY, TIME_BONUS_MAX } from './config.js';
import { createPlane, stepPlane } from './plane.js';
import { gustAt, onRunway, riverX, terrainHeight } from './terrain.js';

export const EVENT_NONE = 0;
export const EVENT_RING = 1;
export const EVENT_GRAZE = 2;
export const EVENT_LANDED = 4;
export const EVENT_CRASHED = 8;
export const EVENT_FUEL_LOW = 16;

export const PHASE_VALLEY = 'valley';
export const PHASE_PASS = 'pass';
export const PHASE_LAND = 'land';

export function createWorld(random) {
  const world = {
    random,
    plane: createPlane(),
    state: null,
    message: '',
    messageUntil: 0,
    flashRing: -1,
    flashUntil: 0,
  };
  resetWorld(world);
  return world;
}

export function resetWorld(world) {
  world.plane = createPlane();
  world.state = {
    phase: PHASE_VALLEY,
    nextRing: 0,
    ringsTaken: 0,
    score: 0,
    elapsed: 0,
    landed: false,
    crashed: false,
    crashReason: '',
    fuelLowWarned: false,
    best: 0,
  };
  world.message = '';
  world.messageUntil = 0;
  world.flashRing = -1;
  world.flashUntil = 0;
}

function say(world, text, seconds) {
  world.message = text;
  world.messageUntil = world.plane.time + seconds;
}

function phaseForRing(index) {
  if (index < 5) return PHASE_VALLEY;
  if (index < 8) return PHASE_PASS;
  return PHASE_LAND;
}

/**
 * One fixed step of the sortie. `ctl` is the stick from input.js.
 * Returns EVENT_* flags; the loop announces and plays sounds from them.
 */
export function stepWorld(world, ctl, dt) {
  const plane = world.plane;
  const state = world.state;
  if (state.landed || state.crashed) return EVENT_NONE;
  let events = EVENT_NONE;
  state.elapsed += dt;

  const ground = terrainHeight(plane.x, plane.z);
  const gust = gustAt(plane.z, plane.time);
  stepPlane(plane, ctl, { groundHeight: ground, gust }, dt);

  // Phase follows the next ring: valley, then the pass, then the landing.
  state.phase = phaseForRing(state.nextRing);
  if (state.phase === PHASE_PASS && state.nextRing === 5 && plane.z < 3650) {
    say(world, 'THE PASS — GUSTS FROM THE LEFT RIDGE', 2.5);
  }

  // Rings: fly through the lit circle and it pays fuel and points.
  const ring = RINGS[state.nextRing];
  if (ring) {
    const dz = ring.z - plane.z;
    if (dz < 0 && dz > -plane.speed * dt * 2.5) {
      const dx = plane.x - ring.x;
      const dy = plane.y - ring.y;
      if (dx * dx + dy * dy < ring.r * ring.r) {
        state.ringsTaken += 1;
        state.score += ring.points;
        plane.fuel = Math.min(100, plane.fuel + PLANE.ringFuel);
        world.flashRing = state.nextRing;
        world.flashUntil = plane.time + 0.7;
        state.nextRing += 1;
        say(world, `RING ${state.ringsTaken} OF 8 — +${ring.points} · FUEL +${PLANE.ringFuel}`, 2.2);
        events |= EVENT_RING;
        if (state.nextRing === 8) say(world, 'ALL RINGS — NOW BRING HER DOWN ON THE STRIP', 3);
      } else {
        state.nextRing += 1;
        say(world, 'RING MISSED — THE NEXT BEACON IS LIT', 2.2);
      }
    }
  }

  // The ground: a graze costs damage and throws her back up; the strip is
  // the only place the ground is allowed to meet her gently.
  const clearance = plane.y - terrainHeight(plane.x, plane.z);
  if (clearance <= 1.5) {
    if (onRunway(plane.x, plane.z) && state.nextRing >= 8) {
      const sink = -plane.pitch * PLANE.climbRate * (plane.speed / PLANE.maxSpeed);
      const hard = plane.speed > 44 || sink > 6.5;
      if (hard) {
        plane.damage += PLANE.hardLandingDamage;
        plane.y = terrainHeight(plane.x, plane.z) + 2;
        say(world, 'HARD LANDING — SHE HOLDS, BARELY', 2.5);
        events |= EVENT_GRAZE;
      } else {
        state.landed = true;
        const fuelBonus = Math.round(plane.fuel * 5);
        const timeBonus = Math.max(0, TIME_BONUS_MAX - Math.round(state.elapsed));
        state.score += LAND_POINTS + fuelBonus + timeBonus;
        state.landing = { fuelBonus, timeBonus };
        events |= EVENT_LANDED;
      }
      if (plane.damage >= PLANE.crashDamage) {
        state.crashed = true;
        state.crashReason = 'The landing broke her.';
        events |= EVENT_CRASHED;
      }
    } else {
      plane.damage += PLANE.grazeDamage;
      plane.y = terrainHeight(plane.x, plane.z) + 6;
      plane.speed *= 0.82;
      say(world, plane.damage >= PLANE.crashDamage ? 'TERRAIN — SHE IS DOWN' : 'TERRAIN! PULL UP — DAMAGE TAKEN', 2.2);
      events |= EVENT_GRAZE;
      if (plane.damage >= PLANE.crashDamage) {
        state.crashed = true;
        state.crashReason = 'Clipped the ridge in the dark.';
        events |= EVENT_CRASHED;
      }
    }
  }

  // Out of fuel over the valley: she glides down, and the ground decides.
  if (plane.fuel <= 0 && !state.fuelLowWarned) {
    state.fuelLowWarned = true;
    say(world, 'FUEL EMPTY — GLIDE HER DOWN', 3);
    events |= EVENT_FUEL_LOW;
  }

  // Past the strip with no landing: the valley ends, the sortie is over.
  if (plane.z > COURSE_END + 200 && !state.landed) {
    state.crashed = true;
    state.crashReason = 'Flew past the strip into the dark.';
    events |= EVENT_CRASHED;
  }
  return events;
}

/** The next thing the pilot is flying toward, for the HUD arrow. */
export function nextTarget(world) {
  const ring = RINGS[world.state.nextRing];
  if (ring) return { x: ring.x, y: ring.y, z: ring.z, kind: 'ring', label: `RING ${world.state.nextRing + 1} OF 8` };
  return { x: RUNWAY.centreX, y: 2, z: (RUNWAY.z0 + RUNWAY.z1) / 2, kind: 'runway', label: 'THE STRIP — LAND HER' };
}

/** Distance in metres from the plane to the next target. */
export function distanceToTarget(world) {
  const t = nextTarget(world);
  const p = world.plane;
  return Math.round(Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z));
}

/** The river bend the autopilot and the HUD use as a landmark. */
export function riverAhead(world) {
  return riverX(world.plane.z + 400);
}
