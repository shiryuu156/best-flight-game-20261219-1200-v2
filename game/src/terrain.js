// The valley, the ring course and the runway. heightAt(x, z) is a pure
// function of position, so the world is identical on every run; only the
// ring altitudes jitter with the seed, and the path itself never moves, so
// the course is always flyable.

import { RING, RUNWAY } from './config.js';

/** The centre line the rings follow: a gentle S-curve down the valley. */
export function pathX(z) {
  return 120 * Math.sin(z * 0.0011) + 60 * Math.sin(z * 0.0023 + 1.3);
}

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** The runway's start z, fixed by the course layout. */
export const RUNWAY_Z = RING.firstZ + (RING.count - 1) * RING.spacing + 460;

/** Height of the ground in metres at world (x, z). */
export function heightAt(x, z) {
  // Rolling valley floor.
  let h =
    18 * Math.sin(x * 0.004 + 1.7) * Math.cos(z * 0.003 + 0.6) +
    10 * Math.sin(x * 0.011 + z * 0.007) +
    6 * Math.sin(x * 0.021 - z * 0.013);
  // Mountains rising on both flanks, far from the valley.
  const flank = smoothstep(420, 950, Math.abs(x));
  h += flank * (70 + 45 * Math.sin(x * 0.006 + 2.0) * Math.cos(z * 0.004));
  // Flatten the valley floor near the course so the rings stay well clear,
  // and lift it a little so the valley reads as grass, never water.
  const nearPath = 1 - smoothstep(90, 260, Math.abs(x - pathX(z)));
  h = h * (1 - 0.68 * nearPath) + 2.5 * nearPath;
  if (nearPath > 0.3) h = Math.max(h, 3.5);
  // Flatten the runway strip itself to a level field (3 m: above the
  // water line, so the field reads as grass, never a lake).
  const runwayX = pathX(RUNWAY_Z);
  const nearRunway =
    (1 - smoothstep(30, 90, Math.abs(x - runwayX))) *
    smoothstep(RUNWAY_Z - 80, RUNWAY_Z - 20, z) *
    (1 - smoothstep(RUNWAY_Z + RUNWAY.length + 20, RUNWAY_Z + RUNWAY.length + 80, z));
  h = h * (1 - nearRunway) + 3.0 * nearRunway;
  return h;
}

/** Build the course for a seed: rings, then the runway at the end. */
export function buildCourse(seed) {
  // The seed only jitters ring altitudes; the path itself is fixed.
  let s = seed >>> 0;
  const rnd = () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rings = [];
  for (let i = 0; i < RING.count; i++) {
    const z = RING.firstZ + i * RING.spacing;
    const alt = 62 + 38 * Math.sin(i * 1.1 + 0.5) + rnd() * 8;
    rings.push({ x: pathX(z), z, alt, radius: RING.radius, hit: false });
  }
  const runway = {
    x: pathX(RUNWAY_Z),
    z: RUNWAY_Z,
    width: RUNWAY.width,
    length: RUNWAY.length,
  };
  return { rings, runway };
}

/** True when (x, z) is over the runway strip. */
export function onRunway(x, z, runway) {
  return (
    Math.abs(x - runway.x) < runway.width / 2 &&
    z >= runway.z &&
    z <= runway.z + runway.length
  );
}
