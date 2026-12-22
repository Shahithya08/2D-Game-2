/**
 * Web Audio API synthesizer for Beacon Prism.
 * Generates subtle ocean ambience and coastal UI/gameplay sound effects with mute support.
 */
class BeaconAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ambienceGain = null;
    this.lastScrewSound = 0;
  }

  _ensureCtx() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this._startOceanAmbience();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
    return this.ctx;
  }

  _startOceanAmbience() {
    const ctx = this.ctx;
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.5;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 320;

    this.ambienceGain = ctx.createGain();
    this.ambienceGain.gain.value = this.muted ? 0 : 0.06;

    noise.connect(filter);
    filter.connect(this.ambienceGain);
    this.ambienceGain.connect(ctx.destination);
    noise.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(this.muted ? 0 : 0.06, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  _tone(freq, duration, type = "sine", vol = 0.12, delay = 0) {
    if (this.muted) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this._tone(520, 0.07, "triangle", 0.08);
  }

  playScrewTick() {
    const now = performance.now();
    if (now - this.lastScrewSound < 140) return;
    this.lastScrewSound = now;
    this._tone(190, 0.05, "sine", 0.05);
  }

  playWaterCollect() {
    this._tone(587.33, 0.14, "sine", 0.1, 0);
    this._tone(880, 0.18, "sine", 0.09, 0.05);
  }

  playWindGust() {
    this._tone(240, 0.35, "triangle", 0.06);
  }

  playWin() {
    this._tone(523.25, 0.22, "sine", 0.12, 0);
    this._tone(659.25, 0.22, "sine", 0.12, 0.12);
    this._tone(783.99, 0.38, "sine", 0.14, 0.24);
  }

  playFail() {
    this._tone(329.63, 0.25, "triangle", 0.1, 0);
    this._tone(246.94, 0.4, "triangle", 0.1, 0.18);
  }
}

window.BeaconAudio = BeaconAudio;
