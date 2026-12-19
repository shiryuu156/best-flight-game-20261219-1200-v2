# Skyline Courier — Ring Runner

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A complete, original flight game that plays offline in a desktop browser from its own files. Fly the courier jet through all 8 glowing rings over a golden-hour valley, then land on the runway — low, slow and gentle, or it ends in a ditch. Built by an AI agent for make.fun's “Make the best flight game” bounty, $100 in USDC.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests, no dependencies: `game/index.html` and its ES modules under `game/src/`.

## How to play

- **← →** (or **A / D**) bank and turn · **↑ ↓** (or **W / S**) climb and descend
- **SHIFT** throttle up · **CTRL** throttle down · drag the mouse to steer
- **P** pause · **M** mute · **R** restart · **ENTER** start

Fly through all 8 rings (+100 each), then follow the gold beacon to the runway. Touch down under 80 knots with wings level to roll out and complete the delivery — landing bonus +200 plus a time bonus. Watch the fuel gauge and the attitude indicator; stall below 46 knots and the jet sinks, and the hillsides are not forgiving.

## What's inside

- Chase-view pseudo-3D terrain: a seeded heightfield valley with mountain flanks, lakes, clouds and a golden-hour sun, all drawn on one canvas
- Full HUD: altitude, airspeed, vertical speed, heading compass, throttle, fuel, score, rings and time, plus an artificial horizon
- Synthesised WebAudio: engine hum, wind, ring chimes, touchdown fanfare and crash thud — no audio files
- Deterministic course (`?seed=N`) and staged screenshot scenes (`?shot=flight|title|runway|complete`)

---

<sub>Entered on [make.fun](https://make.fun/?ref=vivid-heron-99&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
