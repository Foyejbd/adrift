export class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;
  private noiseBuffer: AudioBuffer | null = null;
  private oceanGain: GainNode | null = null;
  private windGain: GainNode | null = null;

  public init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();

    const len = this.ctx.sampleRate * 3;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const whiteData = this.noiseBuffer.getChannelData(0);

    const brownBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const brownData = brownBuffer.getChannelData(0);
    let lastOut = 0;

    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      whiteData[i] = w;
      lastOut = (lastOut + 0.025 * w) / 1.025;
      brownData[i] = lastOut * 3.2;
    }

    const oceanSrc = this.ctx.createBufferSource();
    oceanSrc.buffer = brownBuffer;
    oceanSrc.loop = true;
    const oceanFilter = this.ctx.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.value = 320;
    this.oceanGain = this.ctx.createGain();
    this.oceanGain.gain.value = 0.14;
    oceanSrc.connect(oceanFilter);
    oceanFilter.connect(this.oceanGain);
    this.oceanGain.connect(this.ctx.destination);
    oceanSrc.start();

    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = brownBuffer;
    windSrc.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 460;
    windFilter.Q.value = 1.4;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.0;
    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.ctx.destination);
    windSrc.start();
  }

  public setAmbient(oceanVol: number, windVol: number) {
    if (!this.ctx || this.muted || !this.oceanGain || !this.windGain) return;
    this.oceanGain.gain.setTargetAtTime(oceanVol, this.ctx.currentTime, 0.35);
    this.windGain.gain.setTargetAtTime(windVol, this.ctx.currentTime, 0.35);
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx && this.oceanGain && this.windGain) {
      this.oceanGain.gain.value = this.muted ? 0 : 0.12;
      this.windGain.gain.value = 0;
    }
    return this.muted;
  }

  private noiseBurst(
    dur: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    vol: number,
    q = 1
  ) {
    if (!this.ctx || this.muted || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    const now = this.ctx.currentTime;
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now, Math.random() * 2);
    src.stop(now + dur + 0.02);
  }

  public playThunder() {
    this.noiseBurst(0.45, 'bandpass', 950, 140, 0.35, 0.8);
    window.setTimeout(() => this.noiseBurst(2.6, 'lowpass', 180, 42, 0.48, 0.6), 120);
  }

  public playChop() {
    this.noiseBurst(0.06, 'bandpass', 1600, 420, 0.28, 1.5);

  }

  public playMine() {
    this.noiseBurst(.09,'highpass',2400,1200,.18,1.2);
    this.noiseBurst(.16,'lowpass',900,180,.23,.7);


  }

  public playStep(inWater: boolean) {
    if (inWater) this.noiseBurst(0.16, 'bandpass', 1350, 380, 0.12, 1.4);
    else this.noiseBurst(0.075, 'lowpass', 620, 180, 0.09, 0.9);
  }

  public playPickup() {
    this.noiseBurst(0.08, 'bandpass', 1400, 700, 0.1, 1.2);

  }

  public playEat(isDrink = false) {
    if (isDrink) {
      this.noiseBurst(.22,'bandpass',720,220,.13,.8);
      window.setTimeout(()=>this.noiseBurst(.13,'lowpass',650,180,.10),130);
    } else {
      this.noiseBurst(0.08, 'bandpass', 1800, 800, 0.16, 1.8);
      window.setTimeout(() => this.noiseBurst(0.08, 'bandpass', 1600, 750, 0.14, 1.8), 110);
    }
  }

  public playSplash() {
    this.noiseBurst(.25,'bandpass',1600,350,.16,.65);
    this.noiseBurst(.38,'lowpass',900,150,.12,.7);
  }
  public playCrackle() {
    this.noiseBurst(0.035, 'highpass', 3200, 1600, 0.05, 2.0);
  }

  public playHurt() {
    this.noiseBurst(0.18, 'lowpass', 500, 120, 0.28, 1.0);

  }
}
