"use client";
import { useState, useRef, useCallback, useEffect } from 'react';
import { useSynth } from "./SynthProvider";
import { NOTE_PERIODS } from "@/lib/note-periods";
import { cn } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

interface PianoProps {
  volumes: { A: number, B: number, C: number };
  noisePeriod: number;
  mixerSettings: {
    toneA: boolean, toneB: boolean, toneC: boolean,
    noiseA: boolean, noiseB: boolean, noiseC: boolean
  };
  envelopeChannels: { A: boolean, B: boolean, C: boolean };
  channelMask: number;
  masterPitch: number;
  detune: number;
  onNotePlay: (params: { period: number, duration: number }) => void;
}

const notes = [
  { name: "B3", type: "white" },
  { name: "C4", type: "white" }, { name: "C#4", type: "sharp" },
  { name: "D4", type: "white" }, { name: "D#4", type: "sharp" },
  { name: "E4", type: "white" },
  { name: "F4", type: "white" }, { name: "F#4", type: "sharp" },
  { name: "G4", type: "white" }, { name: "G#4", type: "sharp" },
  { name: "A4", type: "white" }, { name: "A#4", type: "sharp" },
  { name: "B4", type: "white" },
  { name: "C5", type: "white" }, { name: "C#5", type: "sharp" },
  { name: "D5", type: "white" }, { name: "D#5", type: "sharp" },
  { name: "E5", type: "white" },
  { name: "F5", type: "white" }, { name: "F#5", type: "sharp" },
  { name: "G5", type: "white" }, { name: "G#5", type: "sharp" },
  { name: "A5", type: "white" }, { name: "A#5", type: "sharp" },
  { name: "B5", type: "white" },
];

const KEY_MAP: Record<string, string> = {
    'a': 'C4', 'w': 'C#4', 's': 'D4', 'e': 'D#4', 'd': 'E4', 'f': 'F4', 't': 'F#4',
    'g': 'G4', 'y': 'G#4', 'h': 'A4', 'u': 'A#4', 'j': 'B4', 'k': 'C5'
};

export default function Piano({
  volumes,
  noisePeriod,
  mixerSettings,
  channelMask,
  envelopeChannels,
  onNotePlay,
  masterPitch,
  detune
}: PianoProps) {
  const { bridge, audioContext, masterGainNode } = useSynth();
  const [activeNoteNames, setActiveNoteNames] = useState<Set<string>>(new Set());
  
  // Voice Allocation State
  const voiceMap = useRef<Map<string, number>>(new Map());
  const availableVoices = useRef<number[]>([4, 2, 1]);

  const [isLatchMode, setIsLatchMode] = useState(false);
  const [midiStatus, setMidiStatus] = useState<string>("Disconnected");

  const playNote = useCallback(async (noteName: string) => {
    if (!bridge || !channelMask) return;

    if (audioContext && audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    if (masterGainNode && audioContext) {
      masterGainNode.gain.setTargetAtTime(0.5, audioContext.currentTime, 0.02);
    }

    if (voiceMap.current.has(noteName)) return;

    const pool = availableVoices.current.filter(v => (channelMask & v));
    if (pool.length === 0) return;

    const voice = pool.pop()!;
    availableVoices.current = availableVoices.current.filter(v => v !== voice);
    voiceMap.current.set(noteName, voice);

    const period = NOTE_PERIODS[noteName as keyof typeof NOTE_PERIODS];
    if (!period) return;

    const useEnvelope = (voice === 1 && envelopeChannels.A) || 
                        (voice === 2 && envelopeChannels.B) || 
                        (voice === 4 && envelopeChannels.C);

    const channelVolume = (voice === 1) ? volumes.A : (voice === 2) ? volumes.B : volumes.C;

    if (useEnvelope) {
      bridge.writeRegister(13, bridge.getRegister(13));
    }

    bridge.noteOn({
      channel: voice,
      period,
      volume: useEnvelope ? 16 : channelVolume,
      masterPitch,
      detune,
      noise: noisePeriod > 0 ? noisePeriod : undefined
    });
    
    onNotePlay({ period, duration: 20 });
    setActiveNoteNames(prev => new Set(prev).add(noteName));
  }, [bridge, channelMask, audioContext, masterGainNode, envelopeChannels, volumes, masterPitch, detune, noisePeriod, onNotePlay]);

  const stopNote = useCallback((noteName: string) => {
    if (!bridge) return;

    const voice = voiceMap.current.get(noteName);
    if (voice === undefined) return;

    bridge.noteOff(voice);
    
    let mixerVal = bridge.getRegister(7);
    if (voice === 1) {
        if (!mixerSettings.toneA) mixerVal |= (1 << 0);
        if (!mixerSettings.noiseA) mixerVal |= (1 << 3);
    } else if (voice === 2) {
        if (!mixerSettings.toneB) mixerVal |= (1 << 1);
        if (!mixerSettings.noiseB) mixerVal |= (1 << 4);
    } else if (voice === 4) {
        if (!mixerSettings.toneC) mixerVal |= (1 << 2);
        if (!mixerSettings.noiseC) mixerVal |= (1 << 5);
    }
    bridge.writeRegister(7, mixerVal | 0xC0);

    voiceMap.current.delete(noteName);
    availableVoices.current.push(voice);
    
    setActiveNoteNames(prev => {
        const next = new Set(prev);
        next.delete(noteName);
        return next;
    });

    if (voiceMap.current.size === 0 && masterGainNode && audioContext) {
      masterGainNode.gain.setTargetAtTime(0, audioContext.currentTime, 0.05);
    }
  }, [bridge, mixerSettings, masterGainNode, audioContext]);

  // MIDI & Keyboard Listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        if (e.repeat) return;
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        const note = KEY_MAP[e.key.toLowerCase()];
        if (note && !activeNoteNames.has(note)) {
            playNote(note);
        }
        if (e.key === ' ') {
            e.preventDefault();
            setIsLatchMode(prev => !prev);
        }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
        const note = KEY_MAP[e.key.toLowerCase()];
        if (note && !isLatchMode) {
            stopNote(note);
        }
    };

    const midiToNoteName = (midi: number): string => {
        const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        const octave = Math.floor(midi / 12) - 1;
        const name = names[midi % 12];
        return `${name}${octave}`;
    };

    const onMIDIMessage = (message: any) => {
        const [status, note, velocity] = message.data;
        const type = status & 0xf0;
        const noteName = midiToNoteName(note);

        if (type === 144 && velocity > 0) {
            playNote(noteName);
        } else if (type === 128 || (type === 144 && velocity === 0)) {
            if (!isLatchMode) stopNote(noteName);
        }
    };

    let midiAccess: any = null;

    if (typeof navigator !== 'undefined' && navigator.requestMIDIAccess) {
        navigator.requestMIDIAccess().then((access) => {
            midiAccess = access;
            setMidiStatus("Connected");
            for (const input of access.inputs.values()) {
                input.onmidimessage = onMIDIMessage;
            }
            access.onstatechange = (e: any) => {
                setMidiStatus(e.port.state === 'connected' ? "Connected" : "Disconnected");
                if (e.port.type === 'input') {
                    e.port.onmidimessage = onMIDIMessage;
                }
            };
        }).catch(() => setMidiStatus("Access Denied"));
    } else {
        setMidiStatus("Not Supported");
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
        if (midiAccess) {
            for (const input of midiAccess.inputs.values()) {
                input.onmidimessage = null;
            }
        }
    };
  }, [activeNoteNames, isLatchMode, playNote, stopNote]);

  const whiteKeys = notes.filter(n => n.type === 'white');

  return (
    <div className="flex flex-col h-full w-full items-center justify-center gap-4 rounded-lg bg-card p-4">
      <div className="flex items-center gap-4 self-start px-2 w-full justify-between">
         <div className="flex items-center gap-4">
            <Label className="text-[10px] uppercase font-bold text-primary flex items-center gap-2">
               Latch Mode (SPACE)
               <Switch checked={isLatchMode} onCheckedChange={setIsLatchMode} className="h-4 w-8" />
            </Label>
            <span className="text-[9px] text-muted-foreground uppercase">Keys: A S D F G H J ...</span>
         </div>
         <div className="flex items-center gap-2">
            <span className="text-[8px] uppercase text-muted-foreground">MIDI Status:</span>
            <span className={cn("text-[8px] uppercase font-bold", 
                midiStatus === "Connected" ? "text-green-500" : 
                midiStatus === "Access Denied" ? "text-red-500" : "text-yellow-500")}>
                {midiStatus}
            </span>
         </div>
      </div>
      <div className="relative flex">
        {whiteKeys.map((note) => {
          const noteIndex = notes.findIndex(n => n.name === note.name);
          const sharpKey = notes[noteIndex + 1];
          const hasSharpAfter = sharpKey && sharpKey.type === 'sharp';
          
          const keyboardKey = Object.entries(KEY_MAP).find(([k, n]) => n === note.name)?.[0];

          return (
            <div key={note.name} className="relative flex-shrink-0">
              <div
                className={cn("key", activeNoteNames.has(note.name) && 'active')}
                onMouseDown={() => playNote(note.name)}
                onMouseUp={() => !isLatchMode && stopNote(note.name)}
                onClick={() => isLatchMode && (activeNoteNames.has(note.name) ? stopNote(note.name) : playNote(note.name))}
                onMouseLeave={() => !isLatchMode && activeNoteNames.has(note.name) && stopNote(note.name)}
              >
                {keyboardKey && <span className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[8px] font-bold uppercase opacity-30">{keyboardKey}</span>}
              </div>
              {hasSharpAfter && (
                 <div
                    key={sharpKey.name}
                    className={cn("key sharp", activeNoteNames.has(sharpKey.name) && 'active')}
                    onMouseDown={(e) => { 
                      e.stopPropagation(); 
                      playNote(sharpKey.name);
                    }}
                    onMouseUp={(e) => { 
                      e.stopPropagation(); 
                      !isLatchMode && stopNote(sharpKey.name);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      isLatchMode && (activeNoteNames.has(sharpKey.name) ? stopNote(sharpKey.name) : playNote(sharpKey.name));
                    }}
                    onMouseLeave={(e) => { 
                      if (!isLatchMode && activeNoteNames.has(sharpKey.name)) stopNote(sharpKey.name);
                    }}
                  >
                    <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[7px] font-bold uppercase opacity-30">
                        {Object.entries(KEY_MAP).find(([k, n]) => n === sharpKey.name)?.[0]}
                    </span>
                  </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}