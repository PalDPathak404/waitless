import { Howl, Howler } from 'howler';

type SfxKey =
  | 'click'
  | 'join'
  | 'switch'
  | 'step'
  | 'stamp'
  | 'warning'
  | 'victory'
  | 'fail';

/**
 * Generates clean in-memory PCM WAV data URLs so Howler.js handles
 * real Web Audio playback, volume, and mute controls with ZERO external assets.
 */
function buildWavDataUrl(
  durationSec: number,
  sampleRate: number,
  generator: (t: number, progress: number) => number
): string {
  const numSamples = Math.max(1, Math.floor(durationSec * sampleRate));
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const progress = i / numSamples;
    const raw = Math.max(-1, Math.min(1, generator(t, progress)));
    view.setInt16(44 + i * 2, Math.floor(raw * 32767), true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

class AudioSystemImpl {
  private sfxMap = new Map<SfxKey, Howl>();
  private ambience: Howl | null = null;
  private initialized = false;
  private musicVolume = 0.28;
  private sfxVolume = 0.6;
  private muted = false;

  init(): void {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;
    const sr = 22050;

    try {
      // Crisp mechanical UI click
      this.sfxMap.set(
        'click',
        new Howl({
          src: [
            buildWavDataUrl(0.06, sr, (t, p) => {
              const env = Math.exp(-p * 32);
              return Math.sin(2 * Math.PI * 620 * t) * env * 0.28;
            }),
          ],
          volume: this.sfxVolume,
        })
      );

      // Soft warm double chime when joining a queue
      this.sfxMap.set(
        'join',
        new Howl({
          src: [
            buildWavDataUrl(0.24, sr, (t, p) => {
              const env = Math.exp(-p * 7);
              const f = t < 0.085 ? 440 : 554.37;
              return (
                (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t)) *
                env *
                0.28
              );
            }),
          ],
          volume: this.sfxVolume,
        })
      );

      // Descending two-note cue on queue switch (signals penalty)
      this.sfxMap.set(
        'switch',
        new Howl({
          src: [
            buildWavDataUrl(0.26, sr, (t, p) => {
              const env = Math.exp(-p * 6);
              const f = t < 0.11 ? 392 : 311.13;
              return Math.sin(2 * Math.PI * f * t) * env * 0.25;
            }),
          ],
          volume: this.sfxVolume,
        })
      );

      // Soft wooden floor footstep
      this.sfxMap.set(
        'step',
        new Howl({
          src: [
            buildWavDataUrl(0.055, sr, (t, p) => {
              const env = Math.exp(-p * 26);
              return Math.sin(2 * Math.PI * (120 + (1 - p) * 60) * t) * env * 0.18;
            }),
          ],
          volume: this.sfxVolume,
        })
      );

      // Rubber stamp + receipt bell completion
      this.sfxMap.set(
        'stamp',
        new Howl({
          src: [
            buildWavDataUrl(0.45, sr, (t, p) => {
              const thump = t < 0.08 ? Math.sin(2 * Math.PI * 105 * t) * Math.exp(-t * 40) * 0.45 : 0;
              const bellT = Math.max(0, t - 0.06);
              const bell =
                t >= 0.06
                  ? (Math.sin(2 * Math.PI * 784 * bellT) * 0.5 +
                      Math.sin(2 * Math.PI * 1175 * bellT) * 0.35) *
                    Math.exp(-bellT * 6.5) *
                    0.35
                  : 0;
              return (thump + bell) * (1 - p * 0.1);
            }),
          ],
          volume: this.sfxVolume,
        })
      );

      // Subtle alert pulse for counter delays/pauses
      this.sfxMap.set(
        'warning',
        new Howl({
          src: [
            buildWavDataUrl(0.32, sr, (t, p) => {
              const pulse = Math.sin(2 * Math.PI * 5 * t) > 0 ? 1 : 0.35;
              const env = Math.exp(-p * 4) * pulse;
              return Math.sin(2 * Math.PI * 330 * t) * env * 0.24;
            }),
          ],
          volume: this.sfxVolume,
        })
      );

      // Victory major arpeggio
      this.sfxMap.set(
        'victory',
        new Howl({
          src: [
            buildWavDataUrl(0.8, sr, (t, p) => {
              const freqs = [523.25, 659.25, 783.99, 1046.5];
              const idx = Math.min(3, Math.floor(t / 0.14));
              const localT = t - idx * 0.14;
              const env = Math.exp(-localT * 4.5) * (1 - p * 0.3);
              return (
                (Math.sin(2 * Math.PI * freqs[idx] * t) +
                  0.25 * Math.sin(4 * Math.PI * freqs[idx] * t)) *
                env *
                0.28
              );
            }),
          ],
          volume: this.sfxVolume,
        })
      );

      // Soft muted failure cadence
      this.sfxMap.set(
        'fail',
        new Howl({
          src: [
            buildWavDataUrl(0.65, sr, (t, p) => {
              const f = t < 0.24 ? 311.13 : t < 0.44 ? 277.18 : 233.08;
              const env = Math.exp(-p * 2.8);
              return Math.sin(2 * Math.PI * f * t) * env * 0.24;
            }),
          ],
          volume: this.sfxVolume,
        })
      );

      // Quiet warm indoor office ambience loop (gentle fan hum + filtered room murmur)
      this.ambience = new Howl({
        src: [
          buildWavDataUrl(3.0, sr, (t) => {
            const fade =
              t < 0.12 ? t / 0.12 : t > 2.88 ? (3.0 - t) / 0.12 : 1;
            const hum =
              Math.sin(2 * Math.PI * 58 * t) * 0.045 +
              Math.sin(2 * Math.PI * 116 * t) * 0.018;
            const breath = Math.sin(2 * Math.PI * 0.45 * t) * 0.015;
            const paper = Math.sin(2 * Math.PI * 184 * t) * Math.sin(2 * Math.PI * 0.9 * t) * 0.012;
            return (hum + breath + paper) * fade;
          }),
        ],
        loop: true,
        volume: this.musicVolume * 0.65,
      });
    } catch {
      // Safe fallback if audio context is unavailable
    }
  }

  configure(musicVolume: number, sfxVolume: number, muted: boolean): void {
    this.musicVolume = musicVolume;
    this.sfxVolume = sfxVolume;
    this.muted = muted;

    try {
      Howler.mute(muted);
      this.sfxMap.forEach((h) => h.volume(sfxVolume));
      if (this.ambience) {
        this.ambience.volume(musicVolume * 0.65);
      }
    } catch {
      // ignore
    }
  }

  startAmbience(): void {
    this.init();
    if (this.muted || !this.ambience) return;
    try {
      if (!this.ambience.playing()) {
        this.ambience.play();
      }
    } catch {
      // ignore autoplay block
    }
  }

  stopAmbience(): void {
    try {
      this.ambience?.stop();
    } catch {
      // ignore
    }
  }

  play(key: SfxKey): void {
    this.init();
    if (this.muted) return;
    try {
      const h = this.sfxMap.get(key);
      if (h) h.play();
    } catch {
      // ignore
    }
  }
}

export const AudioSystem = new AudioSystemImpl();
