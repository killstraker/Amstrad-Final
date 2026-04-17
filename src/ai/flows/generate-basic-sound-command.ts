'use server';
/**
 * @fileOverview This file implements a Genkit flow to generate an Amstrad BASIC 'SOUND' command string.
 *
 * - generateBasicSoundCommand - A function that generates the BASIC SOUND command.
 * - GenerateBasicSoundCommandInput - The input type for the generateBasicSoundCommand function.
 * - GenerateBasicSoundCommandOutput - The return type for the generateBasicSoundCommand function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateBasicSoundCommandInputSchema = z.object({
  channel: z.number().int().min(0).describe('The sound channel (1, 2, or 4, or a bitmask). A value of 0 means no channels are active.'),
  period: z.number().int().min(0).max(4095).describe('The 12-bit period value (0-4095).'),
  duration: z.number().int().min(0).describe('The duration in 1/100ths of a second.'),
  // Allow 16 for envelope mode, but the generated command will handle it.
  volume: z.number().int().min(0).max(16).describe('The volume level (0-15). 16 indicates envelope mode.'),
  vEnv: z.number().int().optional().describe('Volume envelope number.'),
  tEnv: z.number().int().optional().describe('Tone envelope number.'),
  noise: z.number().int().optional().describe('Noise period value.'),
});
export type GenerateBasicSoundCommandInput = z.infer<typeof GenerateBasicSoundCommandInputSchema>;

const GenerateBasicSoundCommandOutputSchema = z.string().describe('The Amstrad BASIC SOUND command string.');
export type GenerateBasicSoundCommandOutput = z.infer<typeof GenerateBasicSoundCommandOutputSchema>;

export async function generateBasicSoundCommand(input: GenerateBasicSoundCommandInput): Promise<GenerateBasicSoundCommandOutput> {
  return generateBasicSoundCommandFlow(input);
}

const generateBasicSoundCommandFlow = ai.defineFlow(
  {
    name: 'generateBasicSoundCommandFlow',
    inputSchema: GenerateBasicSoundCommandInputSchema,
    outputSchema: GenerateBasicSoundCommandOutputSchema,
  },
  async (input) => {
    if (input.channel === 0) {
        return "REM No channels selected to generate SOUND command.";
    }
    // The volume in the SOUND command is always 0-15, even if an envelope is used.
    // The UI uses volume=16 as a flag for envelope mode. We'll cap it at 15 for the command string.
    const displayVolume = input.volume > 15 ? 15 : input.volume;

    const params = [
        input.channel,
        input.period,
        input.duration,
        displayVolume,
    ];

    const hasVEnv = input.vEnv !== undefined;
    const hasTEnv = input.tEnv !== undefined;
    const hasNoise = input.noise !== undefined;

    if (hasVEnv || hasTEnv || hasNoise) {
        // vEnv is the 5th parameter. It defaults to 0 if not present but a later param is.
        params.push(input.vEnv ?? 0);
    }
    if (hasTEnv || hasNoise) {
        // tEnv is the 6th parameter.
        params.push(input.tEnv ?? 0);
    }
    if (hasNoise) {
        // noise is the 7th parameter.
        params.push(input.noise!);
    }
    
    return `SOUND ${params.join(', ')}`;
  }
);
