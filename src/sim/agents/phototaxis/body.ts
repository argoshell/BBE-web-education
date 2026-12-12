// The robot body and the light of Di Paolo (2000) §4.1: a solid circular body of radius 4 with two diametrically
// opposed motors and two light sensors on its rim, 120 degrees apart, in an unlimited plane.
//
// "Robots have a very small mass, so that the motor output is the tangential velocity at the point of the body where
// the motor is located. The translational movement of the whole robot is calculated using the velocity of its center
// of mass (the vectorial average of the motor velocities), and the rotational movement by calculating the angular
// speed (the difference of the tangential velocities divided by the body diameter). There is no inertial resistance."

import { detCos, detSin } from '../../core/detmath';

export const BODY_RADIUS = 4;
/** Mean angle between a sensor and the body midline (60 degrees: the sensors are 120 degrees apart). */
export const SENSOR_ANGLE = Math.PI / 3;
/** "A uniform variation of +-5 degrees" between evaluations. */
export const SENSOR_JITTER = (5 * Math.PI) / 180;

export interface Pose {
  x: number;
  y: number;
  /** Direction the robot faces (rad, counter-clockwise from +x). The left motor is at heading + 90 degrees. */
  heading: number;
}

/** Forward speed of the centre and angular speed (positive: counter-clockwise) from the two motor velocities. */
export function bodyVelocity(vLeft: number, vRight: number, radius = BODY_RADIUS): { v: number; omega: number } {
  return { v: (vLeft + vRight) / 2, omega: (vRight - vLeft) / (2 * radius) };
}

/** One Euler step of the body (position and heading both advance with the velocities at the current pose). */
export function moveBody(pose: Pose, vLeft: number, vRight: number, dt: number, radius = BODY_RADIUS): void {
  const v = (vLeft + vRight) / 2, omega = (vRight - vLeft) / (2 * radius);
  pose.x += dt * v * detCos(pose.heading);
  pose.y += dt * v * detSin(pose.heading);
  pose.heading += dt * omega;
}

/** Smallest squared sensor-to-source distance used (guards the division; a distance of 1e-4). */
const MIN_D2 = 1e-8;

/**
 * Light reaching a sensor on the rim of the body at (px, py), whose outward normal is (nx, ny), from a point source
 * of the given intensity at (sx, sy): intensity over the squared distance from sensor to source, or 0 when the body
 * is in the way.
 * Choice: the paper says only that "the model includes shadows on sensors produced when light is occluded by the
 * body" and gives no angle of acceptance. A sensor here accepts light from every direction, and it is in shadow
 * exactly when the straight line from the source to the sensor passes through the body disc. For a point on the rim
 * that is when the source lies on or behind the tangent at the sensor (this includes a source underneath the body).
 */
export function lightAtSensor(px: number, py: number, nx: number, ny: number, sx: number, sy: number, intensity: number): number {
  const dx = sx - px, dy = sy - py;
  if (dx * nx + dy * ny <= 0) return 0;
  const d2 = dx * dx + dy * dy;
  return intensity / (d2 > MIN_D2 ? d2 : MIN_D2);
}

/**
 * Light at a sensor mounted at `angle` from the midline (positive: to the left) of a body at `pose`.
 */
export function sensorLight(pose: Pose, angle: number, sx: number, sy: number, intensity: number, radius = BODY_RADIUS): number {
  const a = pose.heading + angle, nx = detCos(a), ny = detSin(a);
  return lightAtSensor(pose.x + radius * nx, pose.y + radius * ny, nx, ny, sx, sy, intensity);
}
