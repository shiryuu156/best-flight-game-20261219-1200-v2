// Synthesised sound: no audio files. A WebAudio engine hum whose pitch
// follows speed, wind noise, and short chimes for rings, landing and crash.
// Everything is created lazily on the first user gesture.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let windGain = null;
  let windFilter = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      return false;
    }
    // Engine: two detuned saws through a low-pass, quiet by design.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'sawtooth';
    engineOsc2.frequency.value = 82;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    engineOsc2.start();
    // Wind: looped noise buffer through a band-pass.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(ctx.destination);
    noise.start();
    return true;
  }

  function tone(freq, at, dur, type = 'sine', vol = 0.16) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime + at);
    gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + at + dur + 0.05);
  }

  return {
    unlock() {
      ensure();
    },
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (ctx) {
        engineGain.gain.value = muted ? 0 : engineGain.gain.value;
        windGain.gain.value = muted ? 0 : windGain.gain.value;
      }
      return muted;
    },
    /** Called every frame while flying: engine + wind follow the plane. */
    update(speed, throttle, flying) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const targetEngine = flying ? 0.045 + throttle * 0.05 : 0;
      engineGain.gain.setTargetAtTime(targetEngine, t, 0.1);
      engineOsc.frequency.setTargetAtTime(48 + speed * 0.9, t, 0.1);
      engineOsc2.frequency.setTargetAtTime(72 + speed * 1.35, t, 0.1);
      const targetWind = flying ? Math.min(0.09, speed * 0.0006) : 0;
      windGain.gain.setTargetAtTime(targetWind, t, 0.15);
      windFilter.frequency.setTargetAtTime(500 + speed * 6, t, 0.15);
    },
    ring() {
      tone(880, 0, 0.35);
      tone(1318, 0.09, 0.4);
    },
    land() {
      tone(523, 0, 0.2);
      tone(659, 0.12, 0.2);
      tone(784, 0.24, 0.45);
    },
    crash() {
      if (!ctx || muted) return;
      const len = ctx.sampleRate * 0.5;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 300;
      const gain = ctx.createGain();
      gain.gain.value = 0.5;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      tone(110, 0, 0.6, 'sine', 0.25);
    },
    click() {
      tone(660, 0, 0.08, 'square', 0.06);
    },
  };
}
