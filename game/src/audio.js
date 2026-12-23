// All sound is synthesized with WebAudio: engine hum, countdown beeps,
// pickup chime, boost whoosh, hit thud, finish fanfare and a tiny music loop.
// Nothing loads from disk or network. M toggles mute.
export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;
  let musicTimer = 0;
  let musicStep = 0;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    // Engine: sawtooth through a lowpass, pitch follows player speed.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 70;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(master);
    engineOsc.start();
    return true;
  }

  function tone(freq, dur, type = 'square', vol = 0.16, slideTo = null, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst(dur, vol, filterFreq) {
    if (!ctx || muted) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(master);
    src.start();
  }

  const BASS_LINE = [110, 110, 131, 110, 98, 98, 147, 131];
  const ARP_LINE = [440, 523, 659, 523, 587, 659, 784, 659, 440, 523, 659, 880, 784, 659, 587, 523];

  return {
    unlock() { ensureContext(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    // Called every frame while racing: engine pitch + the music loop.
    updateEngine(speedRatio, racing, dt) {
      if (!ctx) return;
      const target = racing && !muted ? 0.055 : 0;
      engineGain.gain.value += (target - engineGain.gain.value) * Math.min(1, dt * 6);
      engineOsc.frequency.value = 68 + Math.abs(speedRatio) * 210;
      if (racing && !muted) {
        musicTimer -= dt;
        if (musicTimer <= 0) {
          musicTimer = 0.21;
          const step = musicStep++;
          if (step % 2 === 0) tone(BASS_LINE[(step / 2) % BASS_LINE.length | 0], 0.34, 'triangle', 0.11);
          tone(ARP_LINE[step % ARP_LINE.length], 0.16, 'square', 0.028);
        }
      }
    },
    countdownBeep(final) { tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.2); },
    pickup() { tone(660, 0.09, 'square', 0.14); tone(990, 0.14, 'square', 0.14, null, 0.08); },
    itemReady() { tone(1175, 0.16, 'triangle', 0.16); },
    boost() { noiseBurst(0.5, 0.22, 900); tone(300, 0.45, 'sawtooth', 0.08, 900); },
    driftBoost() { noiseBurst(0.35, 0.16, 1400); tone(500, 0.3, 'sawtooth', 0.07, 1100); },
    hit() { noiseBurst(0.28, 0.3, 300); tone(160, 0.3, 'square', 0.16, 60); },
    shieldPop() { tone(1200, 0.22, 'sine', 0.18, 500); },
    bump() { noiseBurst(0.12, 0.14, 500); },
    lap() { tone(784, 0.14, 'square', 0.15); tone(1047, 0.22, 'square', 0.15, null, 0.13); },
    finish() {
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.32, 'square', 0.16, null, i * 0.16));
    },
    click() { tone(740, 0.07, 'square', 0.1); },
  };
}
