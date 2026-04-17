'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from "@/components/ui/button"
import { useSynth } from '@/components/cpc-synth/SynthProvider';
import CodeConsole from '@/components/cpc-synth/CodeConsole';
import Header from '@/components/cpc-synth/Header';
import Piano from '@/components/cpc-synth/Piano';
import CPCLearningCenter from '@/components/cpc-synth/CPCLearningCenter';
import LocomotiveBasicInterpreter from '@/lib/locomotive-basic-interpreter';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Play, List, Database, Square as StopIcon, FastForward, Eraser, RotateCcw } from "lucide-react";
import ChannelStrip from '@/components/cpc-synth/ChannelStrip';
import AdvancedMixer from '@/components/cpc-synth/AdvancedMixer';
import ModulationPanel from '@/components/cpc-synth/ModulationPanel';
import SFXPanel from '@/components/cpc-synth/SFXPanel';

export interface MixerSettings {
  toneA: boolean;
  toneB: boolean;
  toneC: boolean;
  noiseA: boolean;
  noiseB: boolean;
  noiseC: boolean;
}

function AppContainer() {
  const { isReady, initAudio, bridge, canvasRef, audioContext, registers } = useSynth();
  const [interpreter, setInterpreter] = useState<LocomotiveBasicInterpreter | null>(null);

  // Audio Rack States
  const [volumes, setVolumes] = useState({ A: 15, B: 15, C: 15 });
  const [pans, setPans] = useState({ A: 0.5, B: 0.5, C: 0.5 });
  const [noisePeriod, setNoisePeriod] = useState(0);
  const [masterPitch, setMasterPitch] = useState(1.0);
  const [detune, setDetune] = useState(0);
  const [envelopeShape, setEnvelopeShape] = useState<number>(9);
  const [envelopePeriod, setEnvelopePeriod] = useState<number>(4000);
  const [envelopeChannels, setEnvelopeChannels] = useState({ A: false, B: false, C: false });
  const [mixerSettings, setMixerSettings] = useState<MixerSettings>({
    toneA: true, toneB: true, toneC: true,
    noiseA: false, noiseB: false, noiseC: false
  });

  // Initialize Interpreter
  useEffect(() => {
    if (bridge && !interpreter) {
      const newInterpreter = new LocomotiveBasicInterpreter(
        bridge, 
        (txt) => {}, 
        () => {}, 
        canvasRef
      );
      setInterpreter(newInterpreter);
      setTimeout(() => {
          newInterpreter.start();
      }, 50);
    }
  }, [bridge, interpreter, canvasRef]);

  // Sync mixerSettings to Hardware (Register 7)
  useEffect(() => {
    if (!bridge) return;
    let mixerVal = 0;
    if (!mixerSettings.toneA) mixerVal |= (1 << 0);
    if (!mixerSettings.toneB) mixerVal |= (1 << 1);
    if (!mixerSettings.toneC) mixerVal |= (1 << 2);
    if (!mixerSettings.noiseA) mixerVal |= (1 << 3);
    if (!mixerSettings.noiseB) mixerVal |= (1 << 4);
    if (!mixerSettings.noiseC) mixerVal |= (1 << 5);
    const finalVal = mixerVal | 0xC0;
    if (bridge.getRegister(7) !== finalVal) {
        bridge.writeRegister(7, finalVal);
    }
  }, [bridge, mixerSettings]);

  // Sync Master Volumes to Hardware
  useEffect(() => {
    if (!bridge) return;
    const updateVol = (ch: 'A' | 'B' | 'C', reg: number) => {
        const envOn = envelopeChannels[ch];
        const volVal = volumes[ch];
        const finalVal = envOn ? 16 : (volVal & 0x0F);
        if (bridge.getRegister(reg) !== finalVal) {
            bridge.writeRegister(reg, finalVal);
        }
    };
    updateVol('A', 8);
    updateVol('B', 9);
    updateVol('C', 10);
  }, [bridge, envelopeChannels, volumes]);

  // Sync Envelope Period & Shape to Hardware
  useEffect(() => {
    if (!bridge) return;
    const r11 = envelopePeriod & 0xFF;
    const r12 = (envelopePeriod >> 8) & 0xFF;
    const r13 = envelopeShape & 0x0F;
    if (bridge.getRegister(11) !== r11) bridge.writeRegister(11, r11);
    if (bridge.getRegister(12) !== r12) bridge.writeRegister(12, r12);
    if (bridge.getRegister(13) !== r13) bridge.writeRegister(13, r13);
  }, [bridge, envelopePeriod, envelopeShape]);

  // Sync Noise Period
  useEffect(() => {
    if (!bridge) return;
    const r6 = noisePeriod & 0x1F;
    if (bridge.getRegister(6) !== r6) bridge.writeRegister(6, r6);
  }, [bridge, noisePeriod]);

  const handleRun = useCallback(async () => {
    if (!interpreter) return;
    if (audioContext?.state === 'suspended') await audioContext.resume();
    interpreter.addLine("RUN");
  }, [interpreter, audioContext]);

  const handleList = useCallback(() => {
    if (!interpreter) return;
    interpreter.addLine("LIST");
  }, [interpreter]);

  const handleCat = useCallback(() => {
    if (!interpreter) return;
    interpreter.addLine("CAT");
  }, [interpreter]);

  const handleStop = useCallback(() => {
    if (!interpreter) return;
    interpreter.stop(true);
  }, [interpreter]);

  const handleCont = useCallback(async () => {
    if (!interpreter) return;
    if (audioContext?.state === 'suspended') await audioContext.resume();
    interpreter.addLine("CONT");
  }, [interpreter, audioContext]);

  const handleCls = useCallback(() => {
    if (!interpreter) return;
    interpreter.cls();
    if (!interpreter.isRunning) {
        interpreter.printDirect("Ready");
    }
  }, [interpreter]);

  const handleNew = useCallback(() => {
    if (!interpreter) return;
    interpreter.clear(false); // Reset variables and program
    interpreter.start(); // Restore boot greeting
  }, [interpreter]);

  useEffect(() => {
    const btn = document.getElementById('startButton');
    if (!btn) return;

    const handleStartClick = async () => {
      const currentBridge = await initAudio();
      if (currentBridge) {
          await currentBridge.emergencyBeep(440, 0.2);
      }
    };

    btn.addEventListener('click', handleStartClick);
    return () => btn.removeEventListener('click', handleStartClick);
  }, [initAudio]);

  if (!isReady) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-background">
        <div className="p-8 border-4 border-primary rounded-lg bg-card shadow-2xl text-center">
          <h1 className="text-4xl font-headline text-primary mb-8 tracking-widest uppercase">Amstrad CPC 6128</h1>
          <Button 
            id="startButton"
            size="lg" 
            variant="outline" 
            className="border-primary text-primary hover:bg-primary hover:text-background font-retro text-xl px-16 py-8"
          >
            BOOT SYSTEM
          </Button>
          <p className="mt-6 text-muted-foreground font-retro text-xs uppercase tracking-[0.4em]">Locomotive BASIC 1.1 Virtual Station</p>
        </div>
      </div>
    );
  }

  const channelMask = (mixerSettings.toneA ? 1 : 0) | (mixerSettings.toneB ? 2 : 0) | (mixerSettings.toneC ? 4 : 0);

  return (
    <div className="flex flex-col gap-6 max-w-[1200px] w-full mx-auto animate-in fade-in duration-700">
      <Header />
      
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start w-full">
        <div className="lg:col-span-3 flex flex-col gap-4">
          <div className="w-full bg-[#0000FF] rounded-xl border-8 border-[#333] shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden">
            <CodeConsole interpreter={interpreter} />
          </div>

          <Card className="border-neutral-800 bg-neutral-900">
            <CardContent className="p-2 flex flex-wrap gap-2 justify-center">
              <Button variant="outline" size="sm" onClick={handleRun} className="font-code text-xs">
                <Play className="h-3 w-3 mr-1" /> RUN
              </Button>
              <Button variant="outline" size="sm" onClick={handleList} className="font-code text-xs">
                <List className="h-3 w-3 mr-1" /> LIST
              </Button>
              <Button variant="outline" size="sm" onClick={handleCat} className="font-code text-xs">
                <Database className="h-3 w-3 mr-1" /> CAT
              </Button>
              <Button variant="outline" size="sm" onClick={handleCont} className="font-code text-xs">
                <FastForward className="h-3 w-3 mr-1" /> CONT
              </Button>
              <Button variant="outline" size="sm" onClick={handleCls} className="font-code text-xs">
                <Eraser className="h-3 w-3 mr-1" /> CLS
              </Button>
              <Button variant="outline" size="sm" onClick={handleNew} className="font-code text-xs">
                <RotateCcw className="h-3 w-3 mr-1" /> NEW
              </Button>
              <Button variant="destructive" size="sm" onClick={handleStop} className="font-code text-xs">
                <StopIcon className="h-3 w-3 mr-1" /> STOP
              </Button>
            </CardContent>
          </Card>

          <Card className="border-neutral-800 bg-neutral-900 overflow-hidden w-full">
            <CardContent className="p-0">
              <Piano 
                volumes={volumes} 
                noisePeriod={noisePeriod} 
                mixerSettings={mixerSettings}
                channelMask={channelMask} 
                envelopeChannels={envelopeChannels} 
                masterPitch={masterPitch}
                detune={detune}
                onNotePlay={() => {}} 
              />
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <ChannelStrip 
              channel="A"
              volume={volumes.A}
              setVolume={(v) => setVolumes(prev => ({...prev, A: v}))}
              pan={pans.A}
              setPan={(p) => setPans(prev => ({...prev, A: p}))}
              toneEnabled={mixerSettings.toneA}
              setToneEnabled={(v) => setMixerSettings(prev => ({...prev, toneA: v}))}
              noiseEnabled={mixerSettings.noiseA}
              setNoiseEnabled={(v) => setMixerSettings(prev => ({...prev, noiseA: v}))}
              envelopeEnabled={envelopeChannels.A}
              setEnvelopeEnabled={(v) => setEnvelopeChannels(prev => ({...prev, A: v}))}
            />
            <ChannelStrip 
              channel="B"
              volume={volumes.B}
              setVolume={(v) => setVolumes(prev => ({...prev, B: v}))}
              pan={pans.B}
              setPan={(p) => setPans(prev => ({...prev, B: p}))}
              toneEnabled={mixerSettings.toneB}
              setToneEnabled={(v) => setMixerSettings(prev => ({...prev, toneB: v}))}
              noiseEnabled={mixerSettings.noiseB}
              setNoiseEnabled={(v) => setMixerSettings(prev => ({...prev, noiseB: v}))}
              envelopeEnabled={envelopeChannels.B}
              setEnvelopeEnabled={(v) => setEnvelopeChannels(prev => ({...prev, B: v}))}
            />
            <ChannelStrip 
              channel="C"
              volume={volumes.C}
              setVolume={(v) => setVolumes(prev => ({...prev, C: v}))}
              pan={pans.C}
              setPan={(p) => setPans(prev => ({...prev, C: p}))}
              toneEnabled={mixerSettings.toneC}
              setToneEnabled={(v) => setMixerSettings(prev => ({...prev, toneC: v}))}
              noiseEnabled={mixerSettings.noiseC}
              setNoiseEnabled={(v) => setMixerSettings(prev => ({...prev, noiseC: v}))}
              envelopeEnabled={envelopeChannels.C}
              setEnvelopeEnabled={(v) => setEnvelopeChannels(prev => ({...prev, C: v}))}
            />
          </div>

          <AdvancedMixer 
            noisePeriod={noisePeriod}
            setNoisePeriod={setNoisePeriod}
            masterPitch={masterPitch}
            setMasterPitch={setMasterPitch}
            detune={detune}
            setDetune={setDetune}
            envelopePeriod={envelopePeriod}
            setEnvelopePeriod={setEnvelopePeriod}
            envelopeShape={envelopeShape}
            setEnvelopeShape={setEnvelopeShape}
          />

          <ModulationPanel />
          <SFXPanel />
        </div>
        
        <div className="lg:col-span-1 h-full sticky top-6">
          <Card className="h-full border-neutral-800 bg-neutral-900 overflow-hidden shadow-xl">
            <CPCLearningCenter />
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <main className="min-h-screen p-4 md:p-8 bg-[#1a1a1a] flex flex-col items-center">
      <AppContainer />
    </main>
  )
}
