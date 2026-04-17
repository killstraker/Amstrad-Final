'use client';

// AY-3-8910 Register Definitions
const REG = {
  TONE_A_FINE: 0,
  TONE_A_COARSE: 1,
  TONE_B_FINE: 2,
  TONE_B_COARSE: 3,
  TONE_C_FINE: 4,
  TONE_C_COARSE: 5,
  NOISE_PERIOD: 6,
  MIXER: 7,
  VOL_A: 8,
  VOL_B: 9,
  VOL_C: 10,
  ENV_PERIOD_FINE: 11,
  ENV_PERIOD_COARSE: 12,
  ENV_SHAPE: 13,
};

export interface SoundParams {
  channel: number; // bitmask 1=A, 2=B, 4=C
  period: number;
  volume: number; // 0-15 or 16 for hardware envelope
  volEnv?: number;
  toneEnv?: number;
  noise?: number;
  duration?: number; // in 1/50ths of a second
  masterPitch?: number;
  detune?: number;
}

/**
 * A bridge to send commands to the CPC sound chip emulator.
 * Uses a deterministic Audio Clock and 50ms Anti-Thud Ramping.
 */
class CPCSoundBridge {
  private workletNode: AudioWorkletNode;
  private updateUIRegister: (register: number, value: number) => void;
  private registers: Uint8Array = new Uint8Array(16);
  private hardwareGainNode: GainNode | null = null;
  private audioContext: AudioContext | null = null;
  
  private noiseBuffer: AudioBuffer | null = null;

  constructor(
    workletNode: AudioWorkletNode, 
    updateUIRegister: (register: number, value: number) => void,
    hardwareGainNode?: GainNode | null,
    audioContext?: AudioContext | null,
    noiseBuffer?: AudioBuffer | null
  ) {
    this.workletNode = workletNode;
    this.updateUIRegister = updateUIRegister;
    this.hardwareGainNode = hardwareGainNode || null;
    this.audioContext = audioContext || null;
    this.noiseBuffer = noiseBuffer || null;
    this.registers[7] = 0b11111111; // All OFF initially
  }

  public setPan(channel: number, value: number) {
    if (this.workletNode) {
      this.workletNode.port.postMessage({
        type: 'setPan',
        channel: channel,
        value: value
      });
    }
  }

  public setLFO(params: { channel: number, enabled: boolean, rate: number, depth: number, target: string }) {
    if (this.workletNode) {
      this.workletNode.port.postMessage({
        type: 'setLFO',
        ...params
      });
    }
  }

  public setGlide(value: number) {
    if (this.workletNode) {
      this.workletNode.port.postMessage({
        type: 'setGlide',
        value: value
      });
    }
  }

  public getRegister(register: number): number {
    return this.registers[register];
  }

  public writeRegister(register: number, value: number) {
    this.registers[register] = value & 0xFF;
    this.workletNode.port.postMessage({
        type: 'writeRegister',
        register: register,
        value: value & 0xFF
    });
    this.updateUIRegister(register, value & 0xFF);
  }

  public reset() {
     for (let i = 0; i < 16; i++) {
        if (i === REG.MIXER) this.writeRegister(i, 0b11111111);
        else if (i < 14) this.writeRegister(i, 0);
    }
    if (this.hardwareGainNode && this.audioContext) {
      const now = this.audioContext.currentTime;
      this.hardwareGainNode.gain.cancelScheduledValues(now);
      this.hardwareGainNode.gain.setTargetAtTime(0, now, 0.05);
    }
  }

  public async emergencyBeep(frequency: number = 440, duration: number = 0.2) {
    if (!this.audioContext) return;
    if (this.audioContext.state === 'suspended') await this.audioContext.resume();

    const osc = this.audioContext.createOscillator();
    const gain = this.audioContext.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(frequency, this.audioContext.currentTime);
    
    gain.gain.setValueAtTime(0, this.audioContext.currentTime);
    gain.gain.setTargetAtTime(0.5, this.audioContext.currentTime, 0.01);
    
    osc.connect(gain);
    gain.connect(this.audioContext.destination);
    osc.start();
    
    const stopTime = this.audioContext.currentTime + duration;
    gain.gain.setTargetAtTime(0, stopTime, 0.01);
    osc.stop(stopTime + 0.1);
  }

  /**
   * Executes a SOUND command with deterministic timing and 50ms Anti-Thud ramping.
   */
  public async executeSound(params: SoundParams) {
    if (!this.hardwareGainNode || !this.audioContext) return;
    if (this.audioContext.state === 'suspended') await this.audioContext.resume();

    const now = this.audioContext.currentTime;
    const durationSec = (params.duration || 20) * 0.02; 
    const stopTime = now + durationSec;
    
    // 50ms Anti-Thud Attack
    this.hardwareGainNode.gain.cancelScheduledValues(now);
    this.hardwareGainNode.gain.setTargetAtTime(0.5, now, 0.05);

    // PSG Register State
    this.noteOn(params);

    // Hardware Looping Noise Buffer
    if (params.noise && params.noise > 0 && this.noiseBuffer) {
        const noiseSource = this.audioContext.createBufferSource();
        noiseSource.buffer = this.noiseBuffer;
        noiseSource.loop = true;
        noiseSource.connect(this.hardwareGainNode);
        noiseSource.start(now);
        noiseSource.stop(stopTime + 0.3);
    }

    // 50ms Anti-Thud Release at Stop Time
    this.hardwareGainNode.gain.setTargetAtTime(0, stopTime, 0.05);

    // Delayed register cleanup to allow audio tail
    return new Promise<void>(resolve => {
        setTimeout(() => {
            this.noteOff(params.channel);
            resolve();
        }, (durationSec + 0.1) * 1000);
    });
  }

  public noteOn(params: SoundParams) {
    const { channel, period, volume, noise, masterPitch = 1.0, detune = 0 } = params;
    let mixerVal = this.registers[7];
    
    // Tone Mixing: 0 = ON, 1 = OFF
    // If period is 0, we disable Tone for these channels
    if (period > 0) {
      if (channel & 1) mixerVal &= ~(1 << 0);
      if (channel & 2) mixerVal &= ~(1 << 1);
      if (channel & 4) mixerVal &= ~(1 << 2);
    } else {
      if (channel & 1) mixerVal |= (1 << 0);
      if (channel & 2) mixerVal |= (1 << 1);
      if (channel & 4) mixerVal |= (1 << 2);
    }
    
    // Noise Mixing: 0 = ON, 1 = OFF
    if (noise !== undefined) {
      if (channel & 1) mixerVal &= ~(1 << 3); 
      if (channel & 2) mixerVal &= ~(1 << 4); 
      if (channel & 4) mixerVal &= ~(1 << 5); 
      this.writeRegister(REG.NOISE_PERIOD, noise & 0x1F);
    }
    // If noise is undefined, we leave the bits as they were in the mixerVal
    
    this.writeRegister(REG.MIXER, mixerVal);
    
    const adjustedBasePeriod = period / masterPitch;
    const ampValue = volume >= 16 ? 16 : (volume & 0x0F);

    if (channel & 1) {
      const p = Math.max(1, Math.min(4095, Math.round(adjustedBasePeriod)));
      this.writeRegister(REG.TONE_A_FINE, p & 0xff);
      this.writeRegister(REG.TONE_A_COARSE, (p >> 8) & 0x0f);
      this.writeRegister(REG.VOL_A, ampValue);
    }
    if (channel & 2) {
      const p = Math.max(1, Math.min(4095, Math.round(adjustedBasePeriod + detune)));
      this.writeRegister(REG.TONE_B_FINE, p & 0xff);
      this.writeRegister(REG.TONE_B_COARSE, (p >> 8) & 0x0f);
      this.writeRegister(REG.VOL_B, ampValue);
    }
    if (channel & 4) {
      const p = Math.max(1, Math.min(4095, Math.round(adjustedBasePeriod - detune)));
      this.writeRegister(REG.TONE_C_FINE, p & 0xff);
      this.writeRegister(REG.TONE_C_COARSE, (p >> 8) & 0x0f);
      this.writeRegister(REG.VOL_C, ampValue);
    }
  }

  public noteOff(channel: number) {
    if (channel & 1) this.writeRegister(REG.VOL_A, 0);
    if (channel & 2) this.writeRegister(REG.VOL_B, 0);
    if (channel & 4) this.writeRegister(REG.VOL_C, 0);
  }
}

export default CPCSoundBridge;
