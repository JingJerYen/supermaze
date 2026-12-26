import type { ClimbEvent } from "@supermaze/sim";
import { sfx } from "../audio/sfx.js";

/** A pentatonic scale, so any run of shards sounds like a tune. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const hz = (semitones: number) => 523.25 * 2 ** (semitones / 12);

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let listening = false;

/** The climb's sounds, made in the browser: nothing to download, and a chain of shards climbs the scale. */
export class ClimbSound {
  private rumble: { gain: GainNode; stop(): void } | null = null;

  constructor() {
    if (listening) return;
    listening = true;
    sfx.onUnlock((c, master) => {
      ctx = c;
      out = master;
    });
  }

  play(e: ClimbEvent): void {
    switch (e.type) {
      case "jump":
        return e.air ? this.sweep(420, 860, 0.13, 0.16, "triangle") : this.sweep(290, 540, 0.1, 0.13, "triangle");
      case "land":
        return e.speed > 4 ? this.noise(0.07, 420, 0.16) : undefined;
      case "bounce":
        return this.sweep(170, 760, 0.28, 0.26, "sine");
      case "shard":
        return this.bell(hz(SCALE[Math.min(e.combo - 1, SCALE.length - 1)]!), 0.16);
      case "lamp":
        this.noise(0.4, 1400, 0.12);
        return this.arpeggio([0, 4, 7], 0.07, 0.15, -12);
      case "key":
        return sfx.play("key", 0.8);
      case "chest":
        return sfx.play("box", 0.9);
      case "boon":
        return this.arpeggio([0, 7, 12, 16], 0.06, 0.13);
      case "hit":
        this.sweep(420, 110, 0.2, 0.24, "sawtooth");
        return this.noise(0.1, 900, 0.2);
      case "crack":
        return this.noise(0.12, 1900, 0.16);
      case "crumbled":
        return this.noise(0.4, 320, 0.34);
      case "wallBroken":
        return this.noise(0.45, 520, 0.5);
      case "zone":
        return this.arpeggio([0, 4, 7, 12], 0.1, 0.17);
      case "summit":
        sfx.play("climb", 1);
        return this.arpeggio([0, 4, 7, 12, 16, 19, 24], 0.12, 0.2);
      case "rescued":
        return this.arpeggio([12, 7, 12, 19], 0.07, 0.2);
      case "swallowed":
        this.sweep(300, 45, 0.9, 0.34, "sawtooth");
        return this.noise(1.1, 240, 0.45);
    }
  }

  /** The tide's rumble: 0 far away, 1 at your feet. */
  tide(near: number): void {
    if (!ctx || !out) return;
    if (!this.rumble) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(ctx);
      src.loop = true;
      const low = ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.value = 190;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(low).connect(gain).connect(out);
      src.start();
      this.rumble = { gain, stop: () => src.stop() };
    }
    this.rumble.gain.gain.setTargetAtTime(near * 0.5, ctx.currentTime, 0.2);
  }

  private tone(type: OscillatorType, volume: number, sec: number, at = 0): { osc: OscillatorNode; start: number } | null {
    if (!ctx || !out || sfx.isMuted) return null;
    const osc = ctx.createOscillator();
    osc.type = type;
    const gain = ctx.createGain();
    const start = ctx.currentTime + at;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + sec);
    osc.connect(gain).connect(out);
    osc.start(start);
    osc.stop(start + sec + 0.02);
    return { osc, start };
  }

  private sweep(from: number, to: number, sec: number, volume: number, type: OscillatorType): void {
    const v = this.tone(type, volume, sec);
    if (!v) return;
    v.osc.frequency.setValueAtTime(from, v.start);
    v.osc.frequency.exponentialRampToValueAtTime(to, v.start + sec);
  }

  private bell(freq: number, volume: number, at = 0): void {
    for (const [mult, share, sec] of [[1, 1, 0.42], [2, 0.4, 0.26], [3.01, 0.16, 0.14]] as const) {
      const v = this.tone("sine", volume * share, sec, at);
      if (v) v.osc.frequency.value = freq * mult;
    }
  }

  private arpeggio(notes: readonly number[], step: number, volume: number, shift = 0): void {
    notes.forEach((n, i) => this.bell(hz(n + shift), volume, i * step));
  }

  private noise(sec: number, cutoff: number, volume: number): void {
    if (!ctx || !out || sfx.isMuted) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    const low = ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + sec);
    src.connect(low).connect(gain).connect(out);
    src.start(0, Math.random());
    src.stop(ctx.currentTime + sec);
  }

  dispose(): void {
    this.rumble?.stop();
    this.rumble = null;
  }
}

let noise: AudioBuffer | null = null;
function noiseBuffer(c: AudioContext): AudioBuffer {
  if (noise) return noise;
  noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}
