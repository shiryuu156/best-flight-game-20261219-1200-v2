// All canvas drawing: sky, pseudo-3D terrain, rings, runway, the jet, HUD
// and the title / pause / crash / complete screens. The game renders in a
// fixed 1280x720 logical space, scaled to the window by main.js.

import { FIELD, PALETTE, FONT } from './config.js';
import { heightAt, pathX } from './terrain.js';
import { createRandom } from './random.js';

const W = FIELD.width;
const H = FIELD.height;

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_CRASH = 'crash';
export const SCREEN_COMPLETE = 'complete';
export const SCREEN_ROLLOUT = 'rollout';

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mixColor(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

function rgb(c) {
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function hexToRgb(h) {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

const SKY_TOP = hexToRgb(PALETTE.skyTop);
const SKY_MID = hexToRgb(PALETTE.skyMid);
const HORIZON = hexToRgb(PALETTE.horizon);
const T_LOW = hexToRgb(PALETTE.terrainLow);
const T_MID = hexToRgb(PALETTE.terrainMid);
const T_HIGH = hexToRgb(PALETTE.terrainHigh);
const T_ROCK = hexToRgb(PALETTE.terrainRock);
const T_SNOW = hexToRgb(PALETTE.terrainSnow);
const WATER = hexToRgb(PALETTE.water);

function terrainColor(h, fwd, shade) {
  let base;
  if (h < 0.5) base = WATER;
  else if (h < 22) base = mixColor(T_LOW, T_MID, h / 22);
  else if (h < 55) base = mixColor(T_MID, T_HIGH, (h - 22) / 33);
  else if (h < 95) base = mixColor(T_HIGH, T_ROCK, (h - 55) / 40);
  else base = mixColor(T_ROCK, T_SNOW, clamp((h - 95) / 40, 0, 1));
  const fog = clamp(fwd / 1150, 0, 0.85);
  const fogged = mixColor(base, HORIZON, fog);
  return rgb([fogged[0] * shade, fogged[1] * shade, fogged[2] * shade].map(Math.round));
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const clouds = [];
  {
    const rnd = createRandom(20261219);
    for (let i = 0; i < 26; i++) {
      clouds.push({
        x: rnd.range(-900, 900),
        z: rnd.range(0, 4200),
        y: rnd.range(170, 300),
        s: rnd.range(40, 110),
      });
    }
  }

  function panel(x, y, w, h, r = 10) {
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }

  function text(str, x, y, size, color, align = 'left', weight = 600) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function fmtTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function draw(state, screen, best) {
    const p = state.plane;
    const mode = state.mode;
    ctx.clearRect(0, 0, W, H);

    // ---- camera ----
    const h = p.heading;
    const sinH = Math.sin(h);
    const cosH = Math.cos(h);
    const camX = p.x - sinH * 16;
    const camZ = p.z - cosH * 16;
    const camY = p.alt + 5;
    const focal = H * 0.9;
    const cx = W / 2;
    const horizonY = H * 0.46 + p.pitch * 300;
    const roll = -state.camBank * 0.55;

    // Project a world point to screen space (logical 1280x720), or null.
    function project(wx, wy, wz) {
      const dx = wx - camX;
      const dy = wy - camY;
      const dz = wz - camZ;
      const fwd = dx * sinH + dz * cosH;
      if (fwd < 2.5) return null;
      const lat = dx * cosH - dz * sinH;
      let sx = cx + (lat / fwd) * focal;
      let sy = horizonY - (dy / fwd) * focal;
      if (roll !== 0) {
        const rx = sx - cx;
        const ry = sy - horizonY;
        const c = Math.cos(roll);
        const s = Math.sin(roll);
        sx = cx + rx * c - ry * s;
        sy = horizonY + rx * s + ry * c;
      }
      return { x: sx, y: sy, fwd };
    }

    // ---- sky ----
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 40);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.62, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.horizon);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizonY + 40);
    // Base ground colour below the horizon so the far left/right edges never
    // show the page behind the canvas where the terrain strips run out.
    const groundBase = ctx.createLinearGradient(0, horizonY, 0, H);
    groundBase.addColorStop(0, PALETTE.horizon);
    groundBase.addColorStop(0.25, '#9aa578');
    groundBase.addColorStop(1, '#5d7046');
    ctx.fillStyle = groundBase;
    ctx.fillRect(0, horizonY, W, H - horizonY);
    // Sun with glow.
    const sunX = W * 0.8;
    const sunY = H * 0.14;
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
    glow.addColorStop(0, 'rgba(255, 243, 196, 0.95)');
    glow.addColorStop(0.25, 'rgba(255, 220, 130, 0.55)');
    glow.addColorStop(1, 'rgba(255, 220, 130, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
    ctx.fill();

    // ---- terrain: horizontal strips, far to near ----
    const rows = [];
    let fwd = 8;
    for (let i = 0; i < 30; i++) {
      rows.push(fwd);
      fwd *= 1.19;
    }
    const samples = [];
    for (let r = rows.length - 1; r >= 0; r--) {
      const f = rows[r];
      const strip = [];
      for (let lat = -320; lat <= 320; lat += 26) {
        const wx = camX + sinH * f + cosH * lat;
        const wz = camZ + cosH * f - sinH * lat;
        const wy = heightAt(wx, wz);
        strip.push({ lat, wy, wx, wz, pt: project(wx, wy, wz) });
      }
      samples[r] = strip;
      if (r + 1 >= rows.length) continue;
      const far = samples[r + 1];
      if (!far) continue;
      for (let i = 0; i < strip.length - 1; i++) {
        const a = strip[i];
        const b = strip[i + 1];
        const c = far[i + 1];
        const d = far[i];
        if (!a.pt || !b.pt || !c.pt || !d.pt) continue;
        const avgH = (a.wy + b.wy + c.wy + d.wy) / 4;
        // Gentle, low-frequency shading by world position: adjacent quads
        // must stay close in colour or the ground reads as a quilt.
        const midX = (a.wx + b.wx + c.wx + d.wx) / 4;
        const midZ = (a.wz + b.wz + c.wz + d.wz) / 4;
        const shade = 0.95 + 0.05 * Math.sin(midX * 0.02 + midZ * 0.013);
        ctx.fillStyle = terrainColor(avgH, f, shade);
        ctx.beginPath();
        ctx.moveTo(a.pt.x, a.pt.y);
        ctx.lineTo(b.pt.x, b.pt.y);
        ctx.lineTo(c.pt.x, c.pt.y);
        ctx.lineTo(d.pt.x, d.pt.y);
        ctx.closePath();
        ctx.fill();
      }
    }

    // ---- clouds (above the terrain) ----
    for (const c of clouds) {
      const pt = project(c.x, c.y, c.z);
      if (!pt || pt.y > horizonY + 10) continue;
      const s = (c.s / pt.fwd) * focal;
      if (s < 4) continue;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, s, s * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(pt.x - s * 0.5, pt.y + s * 0.06, s * 0.6, s * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(pt.x + s * 0.55, pt.y + s * 0.05, s * 0.55, s * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    drawRunway(project, state);
    drawRings(project, state);

    // ---- speed streaks ----
    if (mode === 'play' && p.speed > 98) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      const rnd = createRandom(Math.floor(state.animTime * 24) + 7);
      for (let i = 0; i < 12; i++) {
        const edge = rnd.next() < 0.5 ? 0 : 1;
        const x = edge === 0 ? rnd.range(0, 90) : rnd.range(W - 90, W);
        const y = rnd.range(120, H - 60);
        const len = rnd.range(30, 90);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (edge === 0 ? -len : len) * 0.3, y + len);
        ctx.stroke();
      }
    }

    drawPlane(state, screen);
    if (screen !== SCREEN_TITLE) drawHud(state, screen, best, project);
    drawScreens(state, screen, best);
  }

  function drawRunway(project, state) {
    const rw = state.course.runway;
    const hw = rw.width / 2;
    const y = 3.2;
    // Once the rings are done, a gold beacon beam marks the threshold so
    // the runway can be found from far out.
    if (state.course.rings.every((r) => r.hit)) {
      const base = project(rw.x, y, rw.z);
      const top = project(rw.x, 90, rw.z);
      if (base && top) {
        const grad = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
        grad.addColorStop(0, 'rgba(255, 211, 77, 0.4)');
        grad.addColorStop(1, 'rgba(255, 211, 77, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(base.x - 10, base.y);
        ctx.lineTo(base.x + 10, base.y);
        ctx.lineTo(top.x + 2, top.y);
        ctx.lineTo(top.x - 2, top.y);
        ctx.closePath();
        ctx.fill();
      }
    }
    const corners = [
      project(rw.x - hw, y, rw.z),
      project(rw.x + hw, y, rw.z),
      project(rw.x + hw, y, rw.z + rw.length),
      project(rw.x - hw, y, rw.z + rw.length),
    ];
    if (corners.some((c) => !c)) return;
    ctx.fillStyle = PALETTE.runway;
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (const c of corners.slice(1)) ctx.lineTo(c.x, c.y);
    ctx.closePath();
    ctx.fill();
    // Centreline dashes.
    ctx.fillStyle = PALETTE.runwayLine;
    for (let i = 0; i < 7; i++) {
      const z0 = rw.z + 18 + i * 42;
      const a = project(rw.x - 1.1, y + 0.1, z0);
      const b = project(rw.x + 1.1, y + 0.1, z0);
      const c = project(rw.x + 1.1, y + 0.1, z0 + 20);
      const d = project(rw.x - 1.1, y + 0.1, z0 + 20);
      if (!a || !b || !c || !d) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fill();
    }
    // Threshold chevrons at the near end.
    ctx.fillStyle = 'rgba(242,242,232,0.9)';
    for (let i = -1; i <= 1; i++) {
      const z0 = rw.z + 6;
      const a = project(rw.x + i * 7 - 3, y + 0.1, z0);
      const b = project(rw.x + i * 7 + 3, y + 0.1, z0);
      const c = project(rw.x + i * 7, y + 0.1, z0 + 12);
      if (!a || !b || !c) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.closePath();
      ctx.fill();
    }
    // Edge lights.
    for (let i = 0; i <= 8; i++) {
      for (const side of [-1, 1]) {
        const pt = project(rw.x + side * hw, y + 0.4, rw.z + (i * rw.length) / 8);
        if (!pt) continue;
        const r = clamp(90 / pt.fwd, 1, 5);
        ctx.fillStyle = '#ffb347';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawRings(project, state) {
    const p = state.plane;
    state.course.rings.forEach((ring, i) => {
      if (ring.hit) return;
      const dx = ring.x - p.x;
      const dz = ring.z - p.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist > 950 || ring.z < p.z - 40) return;
      const isNext = state.course.rings.findIndex((r) => !r.hit) === i;
      const center = project(ring.x, ring.alt, ring.z);
      const right = project(ring.x + ring.radius, ring.alt, ring.z);
      const top = project(ring.x, ring.alt + ring.radius, ring.z);
      if (!center || !right || !top) return;
      const rx = Math.abs(right.x - center.x);
      const ry = Math.abs(top.y - center.y);
      if (rx < 2 || ry < 2) return;
      // Light beam down to the ground so the ring reads in depth.
      const ground = project(ring.x, heightAt(ring.x, ring.z) + 1, ring.z);
      if (ground) {
        const grad = ctx.createLinearGradient(center.x, center.y, ground.x, ground.y);
        grad.addColorStop(0, isNext ? 'rgba(255,211,77,0.30)' : 'rgba(87,230,255,0.16)');
        grad.addColorStop(1, 'rgba(255,211,77,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(center.x - rx * 0.12, center.y);
        ctx.lineTo(center.x + rx * 0.12, center.y);
        ctx.lineTo(ground.x + 4, ground.y);
        ctx.lineTo(ground.x - 4, ground.y);
        ctx.closePath();
        ctx.fill();
      }
      const color = isNext ? PALETTE.ringNext : PALETTE.ringLater;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = isNext ? 22 : 10;
      ctx.lineWidth = isNext ? 7 : 4;
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, rx * 0.82, ry * 0.82, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      if (isNext) {
        text(`RING ${i + 1}`, center.x, center.y - ry - 16, 15, color, 'center', 700);
        text(`${Math.round(dist)} m`, center.x, center.y - ry + 34, 13, 'rgba(255,255,255,0.85)', 'center', 600);
      }
    });
  }

  function drawPlane(state, screen) {
    const p = state.plane;
    const px = W / 2;
    const py = H * 0.66;
    const bank = screen === SCREEN_TITLE ? 0 : p.bank;
    const throttle = state.throttle;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-bank * 0.9);
    // Engine glow.
    const glowR = 14 + throttle * 22 + Math.sin(state.time * 31) * 2;
    const glow = ctx.createRadialGradient(0, 34, 2, 0, 34, glowR);
    glow.addColorStop(0, 'rgba(255, 170, 60, 0.9)');
    glow.addColorStop(0.5, 'rgba(255, 110, 40, 0.45)');
    glow.addColorStop(1, 'rgba(255, 110, 40, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 34, glowR, 0, Math.PI * 2);
    ctx.fill();
    // Main wings (swept back, seen from behind-above).
    ctx.fillStyle = PALETTE.planeTrim;
    ctx.beginPath();
    ctx.moveTo(-14, -6);
    ctx.lineTo(-118, 26);
    ctx.lineTo(-112, 44);
    ctx.lineTo(-12, 26);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(14, -6);
    ctx.lineTo(118, 26);
    ctx.lineTo(112, 44);
    ctx.lineTo(12, 26);
    ctx.closePath();
    ctx.fill();
    // Wingtip nav lights (blink).
    if (Math.floor(state.animTime * 2) % 2 === 0) {
      ctx.fillStyle = '#ff4d4d';
      ctx.beginPath();
      ctx.arc(-114, 34, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4dff7a';
      ctx.beginPath();
      ctx.arc(114, 34, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Tailplane.
    ctx.fillStyle = PALETTE.planeTrim;
    ctx.beginPath();
    ctx.moveTo(-10, 34);
    ctx.lineTo(-46, 52);
    ctx.lineTo(-42, 60);
    ctx.lineTo(-8, 48);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(10, 34);
    ctx.lineTo(46, 52);
    ctx.lineTo(42, 60);
    ctx.lineTo(8, 48);
    ctx.closePath();
    ctx.fill();
    // Fuselage.
    const body = ctx.createLinearGradient(-16, 0, 16, 0);
    body.addColorStop(0, '#9fb2c8');
    body.addColorStop(0.5, PALETTE.planeBody);
    body.addColorStop(1, '#8ba0b8');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -78);
    ctx.quadraticCurveTo(13, -52, 15, -18);
    ctx.quadraticCurveTo(16, 22, 11, 52);
    ctx.quadraticCurveTo(0, 60, -11, 52);
    ctx.quadraticCurveTo(-16, 22, -15, -18);
    ctx.quadraticCurveTo(-13, -52, 0, -78);
    ctx.closePath();
    ctx.fill();
    // Red cheatline + tail flash.
    ctx.fillStyle = PALETTE.planeAccent;
    ctx.beginPath();
    ctx.moveTo(-14, 8);
    ctx.lineTo(14, 8);
    ctx.lineTo(12, 16);
    ctx.lineTo(-12, 16);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-11, 40);
    ctx.lineTo(11, 40);
    ctx.lineTo(10, 52);
    ctx.lineTo(-10, 52);
    ctx.closePath();
    ctx.fill();
    // Vertical stabilizer.
    ctx.fillStyle = PALETTE.planeAccent;
    ctx.beginPath();
    ctx.moveTo(-4, 34);
    ctx.lineTo(0, -2);
    ctx.lineTo(6, 34);
    ctx.lineTo(0, 44);
    ctx.closePath();
    ctx.fill();
    // Canopy.
    const canopy = ctx.createLinearGradient(0, -72, 0, -34);
    canopy.addColorStop(0, '#bfe6ff');
    canopy.addColorStop(1, '#2c5f8f');
    ctx.fillStyle = canopy;
    ctx.beginPath();
    ctx.ellipse(0, -52, 7.5, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawHud(state, screen, best, project) {
    const p = state.plane;
    const knots = Math.round(p.speed * 1.944);
    const altFt = Math.round(p.alt * 3.281);
    const vsFpm = Math.round(p.vspeed * 196.85);
    const hdg = Math.round((((p.heading * 180) / Math.PI) % 360 + 360) % 360);

    // Left panel: flight instruments.
    panel(16, 14, 250, 92);
    text(`ALT  ${altFt.toLocaleString('en-US')} ft`, 30, 36, 20, PALETTE.hud, 'left', 700);
    text(`SPD  ${knots} kt`, 30, 62, 20, PALETTE.hud, 'left', 700);
    text(
      `VS  ${vsFpm >= 0 ? '+' : ''}${vsFpm} fpm   HDG ${String(hdg).padStart(3, '0')}°`,
      30,
      88,
      15,
      PALETTE.hudDim,
      'left',
      600,
    );

    // Compass strip, top centre.
    const compassW = 360;
    const compassX = W / 2 - compassW / 2;
    panel(compassX, 14, compassW, 46);
    ctx.save();
    ctx.beginPath();
    ctx.rect(compassX, 14, compassW, 46);
    ctx.clip();
    const pxPerDeg = compassW / 120;
    for (let d = -60; d <= 60; d += 5) {
      const x = W / 2 + d * pxPerDeg;
      const major = d % 15 === 0;
      ctx.strokeStyle = major ? PALETTE.hud : 'rgba(238,244,255,0.4)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, 22);
      ctx.lineTo(x, major ? 38 : 32);
      ctx.stroke();
    }
    // Cardinal labels, placed by their offset from the heading so they
    // always land on the strip whatever the heading is.
    for (const deg of [0, 45, 90, 135, 180, 225, 270, 315]) {
      const offset = ((deg - hdg + 540) % 360) - 180;
      if (Math.abs(offset) > 58) continue;
      const label = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[deg];
      text(label, W / 2 + offset * pxPerDeg, 50, 12, PALETTE.hud, 'center', 700);
    }
    ctx.restore();
    ctx.fillStyle = PALETTE.ringNext;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 7, 14);
    ctx.lineTo(W / 2 + 7, 14);
    ctx.lineTo(W / 2, 26);
    ctx.closePath();
    ctx.fill();

    // Right panel: mission.
    panel(W - 266, 14, 250, 92);
    text(`SCORE  ${state.score}`, W - 252, 36, 20, PALETTE.hud, 'left', 700);
    text(`RINGS  ${state.ringsHit}/${state.course.rings.length}`, W - 252, 62, 16, PALETTE.hudDim, 'left', 600);
    text(`TIME  ${fmtTime(state.time)}`, W - 128, 62, 16, PALETTE.hudDim, 'left', 600);
    // Fuel bar.
    const fuelW = 222;
    const fuelX = W - 252;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.roundRect(fuelX, 82, fuelW, 10, 5);
    ctx.fill();
    ctx.fillStyle = state.fuel < 20 ? PALETTE.warning : PALETTE.good;
    ctx.beginPath();
    ctx.roundRect(fuelX, 82, fuelW * (state.fuel / 100), 10, 5);
    ctx.fill();

    // Throttle bar, left edge.
    panel(16, H - 190, 26, 150);
    const thH = 130 * state.throttle;
    ctx.fillStyle = '#57e6ff';
    ctx.beginPath();
    ctx.roundRect(22, H - 56 - thH, 14, thH, 6);
    ctx.fill();
    text('THR', 29, H - 200, 11, PALETTE.hudDim, 'center', 700);

    drawArtificialHorizon(state);

    // Next-ring edge arrow when the ring is off-screen; once the rings are
    // done it points at the runway instead.
    const ring = state.course.rings.find((r) => !r.hit);
    const target = ring ?? {
      x: state.course.runway.x,
      alt: 10,
      z: state.course.runway.z + 120,
    };
    if (screen === SCREEN_PLAY) {
      const pt = project(target.x, target.alt, target.z);
      if (!pt || pt.x < 40 || pt.x > W - 40 || pt.y < 70 || pt.y > H - 60) {
        const ax = pt ? clamp(pt.x, 60, W - 60) : W / 2;
        const ay = pt ? clamp(pt.y, 90, H - 90) : 120;
        ctx.fillStyle = PALETTE.ringNext;
        ctx.beginPath();
        ctx.moveTo(ax, ay - 12);
        ctx.lineTo(ax + 10, ay + 8);
        ctx.lineTo(ax - 10, ay + 8);
        ctx.closePath();
        ctx.fill();
        const dist = Math.round(
          Math.hypot(target.x - p.x, target.alt - p.alt, target.z - p.z),
        );
        text(`${dist} m`, ax, ay + 26, 13, PALETTE.ringNext, 'center', 700);
      }
    }

    // Timed message, centre.
    if (state.message && state.time < state.messageUntil) {
      ctx.font = `700 24px ${FONT}`;
      const mw = ctx.measureText(state.message).width + 36;
      panel(W / 2 - mw / 2, 76, mw, 42, 21);
      text(state.message, W / 2, 98, 20, PALETTE.hud, 'center', 700);
    }

    // Controls hint during the first seconds of play.
    if (screen === SCREEN_PLAY && state.time < 9) {
      text(
        '← → bank · ↑ ↓ climb / descend · SHIFT throttle up · CTRL throttle down · drag mouse to steer · P pause',
        W / 2,
        H - 18,
        14,
        'rgba(238,244,255,0.75)',
        'center',
        600,
      );
    }
  }

  function drawArtificialHorizon(state) {
    const p = state.plane;
    const cx0 = 122;
    const cy0 = H - 84;
    const r = 52;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx0, cy0, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx0, cy0);
    ctx.rotate(-p.bank);
    ctx.translate(0, p.pitch * 120);
    ctx.fillStyle = '#7fa8d8';
    ctx.fillRect(-r - 4, -r - 4, r * 2 + 8, r + 4);
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(-r - 4, 0, r * 2 + 8, r + 4);
    ctx.fillStyle = '#f2f2e8';
    ctx.fillRect(-r - 4, -2, r * 2 + 8, 4);
    ctx.restore();
    ctx.strokeStyle = PALETTE.hud;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx0, cy0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.ringNext;
    ctx.beginPath();
    ctx.moveTo(cx0 - 12, cy0);
    ctx.lineTo(cx0 + 12, cy0);
    ctx.lineTo(cx0, cy0 + 6);
    ctx.closePath();
    ctx.fill();
    text('ATTITUDE', cx0, cy0 + r + 14, 11, PALETTE.hudDim, 'center', 700);
  }

  function drawScreens(state, screen, best) {
    if (screen === SCREEN_TITLE) {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, 'rgba(8, 14, 30, 0.25)');
      grad.addColorStop(1, 'rgba(8, 14, 30, 0.72)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      text('SKYLINE COURIER', W / 2, 168, 64, '#ffffff', 'center', 800);
      text('RING RUNNER — a courier jet time trial', W / 2, 216, 22, PALETTE.ringNext, 'center', 700);
      panel(W / 2 - 330, 260, 660, 148, 14);
      text('Fly the courier jet through all 8 rings, then land on the runway.', W / 2, 292, 18, PALETTE.hud, 'center', 600);
      text('Low, slow and gentle on the runway — or it ends in a ditch.', W / 2, 320, 18, PALETTE.hud, 'center', 600);
      text('← → bank and turn · ↑ ↓ climb and descend · SHIFT / CTRL throttle', W / 2, 356, 16, PALETTE.hudDim, 'center', 600);
      text('Mouse drag steers too · P pause · M mute · R restart', W / 2, 382, 16, PALETTE.hudDim, 'center', 600);
      if (best > 0) text(`Best score: ${best}`, W / 2, 448, 20, PALETTE.good, 'center', 700);
      const pulse = 0.65 + 0.35 * Math.sin(state.animTime * 4);
      ctx.globalAlpha = pulse;
      text('PRESS ENTER OR CLICK TO FLY', W / 2, 512, 26, '#ffffff', 'center', 800);
      ctx.globalAlpha = 1;
    } else if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(8, 14, 30, 0.6)';
      ctx.fillRect(0, 0, W, H);
      text('PAUSED', W / 2, H / 2 - 20, 52, '#ffffff', 'center', 800);
      text('Press P to resume · R to restart', W / 2, H / 2 + 34, 20, PALETTE.hudDim, 'center', 600);
    } else if (screen === SCREEN_CRASH) {
      ctx.fillStyle = 'rgba(40, 6, 6, 0.62)';
      ctx.fillRect(0, 0, W, H);
      text('CRASHED', W / 2, H / 2 - 70, 60, '#ff6b5e', 'center', 800);
      text(state.crashReason, W / 2, H / 2 - 14, 22, '#ffffff', 'center', 600);
      text(`Score ${state.score} · Rings ${state.ringsHit}/${state.course.rings.length}`, W / 2, H / 2 + 30, 20, PALETTE.hudDim, 'center', 600);
      text('Press R to fly again', W / 2, H / 2 + 78, 20, PALETTE.ringNext, 'center', 700);
    } else if (screen === SCREEN_COMPLETE) {
      ctx.fillStyle = 'rgba(6, 32, 16, 0.62)';
      ctx.fillRect(0, 0, W, H);
      const L = state.landing ?? { timeBonus: 0, total: state.score };
      text('DELIVERED!', W / 2, H / 2 - 96, 60, PALETTE.good, 'center', 800);
      text('The courier parcel is on the runway. Flawless run.', W / 2, H / 2 - 44, 22, '#ffffff', 'center', 600);
      text(`Rings ${state.ringsHit}/${state.course.rings.length} · Time ${fmtTime(state.time)}`, W / 2, H / 2 + 2, 20, PALETTE.hud, 'center', 600);
      text(`Landing bonus +${200} · Time bonus +${L.timeBonus}`, W / 2, H / 2 + 34, 20, PALETTE.hud, 'center', 600);
      text(`TOTAL SCORE  ${L.total}`, W / 2, H / 2 + 78, 28, PALETTE.ringNext, 'center', 800);
      if (best > 0) text(`Best: ${best}`, W / 2, H / 2 + 116, 18, PALETTE.hudDim, 'center', 600);
      text('Press R to fly again', W / 2, H / 2 + 158, 18, PALETTE.hud, 'center', 700);
    }
  }

  return { draw };
}
