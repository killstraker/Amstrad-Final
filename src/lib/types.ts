export type SoundPreset = {
  id: string;
  name: string;
  volume: number;
  noise: number;
  // Period is note-dependent, so we omit it for simpler preset model
};
