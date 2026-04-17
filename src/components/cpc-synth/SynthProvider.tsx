"use client";
import { createContext, useContext, useState, useRef, useCallback, useEffect, useMemo } from "react";
import CPCSoundBridge from "@/lib/cpc-sound-bridge";

const initialRegisters = new Array(16).fill(0);
initialRegisters[7] = 0b11111111; 

interface SynthContextType {
  isReady: boolean;
  bridge: CPCSoundBridge | null;
  initAudio: () => Promise<CPCSoundBridge | null>;
  registers: number[];
  recentlyUpdated: number[];
  analyserNode: AnalyserNode | null;
  audioContext: AudioContext | null;
  masterGainNode: GainNode | null;
  hardwareGainNode: GainNode | null;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
}

const SynthContext = createContext<SynthContextType | null>(null);

export function SynthProvider({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [bridge, setBridge] = useState<CPCSoundBridge | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [masterGainNode, setMasterGainNode] = useState<GainNode | null>(null);
  const [hardwareGainNode, setHardwareGainNode] = useState<GainNode | null>(null);

  const [displayRegisters, setDisplayRegisters] = useState<number[]>(initialRegisters);
  const [recentlyUpdated, setRecentlyUpdated] = useState<number[]>([]);
  const highlightTimeouts = useRef<Map<number, NodeJS.Timeout>>(new Map());

  const handleRegisterUpdateForUI = useCallback((register: number, value: number) => {
    setDisplayRegisters(prev => {
      if (prev[register] === value) return prev;
      
      // We trigger the highlight here because we know it's changing
      setRecentlyUpdated(curr => [...curr.filter(r => r !== register), register]);
      if (highlightTimeouts.current.has(register)) {
        clearTimeout(highlightTimeouts.current.get(register)!);
      }
      const timeout = setTimeout(() => {
        setRecentlyUpdated(curr => curr.filter(r => r !== register));
        highlightTimeouts.current.delete(register);
      }, 500);
      highlightTimeouts.current.set(register, timeout);

      const newRegisters = [...prev];
      newRegisters[register] = value;
      return newRegisters;
    });
  }, []);

  const initAudio = useCallback(async (): Promise<CPCSoundBridge | null> => {
    try {
      if (bridge && audioCtxRef.current) {
        if (audioCtxRef.current.state === 'suspended') {
          await audioCtxRef.current.resume();
        }
        setIsReady(true);
        return bridge;
      }

      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 44100
      });
      audioCtxRef.current = audioContext;
      
      try {
        await audioContext.audioWorklet.addModule('/cpc-audio-processor.js');
      } catch (e) {
        await audioContext.audioWorklet.addModule('cpc-audio-processor.js');
      }
      
      const workletNode = new AudioWorkletNode(audioContext, 'cpc-audio-processor', {
        outputChannelCount: [2]
      });
      workletNodeRef.current = workletNode;
      
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;

      // Master Gain for all synth output
      const pianoGain = audioContext.createGain();
      pianoGain.gain.setValueAtTime(0.5, audioContext.currentTime);

      // Hardware Gain for program-scheduled sounds
      const hGain = audioContext.createGain();
      hGain.gain.setValueAtTime(0, audioContext.currentTime);

      // Noise Buffer Generation (White Noise)
      const noiseBuffer = audioContext.createBuffer(1, audioContext.sampleRate * 2, audioContext.sampleRate);
      const noiseData = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseData.length; i++) {
        noiseData[i] = Math.random() * 2 - 1;
      }

      workletNode.connect(analyser);
      analyser.connect(pianoGain);
      analyser.connect(hGain);
      
      pianoGain.connect(audioContext.destination);
      hGain.connect(audioContext.destination);

      if (audioContext.state === 'suspended') {
        await audioContext.resume();
      }

      const newBridge = new CPCSoundBridge(
        workletNode, 
        handleRegisterUpdateForUI, 
        hGain, 
        audioContext,
        noiseBuffer
      );
      
      for(let i=0; i<16; i++) {
        newBridge.writeRegister(i, initialRegisters[i]);
      }

      setMasterGainNode(pianoGain);
      setHardwareGainNode(hGain);
      setBridge(newBridge);
      setIsReady(true);
      return newBridge;
    } catch (error) {
      console.error("Audio Engine Error:", error);
      setIsReady(false);
      return null;
    }
  }, [handleRegisterUpdateForUI, bridge]);
  
  const value = useMemo(() => ({ 
    isReady, 
    bridge, 
    initAudio, 
    registers: displayRegisters, 
    recentlyUpdated, 
    analyserNode: analyserRef.current, 
    audioContext: audioCtxRef.current,
    masterGainNode,
    hardwareGainNode,
    canvasRef
  }), [isReady, bridge, initAudio, displayRegisters, recentlyUpdated, masterGainNode, hardwareGainNode]);

  return <SynthContext.Provider value={value}>{children}</SynthContext.Provider>;
}

export const useSynth = () => {
  const context = useContext(SynthContext);
  if (!context) throw new Error("useSynth must be used within a SynthProvider");
  return context;
};
