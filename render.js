// Starfall Expedition — everything the player sees: the parallax starfield, the
// pre-rendered nebulae and planets, the ship, the HUD with its resource figures
// and discovery log, the minimap, and the title / pause / victory / game-over
// screens. All drawing is canvas 2D; nothing here loads a file or a network
// resource.

import { FLARE, FONT, HOME, PALETTE, SCREEN_OVER, SCREEN_PAUSE, SCREEN_TITLE, SCREEN_VICTORY, STAR, SURVEY, VIEW } from './config.js';
import { createRandom, pickWeighted, range } from './random.js';
import { gravityAt } from './physics.js';
import { surveyedCount } from './world.js';

let spriteCache = null;

/** An offscreen canvas of the given size. */
function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round(width));
  canvas.height = Math.max(2, Math.round(height));
  return canvas;
}

/** A planet's texture: gradient seas/land, craters, bands, ice caps, baked once. */
function paintPlanetSprite(site) {
  const pad = 26;
  const size = (site.r + pad) * 2;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const rnd = createRandom(site.seedOffset + 7);

  // Base globe: light land colour at the centre fading to the deep base at the rim.
  const globe = ctx.createRadialGradient(cx - site.r * 0.35, cy - site.r * 0.4, site.r * 0.1, cx, cy, site.r);
  globe.addColorStop(0, site.land);
  globe.addColorStop(0.55, site.base);
  globe.addColorStop(1, '#0a0f24');
  ctx.beginPath();
  ctx.arc(cx, cy, site.r, 0, Math.PI * 2);
  ctx.fillStyle = globe;
  ctx.fill();

  // Clip everything else to the globe.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, site.r, 0, Math.PI * 2);
  ctx.clip();

  if (site.kind === 'Ringed Gas Giant') {
    // Horizontal storm bands.
    for (let i = 0; i < 9; i += 1) {
      const y = cy - site.r + (i + 0.5) * (site.r * 2 / 9);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(251, 191, 36, 0.28)' : 'rgba(146, 64, 14, 0.30)';
      ctx.fillRect(cx - site.r, y - site.r / 9, site.r * 2, site.r / 4.5);
    }
    // The great storm spot.
    ctx.fillStyle = 'rgba(220, 38, 38, 0.55)';
    ctx.beginPath();
    ctx.ellipse(cx + site.r * 0.3, cy + site.r * 0.25, site.r * 0.22, site.r * 0.12, 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'Ice World') {
    // Ice caps and frozen cracks.
    ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - site.r * 0.82, site.r * 0.9, site.r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy + site.r * 0.85, site.r * 0.8, site.r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(165, 243, 252, 0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i += 1) {
      ctx.beginPath();
      const x0 = cx + range(rnd, -site.r, site.r);
      ctx.moveTo(x0, cy + range(rnd, -site.r * 0.5, site.r * 0.5));
      ctx.lineTo(x0 + range(rnd, -40, 40), cy + range(rnd, 20, 90));
      ctx.stroke();
    }
  } else if (site.kind === 'Derelict Station') {
    // Dead panels and a dark docking ring.
    ctx.fillStyle = 'rgba(10, 10, 16, 0.8)';
    ctx.beginPath();
    ctx.arc(cx, cy, site.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(228, 228, 231, 0.5)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * site.r * 0.55, cy + Math.sin(a) * site.r * 0.55);
      ctx.lineTo(cx + Math.cos(a) * site.r * 0.95, cy + Math.sin(a) * site.r * 0.95);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(251, 113, 133, 0.9)';
    ctx.beginPath();
    ctx.arc(cx + site.r * 0.4, cy - site.r * 0.3, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Rocky and ocean worlds: craters and landmasses.
    for (let i = 0; i < 26; i += 1) {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * site.r * 0.85;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      const r = range(rnd, site.r * 0.04, site.r * 0.16);
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(0, 0, 0, 0.22)' : 'rgba(255, 255, 255, 0.13)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (site.kind === 'Ocean World') {
      ctx.fillStyle = 'rgba(34, 211, 238, 0.35)';
      for (let i = 0; i < 6; i += 1) {
        ctx.beginPath();
        ctx.ellipse(cx + range(rnd, -site.r * 0.6, site.r * 0.6), cy + range(rnd, -site.r * 0.6, site.r * 0.6), range(rnd, 14, 42), range(rnd, 8, 20), rnd() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  // Atmosphere glow hugging the rim.
  const glow = ctx.createRadialGradient(cx, cy, site.r * 0.82, cx, cy, site.r + pad);
  glow.addColorStop(0, 'rgba(0,0,0,0)');
  glow.addColorStop(0.72, site.glow + '55');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

/** The star, baked once: core, granulation and corona rays. */
function paintStarSprite() {
  const size = 560;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const rnd = createRandom(4242);
  const halo = ctx.createRadialGradient(cx, cy, STAR.r * 0.4, cx, cy, size / 2);
  halo.addColorStop(0, 'rgba(253, 230, 138, 0.9)');
  halo.addColorStop(0.35, 'rgba(251, 146, 60, 0.45)');
  halo.addColorStop(0.62, 'rgba(234, 88, 12, 0.16)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);
  const core = ctx.createRadialGradient(cx - 18, cy - 22, 10, cx, cy, STAR.r);
  core.addColorStop(0, '#fef9c3');
  core.addColorStop(0.55, '#fde047');
  core.addColorStop(1, '#f97316');
  ctx.beginPath();
  ctx.arc(cx, cy, STAR.r, 0, Math.PI * 2);
  ctx.fillStyle = core;
  ctx.fill();
  for (let i = 0; i < 40; i += 1) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(234, 88, 12, 0.35)' : 'rgba(254, 240, 138, 0.4)';
    ctx.beginPath();
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * STAR.r * 0.9;
    ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, range(rnd, 4, 16), 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

/** Soft nebula clouds, baked once and drawn with a slow parallax. */
function paintNebula(colorA, colorB, seed) {
  const canvas = makeCanvas(760, 560);
  const ctx = canvas.getContext('2d');
  const rnd = createRandom(seed);
  for (let i = 0; i < 9; i += 1) {
    const x = range(rnd, 80, 680);
    const y = range(rnd, 80, 480);
    const r = range(rnd, 90, 260);
    const blob = ctx.createRadialGradient(x, y, 0, x, y, r);
    blob.addColorStop(0, (i % 2 === 0 ? colorA : colorB) + '30');
    blob.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = blob;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function getSprites(state) {
  if (spriteCache && spriteCache.seed === state.seed) return spriteCache;
  const layers = [];
  const rnd = createRandom(99);
  const factors = [0.12, 0.3, 0.55];
  const counts = [130, 150, 120];
  for (let layer = 0; layer < 3; layer += 1) {
    const stars = [];
    for (let i = 0; i < counts[layer]; i += 1) {
      stars.push({
        x: range(rnd, -2800, 2800), y: range(rnd, -2200, 2200),
        size: range(rnd, 0.6, 1.4 + layer * 0.5),
        phase: rnd() * Math.PI * 2,
        // Most stars are white, some blue, a few warm amber.
        color: pickWeighted(rnd, ['#e8f6ff', '#93c5fd', '#fcd34d'], [0.72, 0.18, 0.10]),
      });
    }
    layers.push({ factor: factors[layer], stars });
  }
  spriteCache = {
    seed: state.seed,
    starLayers: layers,
    nebulae: [
      { canvas: paintNebula('#0e7490', '#6d28d9', 11), x: -1500, y: -1000, scale: 1.7 },
      { canvas: paintNebula('#be185d', '#0e7490', 23), x: 700, y: -700, scale: 1.5 },
      { canvas: paintNebula('#6d28d9', '#be185d', 37), x: -400, y: 900, scale: 1.8 },
    ],
    starSprite: paintStarSprite(),
    planets: new Map(state.sites.map((site) => [site.id, paintPlanetSprite(site)])),
  };
  return spriteCache;
}

/** Format mission time as mm:ss. */
export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Wrap text to a width; returns the lines. */
function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(next).width > maxWidth && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

function drawPanel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

const FUEL_LOW = 30;

/** The top bar: ship name, clock, fuel / hull bars, cargo, credits, sites. */
function drawHud(ctx, state, w) {
  const ship = state.ship;
  drawPanel(ctx, 10, 10, w - 20, 56);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 21px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('SS AETHER', 24, 27);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 14px ${FONT}`;
  ctx.fillText(formatTime(state.time), 24, 50);

  const bar = (x, label, value, max, color) => {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(label, x, 26);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.roundRect(x, 34, 150, 12, 6);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, 34, Math.max(4, 150 * Math.max(0, value / max)), 12, 6);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 17px ${FONT}`;
    ctx.fillText(String(Math.ceil(value)), x + 158, 40);
  };
  const fuelColor = ship.fuel < FUEL_LOW ? PALETTE.danger : '#34d399';
  bar(210, 'FUEL', ship.fuel, 100, fuelColor);
  const hullColor = ship.hull < 35 ? PALETTE.danger : ship.hull < 65 ? PALETTE.amber : '#34d399';
  bar(430, 'HULL', ship.hull, 100, hullColor);

  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText('CARGO', 650, 26);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 16px ${FONT}`;
  const cargo = state.cargo;
  ctx.fillText(`He3 ${cargo.helium3}  ·  Ti ${cargo.titanium}  ·  Xe ${cargo.xenocrystals}  ·  DATA ${cargo.data}`, 650, 44);

  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText('CREDITS', 1010, 26);
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `700 20px ${FONT}`;
  ctx.fillText(`${state.credits} cr`, 1010, 44);

  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText('SITES', 1140, 26);
  ctx.fillStyle = PALETTE.bright;
  ctx.font = `700 20px ${FONT}`;
  ctx.fillText(`${surveyedCount(state)}/6`, 1140, 44);
}

/** The right-hand discovery log: what was found, when. */
function drawLog(ctx, state, w) {
  const x = w - 330;
  const y = 76;
  const height = 248;
  drawPanel(ctx, x, y, 320, height);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.bright;
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText('DISCOVERY LOG', x + 14, y + 20);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 12px ${FONT}`;
  ctx.fillText('what was found', x + 150, y + 20);
  const entries = state.log.slice(-5);
  ctx.font = `500 13.5px ${FONT}`;
  let lineY = y + 46;
  if (entries.length === 0) {
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('No discoveries yet — fly to a', x + 14, lineY);
    ctx.fillText('site and hold E to survey it.', x + 14, lineY + 18);
  }
  for (const entry of entries) {
    ctx.fillStyle = PALETTE.amber;
    ctx.font = `700 12px ${FONT}`;
    ctx.fillText(formatTime(entry.t), x + 14, lineY);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `500 13.5px ${FONT}`;
    const lines = wrapText(ctx, entry.text, 320 - 64);
    for (const line of lines.slice(0, 2)) {
      ctx.fillText(line, x + 58, lineY);
      lineY += 17;
    }
    lineY += 4;
  }
}

/** The sector minimap in the bottom-left corner. */
function drawMinimap(ctx, state, w, h) {
  const mw = 216;
  const mh = 156;
  const x = 12;
  const y = h - mh - 12;
  drawPanel(ctx, x, y, mw, mh);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `700 12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('STAR CHART', x + 10, y + 13);
  const px = (wx) => x + 10 + ((wx + 2400) / 4800) * (mw - 20);
  const py = (wy) => y + 24 + ((wy + 1800) / 3600) * (mh - 34);
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(px(0), py(0), 4, 0, Math.PI * 2);
  ctx.fill();
  for (const site of state.sites) {
    ctx.fillStyle = site.surveyed ? '#34d399' : site.glow;
    ctx.beginPath();
    ctx.arc(px(site.x), py(site.y), site.surveyed ? 3.5 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (site.surveyed) {
      ctx.strokeStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(px(site.x), py(site.y), 6.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.fillStyle = PALETTE.amber;
  for (const depot of state.depots) ctx.fillRect(px(depot.x) - 3, py(depot.y) - 3, 6, 6);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px(state.home.x), py(state.home.y), 3.5, 0, Math.PI * 2);
  ctx.fill();
  const ship = state.ship;
  ctx.save();
  ctx.translate(px(ship.x), py(ship.y));
  ctx.rotate(ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, 4.5);
  ctx.lineTo(-5, -4.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** The objective banner along the bottom. */
function drawObjective(ctx, state, w, h) {
  const done = surveyedCount(state);
  const text = done >= 6
    ? 'ALL SITES SURVEYED — return to HOME STATION'
    : `Survey all 6 sites, then return home  ·  ${done}/6 surveyed`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 16px ${FONT}`;
  const tw = ctx.measureText(text).width + 36;
  drawPanel(ctx, (w - tw) / 2, h - 54, tw, 32);
  ctx.fillStyle = done >= 6 ? PALETTE.amber : PALETTE.text;
  ctx.fillText(text, w / 2, h - 38);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 12.5px ${FONT}`;
  ctx.fillText('WASD / arrows thrust  ·  SPACE brake  ·  E survey  ·  click to set a course  ·  P pause  ·  U mute', w / 2, h - 11);
}

function drawShip(ctx, ship, visualTime) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const flicker = 26 + Math.sin(visualTime * 34) * 7 + Math.random() * 6;
    const flame = ctx.createLinearGradient(-14, 0, -14 - flicker, 0);
    flame.addColorStop(0, 'rgba(253, 224, 71, 0.95)');
    flame.addColorStop(0.5, 'rgba(251, 146, 60, 0.8)');
    flame.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-13, -6);
    ctx.lineTo(-14 - flicker, 0);
    ctx.lineTo(-13, 6);
    ctx.closePath();
    ctx.fill();
  }
  const hull = ctx.createLinearGradient(-18, 0, 24, 0);
  hull.addColorStop(0, '#94a3b8');
  hull.addColorStop(0.6, '#e2e8f0');
  hull.addColorStop(1, '#f8fafc');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.lineTo(-16, 14);
  ctx.lineTo(-9, 0);
  ctx.lineTo(-16, -14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(94, 234, 212, 0.8)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#0ea5e9';
  ctx.beginPath();
  ctx.arc(8, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(94, 234, 212, 0.9)';
  ctx.beginPath();
  ctx.arc(8, 0, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStation(ctx, x, y, r, label, visualTime) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = 'rgba(14, 116, 144, 0.85)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(94, 234, 212, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  const blink = Math.sin(visualTime * 3) > 0;
  ctx.fillStyle = blink ? '#fbbf24' : '#78350f';
  ctx.beginPath();
  ctx.arc(0, -r * 0.55, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(label, x, y + r + 8);
}

function drawDepot(ctx, x, y, r, label) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
  ctx.beginPath();
  ctx.arc(0, 0, r + 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, r + 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#92400e';
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-r * 0.55, -r * 0.55, r * 1.1, r * 1.1, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fde68a';
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FUEL', 0, 0);
  ctx.restore();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(label, x, y + r + 32);
}

/**
 * Draw the whole frame. `view` is { w, h, camX, camY, zoom } in screen pixels;
 * `screen` is one of the SCREEN_* constants; `visualTime` drives twinkle and
 * flame; `chartOpen` shows the large star chart overlay (the M key).
 */
export function draw(ctx, state, screen, view, visualTime, chartOpen) {
  const { w, h, camX, camY, zoom } = view;
  const sprites = getSprites(state);
  const toX = (wx) => (wx - camX) * zoom + w / 2;
  const toY = (wy) => (wy - camY) * zoom + h / 2;

  // Deep-space backdrop.
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, PALETTE.backdrop);
  bg.addColorStop(0.6, PALETTE.deepSpace);
  bg.addColorStop(1, '#120a2e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Nebulae, drifting slower than the world.
  for (const neb of sprites.nebulae) {
    const nx = (neb.x - camX * 0.06) * zoom + w / 2;
    const ny = (neb.y - camY * 0.06) * zoom + h / 2;
    ctx.drawImage(neb.canvas, nx - (neb.canvas.width * neb.scale * zoom) / 2, ny - (neb.canvas.height * neb.scale * zoom) / 2, neb.canvas.width * neb.scale * zoom, neb.canvas.height * neb.scale * zoom);
  }

  // Three parallax star layers, twinkling.
  for (const layer of sprites.starLayers) {
    for (const star of layer.stars) {
      const sx = (star.x - camX * layer.factor) * zoom + w / 2;
      const sy = (star.y - camY * layer.factor) * zoom + h / 2;
      if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue;
      ctx.globalAlpha = 0.45 + 0.4 * (0.5 + 0.5 * Math.sin(visualTime * 1.6 + star.phase));
      ctx.fillStyle = star.color;
      ctx.beginPath();
      ctx.arc(sx, sy, star.size * zoom, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // The star, with a breathing corona.
  const pulse = 1 + Math.sin(visualTime * 1.2) * 0.02;
  const starSize = 560 * pulse * zoom;
  ctx.drawImage(sprites.starSprite, toX(0) - starSize / 2, toY(0) - starSize / 2, starSize, starSize);
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('HELIOS PRIME', toX(0), toY(0) + STAR.r * zoom + 12);

  // Planets: baked sprite, day/night terminator, ring, label, survey ring.
  for (const site of state.sites) {
    const sprite = sprites.planets.get(site.id);
    const size = sprite.width * zoom;
    ctx.drawImage(sprite, toX(site.x) - size / 2, toY(site.y) - size / 2, size, size);
    // Terminator: night falls away from the star.
    const lightAngle = Math.atan2(0 - site.y, 0 - site.x);
    ctx.save();
    ctx.beginPath();
    ctx.arc(toX(site.x), toY(site.y), site.r * zoom, 0, Math.PI * 2);
    ctx.clip();
    const grad = ctx.createLinearGradient(
      toX(site.x) + Math.cos(lightAngle) * site.r * zoom,
      toY(site.y) + Math.sin(lightAngle) * site.r * zoom,
      toX(site.x) - Math.cos(lightAngle) * site.r * zoom,
      toY(site.y) - Math.sin(lightAngle) * site.r * zoom,
    );
    grad.addColorStop(0, 'rgba(4, 6, 20, 0)');
    grad.addColorStop(0.55, 'rgba(4, 6, 20, 0.08)');
    grad.addColorStop(1, 'rgba(4, 6, 20, 0.55)');
    ctx.fillStyle = grad;
    ctx.fillRect(toX(site.x) - site.r * zoom, toY(site.y) - site.r * zoom, site.r * 2 * zoom, site.r * 2 * zoom);
    ctx.restore();
    if (site.ringed) {
      ctx.save();
      ctx.translate(toX(site.x), toY(site.y));
      ctx.rotate(-0.32);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.lineWidth = 10 * zoom;
      ctx.beginPath();
      ctx.ellipse(0, 0, site.r * 1.85 * zoom, site.r * 0.5 * zoom, 0, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(253, 230, 138, 0.75)';
      ctx.lineWidth = 5 * zoom;
      ctx.beginPath();
      ctx.ellipse(0, 0, site.r * 1.7 * zoom, site.r * 0.46 * zoom, 0, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      ctx.restore();
    }
    // Survey ring around an unsurveyed site.
    if (!site.surveyed) {
      ctx.save();
      ctx.strokeStyle = state.scanTarget === site ? '#5eead4' : 'rgba(94, 234, 212, 0.4)';
      ctx.setLineDash([8, 7]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(toX(site.x), toY(site.y), (site.r + SURVEY.extraRange) * zoom, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Label a planet only while its centre is on screen: a site far off frame
    // would leave its name floating in empty space (or over the minimap).
    const px = toX(site.x);
    const py = toY(site.y);
    const onScreen = px > -site.r * zoom && px < w + site.r * zoom && py > -site.r * zoom && py < h + site.r * zoom;
    if (!onScreen) continue;
    ctx.fillStyle = site.surveyed ? '#34d399' : PALETTE.text;
    ctx.font = `700 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const label = site.surveyed ? `✓ ${site.name} — SURVEYED` : `${site.name} · ${site.kind}`;
    // Keep the label clear of the objective banner: when the planet sits low in
    // the frame, label it from above instead of below. Keep it clear of the
    // discovery log too: never let the text run underneath that panel.
    const belowY = toY(site.y) + site.r * zoom + 10;
    const above = belowY + 30 > h - 60;
    const labelX = Math.max(
      ctx.measureText(label).width / 2 + 8,
      Math.min(toX(site.x), w - 340 - ctx.measureText(label).width / 2),
    );
    if (above) {
      ctx.textBaseline = 'bottom';
      ctx.fillText(label, labelX, toY(site.y) - site.r * zoom - 28);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `500 12px ${FONT}`;
      ctx.fillText(site.surveyed ? `+${site.amount} ${site.resource}` : `${site.resource} here`, labelX, toY(site.y) - site.r * zoom - 10);
    } else {
      ctx.fillText(label, labelX, belowY);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `500 12px ${FONT}`;
      ctx.fillText(site.surveyed ? `+${site.amount} ${site.resource}` : `${site.resource} here`, labelX, belowY + 18);
    }
  }

  // Home Station and fuel depots.
  drawStation(ctx, toX(state.home.x), toY(state.home.y), state.home.r * zoom, state.home.name, visualTime);
  for (const depot of state.depots) drawDepot(ctx, toX(depot.x), toY(depot.y), depot.r * zoom, depot.name);

  // Asteroids: irregular shaded polygons.
  for (const rock of state.asteroids) {
    const rx = toX(rock.x);
    const ry = toY(rock.y);
    if (rx < -60 || rx > w + 60 || ry < -60 || ry > h + 60) continue;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(rock.rot);
    ctx.beginPath();
    for (let i = 0; i < rock.verts.length; i += 1) {
      const a = (i / rock.verts.length) * Math.PI * 2;
      const rr = rock.r * rock.verts[i] * zoom;
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = '#57534e';
    ctx.fill();
    ctx.strokeStyle = '#a8a29e';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  // Nav target: dashed course line and the predicted drift path.
  const ship = state.ship;
  if (state.navTarget) {
    ctx.save();
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.85)';
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(toX(ship.x), toY(ship.y));
    ctx.lineTo(toX(state.navTarget.x), toY(state.navTarget.y));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(toX(state.navTarget.x), toY(state.navTarget.y), 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(toX(state.navTarget.x), toY(state.navTarget.y) - 18);
    ctx.lineTo(toX(state.navTarget.x), toY(state.navTarget.y) + 18);
    ctx.moveTo(toX(state.navTarget.x) - 18, toY(state.navTarget.y));
    ctx.lineTo(toX(state.navTarget.x) + 18, toY(state.navTarget.y));
    ctx.stroke();
    ctx.restore();
  }
  // Predicted drift: where the ship's velocity and gravity carry it next.
  {
    let px = ship.x;
    let py = ship.y;
    let pvx = ship.vx;
    let pvy = ship.vy;
    ctx.save();
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.35)';
    ctx.setLineDash([3, 7]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(toX(px), toY(py));
    for (let i = 0; i < 40; i += 1) {
      const g = gravityAt(px, py, state.star, state.sites);
      pvx += g.ax * 0.12;
      pvy += g.ay * 0.12;
      px += pvx * 0.12;
      py += pvy * 0.12;
      ctx.lineTo(toX(px), toY(py));
    }
    ctx.stroke();
    ctx.restore();
  }

  // Particles.
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(toX(p.x), toY(p.y), p.size * zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The ship, drawn larger than its collision circle so it reads at a glance.
  ctx.save();
  ctx.translate(toX(ship.x), toY(ship.y));
  ctx.scale(zoom * 1.5, zoom * 1.5);
  ctx.translate(-ship.x, -ship.y);
  drawShip(ctx, ship, visualTime);
  ctx.restore();

  // Scan pulse rings while a survey runs.
  if (state.scanTarget) {
    const target = state.scanTarget;
    const pulse = (visualTime * 90) % 120;
    ctx.save();
    ctx.strokeStyle = `rgba(94, 234, 212, ${0.7 - pulse / 170})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(toX(target.x), toY(target.y), (target.r + pulse) * zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = PALETTE.bright;
    ctx.font = `700 16px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`SCANNING ${target.name} — ${Math.floor(state.scanProgress * 100)}%`, toX(ship.x), toY(ship.y) - 34);
  }

  // HUD: top bar, discovery log, minimap, objective.
  drawHud(ctx, state, w);
  drawLog(ctx, state, w);
  drawMinimap(ctx, state, w, h);
  drawObjective(ctx, state, w, h);

  // Solar flare banner.
  if (state.flarePhase === 'warn' || state.flarePhase === 'flare') {
    const warn = state.flarePhase === 'warn';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 17px ${FONT}`;
    const text = warn ? 'SOLAR FLARE WARNING — KEEP CLEAR OF HELIOS PRIME' : 'SOLAR FLARE — RADIATION NEAR THE STAR';
    const tw = ctx.measureText(text).width + 36;
    ctx.fillStyle = warn ? 'rgba(120, 53, 15, 0.85)' : 'rgba(136, 19, 55, 0.9)';
    ctx.strokeStyle = PALETTE.danger;
    ctx.beginPath();
    ctx.roundRect((w - tw) / 2, 76, tw, 32, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff1f2';
    ctx.fillText(text, w / 2, 92);
  }

  // Screen overlays.
  if (chartOpen && screen === SCREEN_PLAY) drawBigChart(ctx, state, w, h);
  if (screen === SCREEN_TITLE) drawTitle(ctx, state, w, h);
  else if (screen === SCREEN_PAUSE) drawCenterCard(ctx, w, h, 'PAUSED', 'Press P to resume the expedition');
  else if (screen === SCREEN_VICTORY) drawVictory(ctx, state, w, h);
  else if (screen === SCREEN_OVER) drawGameOver(ctx, state, w, h);
}

/** The large star chart (M key): the whole sector, labelled, over the game. */
function drawBigChart(ctx, state, w, h) {
  const cw = 760;
  const ch = 560;
  const x = (w - cw) / 2;
  const y = (h - ch) / 2;
  ctx.fillStyle = 'rgba(4, 8, 22, 0.92)';
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, cw, ch, 10);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.bright;
  ctx.font = `700 18px ${FONT}`;
  ctx.fillText('STAR CHART — HELIOS SECTOR', x + 20, y + 26);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText('M to close', x + cw - 90, y + 26);
  const px = (wx) => x + 30 + ((wx + 2400) / 4800) * (cw - 60);
  const py = (wy) => y + 50 + ((wy + 1800) / 3600) * (ch - 70);
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(px(0), py(0), 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 12px ${FONT}`;
  ctx.fillText('HELIOS PRIME', px(0) + 14, py(0));
  for (const site of state.sites) {
    ctx.fillStyle = site.surveyed ? '#34d399' : site.glow;
    ctx.beginPath();
    ctx.arc(px(site.x), py(site.y), 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(`${site.name}${site.surveyed ? '  ✓' : ''}`, px(site.x) + 12, py(site.y) - 4);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `500 12px ${FONT}`;
    ctx.fillText(site.kind, px(site.x) + 12, py(site.y) + 12);
  }
  ctx.fillStyle = PALETTE.amber;
  for (const depot of state.depots) ctx.fillRect(px(depot.x) - 5, py(depot.y) - 5, 10, 10);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px(state.home.x), py(state.home.y), 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText('HOME STATION', px(state.home.x) + 12, py(state.home.y));
  const ship = state.ship;
  ctx.save();
  ctx.translate(px(ship.x), py(ship.y));
  ctx.rotate(ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-8, 7);
  ctx.lineTo(-8, -7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTitle(ctx, state, w, h) {
  ctx.fillStyle = 'rgba(4, 7, 20, 0.62)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.bright;
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText('M A K E . F U N   ·   A   S P A C E   E X P L O R A T I O N   G A M E', w / 2, h * 0.14);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 66px ${FONT}`;
  ctx.fillText('STARFALL', w / 2, h * 0.24);
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `800 66px ${FONT}`;
  ctx.fillText('EXPEDITION', w / 2, h * 0.24 + 66);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 19px ${FONT}`;
  ctx.fillText('Pilot the survey ship SS Aether across the Helios sector.', w / 2, h * 0.24 + 118);
  ctx.fillText('Survey all six sites — then bring her home.', w / 2, h * 0.24 + 144);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 16px ${FONT}`;
  const lines = [
    'WASD / arrows — thrust    ·    SPACE — brake    ·    E — survey a site',
    'Click a planet to set a course    ·    M — star chart    ·    P — pause',
    'Fuel burns with every thrust — refuel at depots and Home Station.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, w / 2, h * 0.56 + i * 26));
  // Always shown, never blinking: a screenshot must never catch it switched off.
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText('—  PRESS ENTER TO LAUNCH  —', w / 2, h * 0.8);
}

function drawCenterCard(ctx, w, h, title, subtitle) {
  ctx.fillStyle = 'rgba(4, 7, 20, 0.6)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 54px ${FONT}`;
  ctx.fillText(title, w / 2, h / 2 - 24);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 19px ${FONT}`;
  ctx.fillText(subtitle, w / 2, h / 2 + 26);
}

function drawVictory(ctx, state, w, h) {
  ctx.fillStyle = 'rgba(4, 20, 14, 0.66)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#34d399';
  ctx.font = `800 56px ${FONT}`;
  ctx.fillText('SURVEY COMPLETE', w / 2, h * 0.3);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `500 20px ${FONT}`;
  ctx.fillText('All six sites surveyed — the SS Aether is home.', w / 2, h * 0.3 + 48);
  const rows = [
    `Mission time  ${formatTime(state.time)}`,
    `Hull  ${Math.ceil(state.ship.hull)}%   ·   Fuel  ${Math.ceil(state.ship.fuel)}`,
    `Credits earned  ${state.credits} cr`,
    `Cargo  ·  He3 ${state.cargo.helium3}  ·  Ti ${state.cargo.titanium}  ·  Xe ${state.cargo.xenocrystals}  ·  Data ${state.cargo.data}`,
  ];
  ctx.font = `600 18px ${FONT}`;
  rows.forEach((row, i) => ctx.fillText(row, w / 2, h * 0.46 + i * 32));
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `800 21px ${FONT}`;
  ctx.fillText('—  PRESS ENTER TO FLY AGAIN  —', w / 2, h * 0.72);
}

function drawGameOver(ctx, state, w, h) {
  ctx.fillStyle = 'rgba(20, 4, 10, 0.68)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.danger;
  ctx.font = `800 56px ${FONT}`;
  ctx.fillText('EXPEDITION LOST', w / 2, h * 0.3);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `500 19px ${FONT}`;
  const lines = wrapText(ctx, state.loseReason || 'The expedition ended.', w * 0.6);
  lines.forEach((line, i) => ctx.fillText(line, w / 2, h * 0.3 + 46 + i * 26));
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 17px ${FONT}`;
  ctx.fillText(`${surveyedCount(state)}/6 sites surveyed  ·  ${state.credits} credits earned`, w / 2, h * 0.3 + 46 + lines.length * 26 + 18);
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `800 21px ${FONT}`;
  ctx.fillText('—  PRESS ENTER TO TRY AGAIN  —', w / 2, h * 0.72);
}
