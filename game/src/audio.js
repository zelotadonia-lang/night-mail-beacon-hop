// Sound with no files: a WebAudio engine drone that follows the throttle, a
// chime when a ring is taken, wind that rises with speed, and a thud on
// touchdown. Everything is created on the first gesture; silence before it.
export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let wind = null;
  let windGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      const drone = ctx.createOscillator();
      drone.type = 'sawtooth';
      drone.frequency.value = 52;
      const drone2 = ctx.createOscillator();
      drone2.type = 'triangle';
      drone2.frequency.value = 104;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 420;
      drone.connect(lowpass);
      drone2.connect(lowpass);
      lowpass.connect(engineGain);
      engineGain.connect(ctx.destination);
      drone.start();
      drone2.start();
      engine = drone;

      const length = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      wind = ctx.createBufferSource();
      wind.buffer = buffer;
      wind.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 700;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      wind.connect(band);
      band.connect(windGain);
      windGain.connect(ctx.destination);
      wind.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function tone(freq, when, dur, type, vol) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(vol, when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(when);
    osc.stop(when + dur + 0.05);
  }

  return {
    /** Call from a user gesture; starts the drone and wind. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** Every frame while flying: drone follows throttle, wind follows speed. */
    update(throttle, speed01) {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      engineGain.gain.setTargetAtTime(0.05 + throttle * 0.05, now, 0.1);
      engine.frequency.setTargetAtTime(46 + throttle * 42, now, 0.1);
      windGain.gain.setTargetAtTime(speed01 * 0.045, now, 0.15);
    },
    ring() {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      tone(659, now, 0.35, 'sine', 0.16);
      tone(988, now + 0.09, 0.4, 'sine', 0.14);
    },
    graze() {
      if (!ctx || muted) return;
      tone(110, ctx.currentTime, 0.25, 'square', 0.12);
    },
    thud() {
      if (!ctx || muted) return;
      tone(70, ctx.currentTime, 0.3, 'sine', 0.25);
      tone(140, ctx.currentTime, 0.15, 'triangle', 0.12);
    },
    toggleMute() {
      muted = !muted;
      if (ctx) {
        const now = ctx.currentTime;
        engineGain.gain.setTargetAtTime(0, now, 0.05);
        windGain.gain.setTargetAtTime(0, now, 0.05);
      }
      return muted;
    },
  };
}
