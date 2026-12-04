// Starfall Expedition — the sector and its rules. A world is a plain state object
// plus a fixed-step update; it never touches the DOM, so the same code runs in the
// browser and headless in Node for play-testing.

import {
  ASTEROIDS, DEPOTS, FLARE, FUEL, HOME, HULL, SECTOR, SHIP, SITES, STAR, SURVEY,
} from './config.js';
import { createRandom, range, rangeInt } from './random.js';
import { clamp, clampSpeed, collideCircle, distance, gravityAt } from './physics.js';

export const EVENT_WON = 1;
export const EVENT_LOST = 2;
export const EVENT_SURVEYED = 4;
export const EVENT_DAMAGED = 8;
export const EVENT_REFUEL = 16;

const CARGO_KEY = { 'Helium-3': 'helium3', Titanium: 'titanium', Xenocrystals: 'xenocrystals', 'Survey Data': 'data' };

/** A timestamped discovery-log entry. */
export function addLog(state, text) {
  state.log.push({ t: state.time, text });
  if (state.log.length > 40) state.log.shift();
}

/** How many sites have been surveyed. */
export function surveyedCount(state) {
  return state.sites.reduce((n, site) => n + (site.surveyed ? 1 : 0), 0);
}

/** The nearest place that refuels the ship: Home Station or a fuel depot. */
export function nearestRefuel(state) {
  let best = null;
  let bestDist = Infinity;
  const spots = [{ name: HOME.name, x: HOME.x, y: HOME.y }, ...state.depots];
  for (const spot of spots) {
    const d = distance(state.ship.x, state.ship.y, spot.x, spot.y);
    if (d < bestDist) {
      bestDist = d;
      best = spot;
    }
  }
  return { spot: best, dist: bestDist };
}

function buildAsteroids(random, sites) {
  const rocks = [];
  const keepOut = [
    { x: 0, y: 0, r: STAR.r + 220 },
    { x: HOME.x, y: HOME.y, r: 260 },
    ...sites.map((s) => ({ x: s.x, y: s.y, r: s.r + 220 })),
    ...DEPOTS.map((d) => ({ x: d.x, y: d.y, r: 240 })),
  ];
  let guard = 0;
  while (rocks.length < ASTEROIDS.count && guard < 4000) {
    guard += 1;
    const angle = random() * Math.PI * 2;
    const radius = range(random, 480, 2150);
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius * 0.8;
    if (Math.abs(x) > SECTOR.halfWidth - 120 || Math.abs(y) > SECTOR.halfHeight - 120) continue;
    if (keepOut.some((spot) => distance(x, y, spot.x, spot.y) < spot.r)) continue;
    const verts = [];
    const points = rangeInt(random, 7, 10);
    for (let i = 0; i < points; i += 1) verts.push(range(random, 0.62, 1.18));
    rocks.push({
      x, y,
      r: range(random, ASTEROIDS.minRadius, ASTEROIDS.maxRadius),
      verts,
      rot: random() * Math.PI * 2,
      rotSpeed: range(random, -0.25, 0.25),
      vx: range(random, -9, 9),
      vy: range(random, -9, 9),
    });
  }
  return rocks;
}

function buildState(seed) {
  const random = createRandom(seed);
  const sites = SITES.map((site) => ({
    ...site, surveyed: false, surveyProgress: 0, seedOffset: Math.floor(random() * 100000),
  }));
  return {
    seed,
    time: 0,
    status: 'playing', // 'playing' | 'won' | 'lost'
    loseReason: '',
    // A dedicated RNG for cosmetic particles, so the same seed gives the same
    // world even though the particles are only visual.
    rng: createRandom(seed * 7919 + 13),
    ship: {
      x: HOME.x + 150, y: HOME.y + 90, vx: 0, vy: 0,
      angle: -Math.PI / 4, fuel: FUEL.start, hull: HULL.start,
      radius: SHIP.radius, thrusting: false, braking: false,
    },
    star: { ...STAR },
    sites,
    depots: DEPOTS.map((d) => ({ ...d })),
    home: { ...HOME },
    asteroids: buildAsteroids(random, sites),
    cargo: { helium3: 0, titanium: 0, xenocrystals: 0, data: 0 },
    credits: 0,
    log: [],
    scanTarget: null,
    scanProgress: 0,
    flareTimer: 0,
    flarePhase: 'quiet',
    flareWarned: false,
    refuelNote: '',
    navTarget: null,
    particles: [],
  };
}

function spawnFlame(state) {
  const ship = state.ship;
  const back = ship.angle + Math.PI;
  const rng = state.rng;
  state.particles.push({
    x: ship.x + Math.cos(back) * 20,
    y: ship.y + Math.sin(back) * 20,
    vx: Math.cos(back) * 90 + (rng() - 0.5) * 30,
    vy: Math.sin(back) * 90 + (rng() - 0.5) * 30,
    life: 0.45, maxLife: 0.45, size: range(rng, 2, 4),
    color: '#fb923c', kind: 'dot',
  });
  if (state.particles.length > 240) state.particles.splice(0, state.particles.length - 240);
}

function spawnBurst(state, x, y, color, count) {
  const rng = state.rng;
  for (let i = 0; i < count; i += 1) {
    const a = rng() * Math.PI * 2;
    const speed = range(rng, 30, 160);
    state.particles.push({
      x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      life: range(rng, 0.4, 0.9), maxLife: 0.9, size: range(rng, 2, 5),
      color, kind: 'dot',
    });
  }
}

/**
 * One fixed step of the expedition. `input` is { tx, ty, brake, scan } where
 * (tx, ty) is a unit thrust direction (or 0, 0) and the rest are booleans.
 * Returns a bitmask of EVENT_* flags raised this step.
 */
export function stepWorld(state, dt, input) {
  let events = 0;
  if (state.status !== 'playing') return events;
  const ship = state.ship;

  // Solar flare cycle: quiet, then a warning, then the flare itself.
  state.flareTimer += dt;
  const cycleAt = state.flareTimer % FLARE.cycle;
  const nextPhase = cycleAt >= FLARE.cycle - FLARE.flareSeconds
    ? 'flare' : cycleAt >= FLARE.cycle - FLARE.flareSeconds - FLARE.warnSeconds ? 'warn' : 'quiet';
  if (nextPhase === 'warn' && state.flarePhase !== 'warn' && !state.flareWarned) {
    state.flareWarned = true;
    addLog(state, 'SOLAR FLARE WARNING — keep clear of Helios Prime');
  }
  if (nextPhase === 'quiet') state.flareWarned = false;
  state.flarePhase = nextPhase;

  // Thrust: velocity changes, the ship keeps gliding — there is no drag in space.
  const thrusting = (input.tx !== 0 || input.ty !== 0) && ship.fuel > 0;
  ship.thrusting = thrusting;
  ship.braking = false;
  if (thrusting) {
    ship.vx += input.tx * SHIP.thrust * dt;
    ship.vy += input.ty * SHIP.thrust * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
    ship.angle = Math.atan2(input.ty, input.tx);
    spawnFlame(state);
  }
  if (input.brake && ship.fuel > 0) {
    const speed = Math.hypot(ship.vx, ship.vy);
    const decel = SHIP.brake * dt;
    if (speed <= decel) {
      ship.vx = 0;
      ship.vy = 0;
    } else {
      ship.vx *= (speed - decel) / speed;
      ship.vy *= (speed - decel) / speed;
    }
    ship.fuel = Math.max(0, ship.fuel - SHIP.brakeBurn * dt);
    ship.braking = true;
  }

  // Gravity from the star and the planets bends the trajectory.
  const g = gravityAt(ship.x, ship.y, state.star, state.sites);
  ship.vx += g.ax * dt;
  ship.vy += g.ay * dt;

  // Cap the speed; a ship that fast is uncontrollable near a planet anyway.
  const speed = clampSpeed(ship, SHIP.maxSpeed);
  if (speed > 24) ship.angle = Math.atan2(ship.vy, ship.vx);

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Collisions: the star, the planets and the drifting rocks.
  const starHit = collideCircle(ship, { x: 0, y: 0, r: state.star.r });
  if (starHit > 40) {
    const damage = Math.min(18, (starHit - 40) * 0.2 + 4);
    ship.hull -= damage;
    events |= EVENT_DAMAGED;
    spawnBurst(state, ship.x, ship.y, '#fb7185', 14);
    addLog(state, `Corona graze — hull -${Math.round(damage)}`);
  }
  for (const site of state.sites) {
    const hit = collideCircle(ship, site);
    if (hit > 55) {
      const damage = Math.min(22, (hit - 55) * 0.16 + 3);
      ship.hull -= damage;
      events |= EVENT_DAMAGED;
      spawnBurst(state, ship.x, ship.y, '#fbbf24', 10);
      addLog(state, `Impact at ${site.name} — hull -${Math.round(damage)}`);
    }
  }
  for (const rock of state.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.rotSpeed * dt;
    const hit = collideCircle(ship, rock);
    if (hit > 45) {
      const damage = Math.min(18, (hit - 45) * 0.14 + 2);
      ship.hull -= damage;
      events |= EVENT_DAMAGED;
      rock.vx += ship.vx * 0.12;
      rock.vy += ship.vy * 0.12;
      spawnBurst(state, ship.x, ship.y, '#e2e8f0', 8);
      addLog(state, `Asteroid strike — hull -${Math.round(damage)}`);
    }
  }

  // Survey: hold scan inside a site's ring until the survey completes.
  let target = null;
  let targetDist = Infinity;
  for (const site of state.sites) {
    if (site.surveyed) continue;
    const d = distance(ship.x, ship.y, site.x, site.y) - site.r;
    if (d < targetDist) {
      targetDist = d;
      target = site;
    }
  }
  if (target && input.scan && targetDist <= SURVEY.extraRange) {
    state.scanTarget = target;
    state.scanProgress += dt / SURVEY.seconds;
    if (state.scanProgress >= 1) {
      target.surveyed = true;
      target.surveyProgress = 1;
      state.scanProgress = 0;
      state.scanTarget = null;
      const key = CARGO_KEY[target.resource];
      state.cargo[key] += target.amount;
      const reward = 100 + target.amount * 8;
      state.credits += reward;
      spawnBurst(state, target.x, target.y, '#5eead4', 26);
      addLog(state, `SURVEYED ${target.name} (${target.kind}) — +${target.amount} ${target.resource}, +${reward} cr`);
      events |= EVENT_SURVEYED;
    }
  } else {
    state.scanTarget = null;
    state.scanProgress = Math.max(0, state.scanProgress - dt * 0.5);
  }

  // Refuel at a depot or Home Station, and repair hull at Home Station.
  const refuel = nearestRefuel(state);
  const docked = refuel.dist <= 170;
  if (docked) {
    if (ship.fuel < FUEL.max - 0.5) {
      if (state.refuelNote !== refuel.spot.name) {
        state.refuelNote = refuel.spot.name;
        addLog(state, `Docked at ${refuel.spot.name} — tanks refilling`);
        events |= EVENT_REFUEL;
      }
      ship.fuel = Math.min(FUEL.max, ship.fuel + FUEL.refillRate * dt);
    }
    if (refuel.spot.name === HOME.name && ship.hull < HULL.max) {
      ship.hull = Math.min(HULL.max, ship.hull + HULL.stationRepair * dt);
    }
  } else {
    state.refuelNote = '';
  }

  // A flare hurts a ship caught close to the star.
  if (state.flarePhase === 'flare' && distance(ship.x, ship.y, 0, 0) < FLARE.dangerRadius) {
    ship.hull -= FLARE.damagePerSecond * dt;
  }

  // Win: every site surveyed, then bring the ship home.
  if (surveyedCount(state) === state.sites.length && distance(ship.x, ship.y, HOME.x, HOME.y) <= HOME.r + 170) {
    state.status = 'won';
    addLog(state, 'EXPEDITION COMPLETE — all six sites surveyed, SS Aether is home');
    events |= EVENT_WON;
  }

  // Lose: the hull gives out, or the ship is stranded out of fuel far from help.
  if (ship.hull <= 0) {
    ship.hull = 0;
    state.status = 'lost';
    state.loseReason = 'Hull breached — the SS Aether broke apart among the rocks.';
    addLog(state, 'HULL BREACH — expedition lost');
    events |= EVENT_LOST;
  } else if (ship.fuel <= 0 && speed < 25 && refuel.dist > 500) {
    state.status = 'lost';
    state.loseReason = 'Stranded — tanks dry, no depot in reach, drifting in the dark.';
    addLog(state, 'STRANDED — out of fuel, far from help');
    events |= EVENT_LOST;
  }

  // Particles drift and fade.
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  state.time += dt;
  return events;
}

/** A fresh expedition in the sector for `seed`; the fixed screenshot seed is 1. */
export function createWorld(seed) {
  const world = { state: buildState(seed), seed };
  // Rebuild in place, so a reference to world.state stays valid across restarts.
  world.reset = () => {
    const fresh = buildState(seed);
    for (const key of Object.keys(world.state)) delete world.state[key];
    Object.assign(world.state, fresh);
  };
  world.step = (dt, input) => stepWorld(world.state, dt, input);
  return world;
}
