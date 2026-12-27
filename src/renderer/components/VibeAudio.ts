import type { VibeSoundMode } from '@shared/types';

class VibeAudioEngine {
  private ctx: AudioContext | null = null;
  private stopNode: (() => void) | null = null;
  private currentMode: VibeSoundMode = 'off';

  getMode(): VibeSoundMode {
    return this.currentMode;
  }

  setMode(mode: VibeSoundMode): void {
    if (this.stopNode) {
      this.stopNode();
      this.stopNode = null;
    }
    this.currentMode = mode;
    if (mode === 'off') return;

    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      const ctx = this.ctx;
      const gain = ctx.createGain();
      gain.gain.value = mode === 'lofi' ? 0.05 : 0.06;
      gain.connect(ctx.destination);

      if (mode === 'lofi') {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        osc1.type = 'sine';
        osc2.type = 'triangle';
        osc1.frequency.value = 110;
        osc2.frequency.value = 164.81;
        filter.type = 'lowpass';
        filter.frequency.value = 360;
        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        osc1.start();
        osc2.start();
        this.stopNode = () => {
          try {
            osc1.stop();
            osc2.stop();
            osc1.disconnect();
            osc2.disconnect();
            gain.disconnect();
          } catch {
            // ignore
          }
        };
        return;
      }

      // Rain / White Noise via Web Audio buffer
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i += 1) {
        const white = Math.random() * 2 - 1;
        if (mode === 'rain') {
          lastOut = (lastOut + 0.04 * white) / 1.04;
          data[i] = lastOut * 2.5;
        } else {
          data[i] = white * 0.45;
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = mode === 'rain' ? 1100 : 3800;
      src.connect(filter);
      filter.connect(gain);
      src.start();
      this.stopNode = () => {
        try {
          src.stop();
          src.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };
    } catch {
      this.currentMode = 'off';
    }
  }
}

export const vibeAudio = new VibeAudioEngine();
