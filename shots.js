// The screenshot scenes behind ?shot=start|play|survey|end. Each one plays the real
// rules forward from a fresh seeded world, steered by a simple autopilot (fly toward
// the next site at a speed that shrinks as it closes, brake to a stop inside the
// survey ring, scan, refuel when the tanks run low), so every frame is what real
// play looks like and the same seed always gives the same frame.

import { DEPOTS, HOME, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_VICTORY, STEP, SURVEY } from './config.js';
import { EVENT_LOST, EVENT_WON, nearestRefuel } from './world.js';
import { distance } from './physics.js';

const START_SECONDS = 5;
const PLAY_LIMIT_SECONDS = 300;
const SURVEY_LIMIT_SECONDS = 320;
const END_LIMIT_SECONDS = 900;
const SAMPLE = STEP;

/** Clamp a value into [min, max]. */
function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/**
 * The autopilot's next move for `state`: thrust direction, brake, scan.
 * `order` is an optional list of site ids to survey in that order; without it the
 * nearest unsurveyed site is next. Refuelling always outranks surveying.
 */
export function autopilot(state, order) {
  const ship = state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);

  // Pick the target: a refuel stop when the tanks are low, else the next site.
  let target = null;
  let targetKind = 'site';
  let targetRadius = 0;
  if (ship.fuel < 32) {
    const refuel = nearestRefuel(state);
    if (refuel.dist > 150) {
      target = refuel.spot;
      targetKind = 'refuel';
    }
  }
  if (!target) {
    let site = null;
    if (order) {
      for (const id of order) {
        const found = state.sites.find((s) => s.id === id && !s.surveyed);
        if (found) {
          site = found;
          break;
        }
      }
    }
    if (!site) {
      let best = Infinity;
      for (const candidate of state.sites) {
        if (candidate.surveyed) continue;
        const d = distance(ship.x, ship.y, candidate.x, candidate.y);
        if (d < best) {
          best = d;
          site = candidate;
        }
      }
    }
    if (site) {
      target = site;
      targetKind = 'site';
      targetRadius = site.r;
    }
  }
  if (!target) {
    // Every site surveyed: bring the ship home.
    target = state.home;
    targetKind = 'home';
    targetRadius = state.home.r;
  }

  const dist = distance(ship.x, ship.y, target.x, target.y);
  const reach = targetKind === 'site' ? targetRadius + SURVEY.extraRange : 150;
  const closing = dist - reach;

  // Desired velocity: fast far away, a standstill inside the survey ring.
  const cruise = targetKind === 'refuel' ? 260 : 250;
  const wantedSpeed = closing > 60 ? cruise : clamp(closing * 1.1, 0, 120);
  const dirX = (target.x - ship.x) / (dist || 1);
  const dirY = (target.y - ship.y) / (dist || 1);
  let wantVx = dirX * wantedSpeed;
  let wantVy = dirY * wantedSpeed;

  // Keep clear of rocks: push the desired velocity away from a close asteroid.
  for (const rock of state.asteroids) {
    const rd = distance(ship.x, ship.y, rock.x, rock.y);
    if (rd < 190) {
      const away = (190 - rd) / 190;
      wantVx += ((ship.x - rock.x) / (rd || 1)) * away * 160;
      wantVy += ((ship.y - rock.y) / (rd || 1)) * away * 160;
    }
  }

  // Never fly through the star: the direct line to a far site often crosses the
  // corona, so steer around it with a wide margin.
  const starDist = distance(ship.x, ship.y, 0, 0);
  if (starDist < 460) {
    const away = (460 - starDist) / 460;
    wantVx += (ship.x / (starDist || 1)) * away * 260;
    wantVy += (ship.y / (starDist || 1)) * away * 260;
  }

  // Thrust along the gap between the velocity wanted and the velocity held.
  const errX = wantVx - ship.vx;
  const errY = wantVy - ship.vy;
  const err = Math.hypot(errX, errY);
  const input = { tx: 0, ty: 0, brake: false, scan: false };
  if (err > 18) {
    input.tx = errX / err;
    input.ty = errY / err;
  } else if (speed > 55 && closing < 120) {
    input.brake = true;
  }

  // Scan while parked inside a site's survey ring.
  if (targetKind === 'site' && closing <= 0 && speed < 70) {
    input.scan = true;
    input.tx = 0;
    input.ty = 0;
    input.brake = speed > 25;
  }
  return input;
}

/**
 * Set `world` to the named scene (start, play, survey or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;

  if (name === 'play') {
    // Survey two sites, then catch the ringed giant mid-scan.
    const order = ['thalassa', 'veskar', 'aurelia'];
    for (let t = 0; t < PLAY_LIMIT_SECONDS / SAMPLE; t += 1) {
      const events = world.step(SAMPLE, autopilot(state, order));
      if (events & EVENT_LOST) break;
      const scanning = state.scanTarget && state.scanTarget.id === 'aurelia' && state.scanProgress > 0.25;
      if (scanning && state.log.length >= 2) break;
    }
    return { screen: state.status === 'lost' ? SCREEN_OVER : SCREEN_PLAY };
  }

  if (name === 'survey') {
    // Survey two sites first so the log already holds discoveries, then fly to
    // the ice world and freeze the frame mid-survey.
    for (let t = 0; t < SURVEY_LIMIT_SECONDS / SAMPLE; t += 1) {
      const events = world.step(SAMPLE, autopilot(state, ['thalassa', 'veskar', 'kryos']));
      if (events & EVENT_LOST) break;
      if (state.scanTarget && state.scanTarget.id === 'kryos' && state.scanProgress > 0.35) break;
    }
    return { screen: state.status === 'lost' ? SCREEN_OVER : SCREEN_PLAY };
  }

  if (name === 'end') {
    // Play the whole expedition: every site, then home.
    for (let t = 0; t < END_LIMIT_SECONDS / SAMPLE; t += 1) {
      const events = world.step(SAMPLE, autopilot(state, null));
      if (events & (EVENT_WON | EVENT_LOST)) break;
    }
    return { screen: state.status === 'won' ? SCREEN_VICTORY : state.status === 'lost' ? SCREEN_OVER : SCREEN_PLAY };
  }

  // Start: a few seconds of gentle drift beside Home Station, title over it.
  // The autopilot flies but never scans here — the title screen is a calm view
  // of the sector, not a survey in progress.
  for (let t = 0; t < START_SECONDS / SAMPLE; t += 1) {
    world.step(SAMPLE, { ...autopilot(state, null), scan: false });
  }
  return { screen: SCREEN_TITLE };
}

/** The best-survey line the title screen shows; kept in localStorage. */
export function bestLine() {
  try {
    const raw = localStorage.getItem('starfall-expedition.best');
    if (!raw) return '';
    const best = JSON.parse(raw);
    return `Best expedition: ${best.sites}/6 sites · ${best.credits} credits`;
  } catch {
    return '';
  }
}
