// Starfall Expedition — every tuning number, colour and screen name in one place.
// The sector is a fixed logical area; the renderer scales the camera to the window,
// so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** The sector the expedition explores, centred on the star at (0, 0). */
export const SECTOR = { halfWidth: 2400, halfHeight: 1800 };

export const SHIP = {
  radius: 16,
  thrust: 300, // world units per second squared
  brake: 420,
  maxSpeed: 340,
  fuelBurn: 1.1, // fuel units per second of thrust
  brakeBurn: 0.2,
  turnRate: 5.2,
};

export const FUEL = { start: 100, max: 100, refillRate: 45, lowWarn: 30 };
export const HULL = { start: 100, max: 100, stationRepair: 5 };

/** Survey: hold scan inside a site's survey ring for this many seconds. */
export const SURVEY = { seconds: 2.5, extraRange: 150 };

export const GRAVITY = {
  starGM: 420000, // the star's pull; strong near the corona, a gentle bend further out
  planetGM: 26000,
  soften: 900, // softening squared-distance so nothing divides by zero
};

export const ASTEROIDS = { count: 56, minRadius: 10, maxRadius: 26 };

/** Solar flare cycle: warning, then the flare itself, then quiet. */
export const FLARE = { cycle: 46, warnSeconds: 6, flareSeconds: 7, dangerRadius: 820, damagePerSecond: 7 };

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_VICTORY = 'victory';
export const SCREEN_OVER = 'over';

/** The six survey sites. Positions are fixed by design; the seeded RNG only textures them. */
export const SITES = [
  { id: 'veskar', name: 'VESKAR', kind: 'Ember World', x: -920, y: -720, r: 96, resource: 'Helium-3', amount: 14, base: '#c2410c', land: '#f97316', glow: '#fb923c' },
  { id: 'thalassa', name: 'THALASSA', kind: 'Ocean World', x: 1120, y: -820, r: 112, resource: 'Xenocrystals', amount: 9, base: '#0c4a6e', land: '#0ea5e9', glow: '#38bdf8' },
  { id: 'aurelia', name: 'AURELIA', kind: 'Ringed Gas Giant', x: 1520, y: 520, r: 142, resource: 'Helium-3', amount: 18, base: '#92400e', land: '#f59e0b', glow: '#fbbf24', ringed: true },
  { id: 'kryos', name: 'KRYOS', kind: 'Ice World', x: -1420, y: 620, r: 100, resource: 'Titanium', amount: 16, base: '#155e75', land: '#a5f3fc', glow: '#67e8f9' },
  { id: 'hollow', name: 'THE HOLLOW CHOIR', kind: 'Derelict Station', x: -320, y: 1320, r: 72, resource: 'Survey Data', amount: 12, base: '#3f3f46', land: '#a1a1aa', glow: '#e4e4e7' },
  { id: 'meridian', name: 'MERIDIAN MINE', kind: 'Asteroid Mine', x: 920, y: 1420, r: 82, resource: 'Titanium', amount: 15, base: '#57534e', land: '#d6d3d1', glow: '#fbbf24' },
];

export const DEPOTS = [
  { id: 'depot-k7', name: 'DEPOT K-7', x: 240, y: 860, r: 46 },
  { id: 'depot-k9', name: 'DEPOT K-9', x: -860, y: -260, r: 46 },
];

/** Home Station sits near the star; survey everything, then come home. */
export const HOME = { name: 'HOME STATION', x: 430, y: -170, r: 58 };
export const STAR = { name: 'HELIOS PRIME', r: 150 };

export const PALETTE = {
  backdrop: '#070b1d',
  deepSpace: '#0b1030',
  nebulaTeal: '#0e7490',
  nebulaViolet: '#6d28d9',
  nebulaRose: '#be185d',
  hudPanel: 'rgba(7, 18, 38, 0.78)',
  hudBorder: 'rgba(94, 234, 212, 0.45)',
  text: '#e8f6ff',
  bright: '#5eead4',
  amber: '#fbbf24',
  danger: '#fb7185',
  muted: '#8ea3c0',
  ship: '#e2e8f0',
  flame: '#fb923c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** The seed the screenshot scenes use, so the same seed always gives the same frame. */
export const SHOT_SEED = 1;

/** Where the best expedition is kept between visits (this browser only). */
export const BEST_KEY = 'starfall-expedition.best';
