// Staged scenes for screenshots: each one sets the world to a fixed,
// deterministic state and paints it, so the screenshots are real renders
// of the game's own code. ?shot=flight|title|runway|complete (&seed=N).

import { pathX } from './terrain.js';

export function stageShot(name, world) {
  const { state } = world;
  // reset() replaces state.plane, so capture the plane after the reset.
  world.reset();
  const p = state.plane;

  if (name === 'flight') {
    // Mid-course, closing on ring 3 with the valley and mountains ahead.
    const ring = state.course.rings[2];
    p.z = ring.z - 130;
    p.x = ring.x - 18;
    p.alt = ring.alt + 4;
    p.heading = Math.atan2(ring.x - p.x, ring.z - p.z);
    p.speed = 96;
    p.bank = 0.12;
    state.throttle = 0.8;
    state.time = 42.3;
    state.ringsHit = 2;
    state.score = 200;
    state.course.rings[0].hit = true;
    state.course.rings[1].hit = true;
    state.message = 'Ring 3/8 — +100';
    state.messageUntil = state.time + 1.6;
    state.mode = 'play';
  } else if (name === 'title') {
    state.mode = 'title';
    p.z = 700;
    p.x = pathX(700);
    p.alt = 100;
    p.heading = 0;
    state.time = 0;
  } else if (name === 'runway') {
    // Final approach: all rings done, runway ahead, low and slow.
    for (const ring of state.course.rings) ring.hit = true;
    state.ringsHit = 8;
    state.score = 800;
    const rw = state.course.runway;
    p.z = rw.z - 170;
    p.x = rw.x - 4;
    p.alt = 18;
    p.heading = 0;
    p.speed = 64;
    p.bank = -0.05;
    state.throttle = 0.42;
    state.time = 118.6;
    state.message = 'Final approach — line up with the runway';
    state.messageUntil = state.time + 4;
    state.mode = 'play';
  } else if (name === 'complete') {
    // Wheels stopped on the runway after a clean delivery.
    for (const ring of state.course.rings) ring.hit = true;
    state.ringsHit = 8;
    state.score = 1145;
    state.time = 121.4;
    const rw = state.course.runway;
    p.z = rw.z + 120;
    p.x = rw.x;
    p.alt = 3.2;
    p.speed = 0;
    p.heading = 0;
    state.landing = { speed: 0, timeBonus: 145, total: 1145 };
    state.mode = 'complete';
  } else {
    throw new Error(`unknown shot: ${name}`);
  }
}
