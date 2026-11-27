// The trimotor's flight model: throttle sets the speed she wants, the stick
// sets pitch and bank, bank turns her, and a hard bank at low speed bleeds
// speed away. Fuel, damage and the clock live here too.
import { PLANE } from './config.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function createPlane() {
  return {
    x: 0,
    y: PLANE.startAlt,
    z: 0,
    heading: 0,
    pitch: 0, // -1 (dive) .. 1 (climb), eased toward the stick
    bank: 0, // -1 (left) .. 1 (right), eased toward the stick
    speed: PLANE.startSpeed,
    throttle: 0.62,
    fuel: PLANE.startFuel,
    damage: 0,
    stalled: false,
    time: 0,
  };
}

/**
 * One fixed step. `ctl` is { pitch, bank, throttleDelta, brake } from input.
 * `env` is { groundHeight, gust }. Returns nothing; the world reads the plane.
 */
export function stepPlane(plane, ctl, env, dt) {
  plane.time += dt;

  // Throttle answers the keys and the wheel, then the speed chases it.
  plane.throttle = clamp(plane.throttle + ctl.throttleDelta * PLANE.throttleRate * dt, 0, 1);
  if (ctl.brake) plane.throttle = Math.max(0, plane.throttle - 1.6 * dt);
  const targetSpeed = plane.throttle * PLANE.maxSpeed;
  plane.speed += (targetSpeed - plane.speed) * Math.min(1, 0.55 * dt);

  // A hard bank at low speed costs speed: turn discipline, not just turning.
  const turnLoad = Math.abs(plane.bank) * (1 - plane.speed / PLANE.maxSpeed);
  plane.speed -= turnLoad * 6 * dt;
  plane.stalled = plane.speed < PLANE.minFlySpeed;

  // The stick eases pitch and bank; the wings answer, they do not snap.
  plane.pitch += (clamp(ctl.pitch, -1, 1) - plane.pitch) * Math.min(1, PLANE.pitchRate * dt);
  plane.bank += (clamp(ctl.bank, -1, 1) - plane.bank) * Math.min(1, PLANE.bankRate * dt);

  // Bank turns the nose; the turn is weaker the slower she flies.
  const speedFactor = clamp(plane.speed / PLANE.maxSpeed, 0.25, 1);
  plane.heading += plane.bank * PLANE.turnRate * speedFactor * dt;

  // Forward, then climb or sink by pitch; a stalled wing sinks on its own.
  const forward = plane.speed * dt;
  plane.z += Math.cos(plane.heading) * forward;
  plane.x += Math.sin(plane.heading) * forward + env.gust * dt;
  const climb = plane.stalled
    ? -5.5
    : plane.pitch * PLANE.climbRate * (plane.speed / PLANE.maxSpeed);
  plane.y += climb * dt;

  // Fuel burns with the throttle; a dead tank is a glider, not a crash.
  plane.fuel = Math.max(0, plane.fuel - PLANE.fuelDrain * Math.pow(plane.throttle, 1.5) * dt);
  if (plane.fuel <= 0) plane.throttle = 0;

  // The valley walls are wide: keep her inside them, gently.
  plane.x = clamp(plane.x, -VALLEY_LIMIT, VALLEY_LIMIT);
}

const VALLEY_LIMIT = 330;

/** Knots, for the airspeed dial. */
export function knots(plane) {
  return plane.speed * 1.944;
}

/** Feet, for the altimeter. */
export function feet(plane) {
  return plane.y * 3.281;
}

/** Heading in degrees, 0 = up the valley. */
export function headingDegrees(plane) {
  const deg = ((plane.heading * 180) / Math.PI) % 360;
  return deg < 0 ? deg + 360 : deg;
}
