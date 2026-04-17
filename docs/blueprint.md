# **App Name**: CPC EchoSynth

## Core Features:

- AY-3-8910 Audio Engine: An AudioWorklet-based emulator implementing the 1.0MHz Amstrad CPC clock, three square-wave channels with 12-bit period counters, a 5-bit LFSR noise generator, and the specific non-linear DAC volume table for a 'crunchy' 8-bit sound.
- CPC Sound Command Interface: A JavaScript class to bridge the frontend with the AudioWorkletNode, translating sound parameters (channel, period, duration, volume, noise) into emulator instructions and providing a tool to get periods from musical notes.
- Interactive Sound Controls: A web-based virtual keyboard or piano roll to trigger sounds and sliders for adjusting noise period and channel volumes, mimicking a hardware synthesizer interface.
- BASIC Command Display: A dynamic code console window that displays the equivalent Amstrad BASIC 'SOUND' command in real-time as users interact with the emulator.
- Sound Configuration Saving: Allows users to save their custom sound configurations (including period, volume, and noise settings) to Firestore for later retrieval.
- Community Sound Gallery: A browsable gallery view where users can listen to and load sound presets saved by others from the Firestore database, with an 'AudioContext' started upon user interaction.
- Random Arpeggio Test: A 'Play Random Arpeggio' button to quickly test the functionality and timing of the sound emulator.

## Style Guidelines:

- Background color: Deep Amstrad CPC blue, #000080, setting a nostalgic, retro dark theme.
- Primary element and text color: Bright white, #FFFFFF, for high contrast and readability on the dark background, consistent with the classic CPC display.
- Accent color: A vibrant light blue, #83CCFF, used for interactive elements like buttons, sliders, and active states, providing a technical, clean contrast to the deep blue background.
- Main user interface and headline font: 'Inter' (sans-serif) for a modern yet clear and functional appearance.
- Code console font: 'Source Code Pro' (monospace sans-serif) for displaying BASIC commands with authentic clarity.
- Simple, clean line-art icons that resonate with a retro computing aesthetic, potentially using pixel art inspiration without being overly chunky.
- A structured, functional layout with clearly defined panels for the virtual keyboard, controls, and code console, reminiscent of an application running on an early personal computer interface.
- Minimal and direct animations, such as subtle state changes for active keys or buttons, and a classic text cursor blink in the code console, emphasizing function over flourish.