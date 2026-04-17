/**
 * @fileOverview Authentic AY-3-8912 Emulator for Amstrad CPC.
 * Improved mixing to avoid DC offset issues while maintaining bipolar output.
 */

class CPCAudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.registers = new Uint8Array(16);
    this.registers[7] = 0xff; // Mixer: all off by default

    this.clock = 1000000; // 1 MHz

    this.toneCount = [0, 0, 0];
    this.toneOut = [1, 1, 1];

    this.noiseCount = 0;
    this.noiseOut = 1;
    this.noiseSeed = 0xffff;

    this.envCount = 0;
    this.envStep = 0;
    this.envHolding = false;
    this.envVolume = 0;

    this.panning = [0.5, 0.5, 0.5];
    this.channelAmplitudes = [0, 0, 0];

    this.targetPeriods = [1, 1, 1];
    this.currentPeriods = [1, 1, 1];
    this.glideFactor = 1.0;

    this.lfos = [
      { enabled: false, rate: 5, depth: 0, target: 0, phase: 0 },
      { enabled: false, rate: 5, depth: 0, target: 0, phase: 0 },
      { enabled: false, rate: 5, depth: 0, target: 0, phase: 0 }
    ];

    this.port.onmessage = (event) => {
      if (event.data.type === 'writeRegister') {
        const reg = event.data.register;
        const val = event.data.value;
        this.registers[reg] = val;
        if (reg < 6) {
            const ch = Math.floor(reg / 2);
            this.targetPeriods[ch] = (this.registers[ch * 2] | (this.registers[ch * 2 + 1] << 8)) & 0xfff;
            if (this.targetPeriods[ch] === 0) this.targetPeriods[ch] = 1;
        }
        if (reg === 13) {
          this.envCount = 0;
          this.envStep = 0;
          this.envHolding = false;
        }
      } else if (event.data.type === 'setPan') {
        this.panning[event.data.channel] = event.data.value;
      } else if (event.data.type === 'setLFO') {
        const ch = event.data.channel;
        this.lfos[ch].enabled = event.data.enabled;
        this.lfos[ch].rate = event.data.rate;
        this.lfos[ch].depth = event.data.depth / 100;
        this.lfos[ch].target = event.data.target === 'pitch' ? 0 : 1;
      } else if (event.data.type === 'setGlide') {
        this.glideFactor = event.data.value;
      }
    };
  }

  process(inputs, outputs) {
    const output = outputs[0];
    if (!output || output.length < 2) return true;
    
    const leftChannel = output[0];
    const rightChannel = output[1];
    const sampleRate = globalThis.sampleRate;
    const cyclesPerSample = this.clock / sampleRate;

    const ampSmoothing = 1.0 - Math.exp(-1.0 / (sampleRate * 0.020));
    const glideSmoothing = this.glideFactor >= 1.0 ? 1.0 : (1.0 - Math.exp(-1.0 / (sampleRate * (0.001 + this.glideFactor * 0.5))));

    for (let i = 0; i < leftChannel.length; i++) {
      const cycles = cyclesPerSample;

      // 1. LFOs
      const lfoMods = [0, 0, 0];
      const lfoVolMods = [1, 1, 1];
      for (let ch = 0; ch < 3; ch++) {
        if (this.lfos[ch].enabled) {
          this.lfos[ch].phase += this.lfos[ch].rate / sampleRate;
          const value = Math.sin(this.lfos[ch].phase * Math.PI * 2);
          if (this.lfos[ch].target === 0) lfoMods[ch] = value * this.lfos[ch].depth * 0.1;
          else lfoVolMods[ch] = 1.0 + (value * this.lfos[ch].depth);
        }
      }

      // 2. Tones
      for (let ch = 0; ch < 3; ch++) {
        this.currentPeriods[ch] += (this.targetPeriods[ch] - this.currentPeriods[ch]) * glideSmoothing;
        let tp = Math.round(this.currentPeriods[ch]);
        if (this.lfos[ch].enabled && this.lfos[ch].target === 0) {
            tp = Math.round(tp * (1 + lfoMods[ch]));
        }
        tp = Math.max(1, Math.min(4095, tp));
        this.toneCount[ch] += cycles;
        const halfPeriodCycles = tp * 8;
        if (this.toneCount[ch] >= halfPeriodCycles) {
          this.toneCount[ch] -= halfPeriodCycles;
          this.toneOut[ch] ^= 1;
        }
      }

      // 3. Noise
      let np = this.registers[6] & 0x1f;
      if (np === 0) np = 1;
      this.noiseCount += cycles;
      const noiseHalfPeriod = np * 16;
      if (this.noiseCount >= noiseHalfPeriod) {
        this.noiseCount -= noiseHalfPeriod;
        const feedback = (this.noiseSeed ^ (this.noiseSeed >> 3)) & 1;
        this.noiseSeed = (this.noiseSeed >> 1) | (feedback << 16);
        this.noiseOut = this.noiseSeed & 1;
      }

      // 4. Envelope
      let ep = (this.registers[11] | (this.registers[12] << 8)) & 0xffff;
      if (ep === 0) ep = 1;
      this.envCount += cycles;
      const stepCycles = ep * 16;
      if (this.envCount >= stepCycles) {
        this.envCount -= stepCycles;
        if (!this.envHolding) {
          this.envStep++;
          if (this.envStep > 15) {
            const shape = this.registers[13] & 0x0f;
            const hold = !!(shape & 1);
            const alternate = !!(shape & 2);
            const continueBit = !!(shape & 8);
            if (!continueBit) { this.envHolding = true; this.envStep = 0; }
            else if (hold) { this.envHolding = true; this.envStep = alternate ? 0 : 15; }
            else { this.envStep = 0; }
          }
        }
      }
      const shape = this.registers[13] & 0x0f;
      const attack = !!(shape & 4);
      if (this.envHolding) {
          const continueBit = !!(shape & 8);
          const hold = !!(shape & 1);
          const alternate = !!(shape & 2);
          this.envVolume = (continueBit && hold) ? ((attack ^ alternate) ? 15 : 0) : 0;
      } else {
          this.envVolume = attack ? (this.envStep) : (15 - this.envStep);
      }

      // 5. Mixing
      const mixer = this.registers[7];
      const channels = [0, 0, 0];

      for (let ch = 0; ch < 3; ch++) {
          const volReg = this.registers[8 + ch];
          const rawVol = (volReg & 0x10) ? this.envVolume : (volReg & 0x0f);
          const targetAmp = (rawVol / 15) * lfoVolMods[ch];
          this.channelAmplitudes[ch] += (targetAmp - this.channelAmplitudes[ch]) * ampSmoothing;
          
          const toneDis = !!(mixer & (1 << ch));
          const noiseDis = !!(mixer & (1 << (ch + 3)));
          
          // Pure Silent Check
          if (toneDis && noiseDis) {
              channels[ch] = 0;
          } else {
              const isConducting = !((toneDis || this.toneOut[ch]) && (noiseDis || this.noiseOut));
              // Bipolar oscillation
              channels[ch] = isConducting ? this.channelAmplitudes[ch] : -this.channelAmplitudes[ch];
          }
      }

      const left = (channels[0] * (1 - this.panning[0]) + channels[1] * (1 - this.panning[1]) + channels[2] * (1 - this.panning[2])) / 3;
      const right = (channels[0] * this.panning[0] + channels[1] * this.panning[1] + channels[2] * this.panning[2]) / 3;

      leftChannel[i] = left;
      rightChannel[i] = right;
    }
    return true;
  }
}

registerProcessor('cpc-audio-processor', CPCAudioProcessor);