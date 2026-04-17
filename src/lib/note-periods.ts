// Pre-calculated period values for musical notes for a 1MHz AY-3-8910 clock.
// Formula: Period = Clock / (16 * Frequency)
// Clock = 1,000,000 Hz

const noteFrequencies: { [key: string]: number } = {
  // Octave 3
  B3: 246.94,
  // Octave 4
  C4: 261.63,   // Period 239 (Middle C)
  "C#4": 277.18, // Period 225
  D4: 293.66,   // Period 213
  "D#4": 311.13, // Period 201
  E4: 329.63,   // Period 190
  F4: 349.23,   // Period 179
  "F#4": 369.99, // Period 169
  G4: 392.0,    // Period 159
  "G#4": 415.3,  // Period 150
  A4: 440.0,    // Period 142
  "A#4": 466.16, // Period 134
  B4: 493.88,   // Period 127
  // Octave 5
  C5: 523.25,   // Period 119
  "C#5": 554.37, // Period 113
  D5: 587.33,   // Period 106
  "D#5": 622.25, // Period 100
  E5: 659.25,   // Period 95
  F5: 698.46,   // Period 89
  "F#5": 739.99, // Period 84
  G5: 783.99,   // Period 80
  "G#5": 830.61, // Period 75
  A5: 880.0,    // Period 71
  "A#5": 932.33, // Period 67
  B5: 987.77,   // Period 63
  // Octave 6
  C6: 1046.50,
};

type NotePeriods = {
    [key in keyof typeof noteFrequencies]: number;
}

export const NOTE_PERIODS = Object.entries(noteFrequencies).reduce(
  (acc, [note, freq]) => {
    // Exact integer rounding for CPC 1MHz periods
    acc[note] = Math.round(1_000_000 / (16 * freq));
    return acc;
  },
  {} as { [key: string]: number }
) as NotePeriods;
