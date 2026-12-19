// Game state and flight physics: throttle, banking turns, pitch, stall,
// rings, fuel, crash and landing. Numbers only — no drawing here.

import { PLANE, RING, RUNWAY, SCORE } from './config.js';
import { buildCourse, heightAt, onRunway } from './terrain.js';
import { createRandom } from './random.js';

export const EVENT_RING = 'ring';
export const EVENT_CRASH = 'crash';
export const EVENT_LAND = 'land';
export const EVENT_COMPLETE = 'complete';
export const EVENT_LOW_FUEL = 'lowfuel';

export function createWorld(seed) {
  const rng = createRandom(seed);
  const course = buildCourse(seed);
  const state = {
    mode: 'title', // title | play | paused | rollout | crash | complete
    seed,
    time: 0,
    score: 0,
    ringsHit: 0,
    fuel: PLANE.fuelMax,
    throttle: 0.55,
    plane: {
      x: PLANE.startX,
      z: PLANE.startZ,
      alt: PLANE.startAlt,
      heading: PLANE.startHeading,
      pitch: 0,
      bank: 0,
      speed: PLANE.startSpeed,
      vspeed: 0,
    },
    course,
    message: '',
    messageUntil: 0,
    crashReason: '',
    landing: null, // { speed, timeBonus, total } once the run is complete
    best: 0,
    lowFuelWarned: false,
    events: [],
    animTime: 0,
    camBank: 0, // chase camera eases behind the plane's bank
  };

  function showMessage(text, seconds = 2.2) {
    state.message = text;
    state.messageUntil = state.time + seconds;
  }

  function freshPlane() {
    return {
      x: PLANE.startX,
      z: PLANE.startZ,
      alt: PLANE.startAlt,
      heading: PLANE.startHeading,
      pitch: 0,
      bank: 0,
      speed: PLANE.startSpeed,
      vspeed: 0,
    };
  }

  function reset() {
    state.mode = 'play';
    state.time = 0;
    state.score = 0;
    state.ringsHit = 0;
    state.fuel = PLANE.fuelMax;
    state.throttle = 0.55;
    state.plane = freshPlane();
    for (const ring of state.course.rings) ring.hit = false;
    state.crashReason = '';
    state.landing = null;
    state.lowFuelWarned = false;
    state.events = [];
    showMessage('Fly through the rings, then land on the runway!', 3.5);
  }

  function emit(type, data) {
    state.events.push({ type, ...data });
  }

  function nextRing() {
    return state.course.rings.find((r) => !r.hit) ?? null;
  }

  function crash(reason) {
    state.mode = 'crash';
    state.crashReason = reason;
    emit(EVENT_CRASH, { reason });
  }

  function update(dt, input) {
    if (state.mode === 'title' || state.mode === 'paused') return;
    if (state.mode === 'crash' || state.mode === 'complete') {
      state.time += dt;
      return;
    }
    const p = state.plane;
    state.time += dt;

    if (state.mode === 'rollout') {
      // Rolling down the runway after touchdown.
      p.speed = Math.max(0, p.speed - RUNWAY.rolloutDecel * dt);
      p.z += Math.cos(p.heading) * p.speed * dt;
      p.x += Math.sin(p.heading) * p.speed * dt;
      p.alt = Math.max(heightAt(p.x, p.z), 0.4);
      p.bank *= 0.9;
      p.pitch *= 0.9;
      if (p.speed <= 4) {
        state.mode = 'complete';
        const timeBonus = Math.max(
          0,
          Math.round((SCORE.timeParSeconds - state.time) * SCORE.timeBonusPerSecond),
        );
        const total = state.score + RUNWAY.landingBonus + timeBonus;
        state.landing = { speed: p.speed, timeBonus, total };
        state.score = total;
        emit(EVENT_COMPLETE, { total });
      }
      return;
    }

    // --- throttle and fuel ---
    if (input.throttleUp) state.throttle = Math.min(1, state.throttle + 0.6 * dt);
    if (input.throttleDown) state.throttle = Math.max(0, state.throttle - 0.6 * dt);
    if (state.fuel <= 0) state.throttle = 0;
    state.fuel = Math.max(
      0,
      state.fuel - (PLANE.fuelBurn + PLANE.fuelBurnThrottle * state.throttle) * dt,
    );
    if (state.fuel < 20 && !state.lowFuelWarned) {
      state.lowFuelWarned = true;
      showMessage('LOW FUEL — land soon!', 3);
      emit(EVENT_LOW_FUEL, {});
    }

    // --- speed: throttle pulls toward its target, drag bleeds it off ---
    const targetSpeed = PLANE.minSpeed + state.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
    const accel = state.throttle > 0.05 ? PLANE.accel : PLANE.drag * 3;
    if (p.speed < targetSpeed) p.speed = Math.min(targetSpeed, p.speed + accel * dt);
    else p.speed = Math.max(PLANE.minSpeed, p.speed - PLANE.drag * 40 * dt);

    // --- banking and turning ---
    const bankTarget =
      (input.left ? -PLANE.bankMax : 0) + (input.right ? PLANE.bankMax : 0);
    const bankStep = PLANE.bankRate * dt;
    p.bank += Math.max(-bankStep, Math.min(bankStep, bankTarget - p.bank));
    p.heading -= p.bank * PLANE.turnRate * (p.speed / 90) * dt;

    // --- pitch and altitude ---
    const pitchTarget =
      (input.up ? PLANE.pitchMax : 0) + (input.down ? -PLANE.pitchMax : 0);
    const pitchStep = PLANE.pitchRate * dt;
    p.pitch += Math.max(-pitchStep, Math.min(pitchStep, pitchTarget - p.pitch));
    const stalled = p.speed < PLANE.stallSpeed;
    let climb = p.speed * Math.sin(p.pitch) * PLANE.climbRate;
    if (stalled) climb -= PLANE.sinkRate;
    p.alt += climb * dt;
    p.vspeed = climb;
    if (p.alt < 0.5) p.alt = 0.5;

    // --- position ---
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z += Math.cos(p.heading) * p.speed * dt;

    // --- rings ---
    const ring = nextRing();
    if (ring) {
      const dx = p.x - ring.x;
      const dy = p.alt - ring.alt;
      const dz = p.z - ring.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist < ring.radius) {
        ring.hit = true;
        state.ringsHit += 1;
        state.score += RING.points;
        emit(EVENT_RING, { index: state.ringsHit, total: RING.count });
        if (state.ringsHit === RING.count) {
          showMessage('All rings! Final approach — line up with the runway.', 4);
        } else {
          showMessage(`Ring ${state.ringsHit}/${RING.count} — +${RING.points}`, 1.6);
        }
      } else if (p.z > ring.z + 60) {
        // Flew past it: it stays missed, keep flying.
        ring.hit = true;
        state.ringsHit += 1;
        showMessage(`Missed ring ${state.ringsHit}/${RING.count}`, 1.6);
        if (state.ringsHit === RING.count) {
          showMessage('All rings done — final approach, line up with the runway.', 4);
        }
      }
    }

    // --- ground contact ---
    const ground = heightAt(p.x, p.z);
    const runway = state.course.runway;
    if (
      onRunway(p.x, p.z, runway) &&
      p.alt <= ground + 3 &&
      p.speed < RUNWAY.touchdownMaxSpeed &&
      Math.abs(p.bank) < 0.3 &&
      p.vspeed > -8
    ) {
      // Touchdown: wheels on the strip, roll out to a stop.
      state.mode = 'rollout';
      p.alt = Math.max(ground, 0.4);
      emit(EVENT_LAND, {});
      showMessage('Touchdown!', 2);
    } else if (p.alt <= ground + 1.2) {
      if (onRunway(p.x, p.z, runway)) {
        crash('Too fast for the runway — you overshot the landing.');
      } else if (ground < 0.5) {
        crash('You ditched into the lake. The courier run is over.');
      } else {
        crash('Terrain! You clipped a hillside.');
      }
    }

    // --- camera easing ---
    state.camBank += (p.bank - state.camBank) * Math.min(1, dt * 6);
  }

  return { state, reset, update, nextRing, showMessage, rng };
}
