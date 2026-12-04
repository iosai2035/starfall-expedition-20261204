// Newtonian motion for the expedition: thrust changes velocity, gravity bends the
// path, and collisions push bodies apart. Nothing here touches the DOM, so the
// simulation can run headless in Node for play-testing.

import { GRAVITY } from './config.js';

/** Length of a 2D vector. */
export function length(x, y) {
  return Math.hypot(x, y);
}

/** A unit vector in the direction of (x, y); (0, 0) when the vector is zero. */
export function unit(x, y) {
  const d = Math.hypot(x, y);
  return d < 1e-9 ? { x: 0, y: 0 } : { x: x / d, y: y / d };
}

/**
 * Gravitational acceleration at (x, y) from the star and every planet.
 * A softened inverse-square law: the pull is strong near a body and fades with
 * distance, so a careful pilot can slingshot around the star and save fuel.
 */
export function gravityAt(x, y, star, planets) {
  let ax = 0;
  let ay = 0;
  const bodies = [{ x: 0, y: 0, gm: GRAVITY.starGM }, ...planets.map((p) => ({ x: p.x, y: p.y, gm: GRAVITY.planetGM }))];
  for (const body of bodies) {
    const dx = body.x - x;
    const dy = body.y - y;
    const distSq = dx * dx + dy * dy + GRAVITY.soften;
    const dist = Math.sqrt(distSq);
    const pull = body.gm / (distSq * dist);
    ax += dx * pull;
    ay += dy * pull;
  }
  return { ax, ay };
}

/**
 * Resolve a ship (circle) against a solid circle: push the ship out along the
 * contact normal and reflect the inward part of its velocity. Returns the impact
 * speed along the normal, which the caller turns into hull damage.
 */
export function collideCircle(ship, circle) {
  const dx = ship.x - circle.x;
  const dy = ship.y - circle.y;
  const dist = Math.hypot(dx, dy);
  const minDist = circle.r + ship.radius;
  if (dist >= minDist || dist < 1e-9) return 0;
  const nx = dx / dist;
  const ny = dy / dist;
  ship.x = circle.x + nx * minDist;
  ship.y = circle.y + ny * minDist;
  const inward = ship.vx * nx + ship.vy * ny;
  if (inward < 0) {
    // A soft bounce: the ship keeps 40% of its inward speed, reversed.
    ship.vx -= 1.4 * inward * nx;
    ship.vy -= 1.4 * inward * ny;
    return -inward;
  }
  return 0;
}

/** Distance between two points. */
export function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Clamp a value into [min, max]. */
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Scale a velocity vector down to `maxSpeed` when it is faster; returns the speed. */
export function clampSpeed(body, maxSpeed) {
  const speed = Math.hypot(body.vx, body.vy);
  if (speed > maxSpeed) {
    body.vx *= maxSpeed / speed;
    body.vy *= maxSpeed / speed;
    return maxSpeed;
  }
  return speed;
}
