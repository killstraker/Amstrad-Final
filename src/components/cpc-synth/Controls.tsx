"use client";
import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useSynth } from "./SynthProvider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import PresetGallery from "./PresetGallery";
import type { MixerSettings } from "./MixerMatrix";
import { useFirestore } from "@/firebase";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { errorEmitter } from "@/firebase/error-emitter";
import { FirestorePermissionError } from "@/firebase/errors";

interface ControlsProps {
  volume: number;
  setVolume: (value: number) => void;
  noisePeriod: number;
  setNoisePeriod: (value: number) => void;
  masterPitch: number;
  setMasterPitch: (value: number) => void;
  detune: number;
  setDetune: (value: number) => void;
  setEnvelopeShape: (value: number | undefined) => void;
  setEnvelopePeriod: (value: number | undefined) => void;
  activeChannels: { A: boolean; B: boolean; C: boolean };
  setActiveChannels: (value: { A: boolean; B: boolean; C: boolean }) => void;
  setEnvelopeChannels: (value: { A: boolean; B: boolean; C: boolean; }) => void;
  onNotePlay: (params: { period: number; duration: number }) => void;
  onSavePreset: (name: string) => Promise<void>;
  setBasicCommand: (command: string) => void;
  setMixerSettings: (settings: MixerSettings | ((prev: MixerSettings) => MixerSettings)) => void;
}

export default function Controls({
  volume,
  setVolume,
  noisePeriod,
  setNoisePeriod,
  masterPitch,
  setMasterPitch,
  detune,
  setDetune,
  setEnvelopeShape,
  setEnvelopePeriod,
  activeChannels,
  setActiveChannels,
  setEnvelopeChannels,
  onNotePlay,
  setBasicCommand,
  setMixerSettings,
}: ControlsProps) {
  const { bridge, audioContext, hardwareGainNode } = useSynth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isArpeggioPlaying, setIsArpeggioPlaying] = useState(false);
  const [isTestRunning, setIsTestRunning] = useState(false);
  const [isSaveDialogOpen, setIsSaveDialogOpen] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const arpeggioInterval = useRef<NodeJS.Timeout | null>(null);

  const resetToPiano = useCallback(() => {
    if (bridge) {
      bridge.writeRegister(7, 0xF8);
      bridge.writeRegister(8, 15);
      bridge.writeRegister(9, 0);
      bridge.writeRegister(10, 0);
    }
    setMixerSettings({
      toneA: true, toneB: true, toneC: true,
      noiseA: false, noiseB: false, noiseC: false
    });
    setVolume(15);
    setEnvelopeChannels({ A: false, B: false, C: false });
  }, [bridge, setMixerSettings, setVolume, setEnvelopeChannels]);

  const handleEmergencyBeep = useCallback(() => {
    if (!audioContext) return;
    if (audioContext.state === 'suspended') audioContext.resume();
    
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    
    osc.type = 'square';
    osc.frequency.setValueAtTime(440, audioContext.currentTime);
    
    gain.gain.setValueAtTime(0, audioContext.currentTime);
    gain.gain.linearRampToValueAtTime(0.3, audioContext.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.5);
    
    osc.connect(gain);
    gain.connect(audioContext.destination);
    
    osc.start();
    osc.stop(audioContext.currentTime + 0.5);
    
    toast({ title: "Emergency Beep", description: "Raw Oscillator @ 440Hz bypassed AY chip." });
  }, [audioContext, toast]);

  const playTestTone = useCallback(() => {
    if (!bridge || !hardwareGainNode || !audioContext) return;
    if (audioContext.state === 'suspended') audioContext.resume();
    
    if (isTestRunning) {
      bridge.noteOff(1);
      hardwareGainNode.gain.setTargetAtTime(0, audioContext.currentTime, 0.05);
      setIsTestRunning(false);
      resetToPiano();
      return;
    }

    setIsTestRunning(true);
    hardwareGainNode.gain.setTargetAtTime(0.5, audioContext.currentTime, 0.02);
    bridge.writeRegister(7, 0b11111110); // Channel A Tone ON
    bridge.noteOn({
      channel: 1,
      period: 142,
      volume: 15
    });
    
    toast({ title: "Test Tone", description: "440Hz Square Wave active (Hardware Gate)." });
  }, [bridge, audioContext, hardwareGainNode, isTestRunning, resetToPiano, toast]);

  const playRandomArpeggio = useCallback(() => {
    if (!bridge || !hardwareGainNode || !audioContext) return;
    if (audioContext.state === 'suspended') audioContext.resume();

    if (isArpeggioPlaying) {
      if (arpeggioInterval.current) clearInterval(arpeggioInterval.current);
      arpeggioInterval.current = null;
      setIsArpeggioPlaying(false);
      hardwareGainNode.gain.setTargetAtTime(0, audioContext.currentTime, 0.05);
      bridge.noteOff(7);
      resetToPiano();
      return;
    }

    setIsArpeggioPlaying(true);
    hardwareGainNode.gain.setTargetAtTime(0.5, audioContext.currentTime, 0.02);

    arpeggioInterval.current = setInterval(() => {
      const periods = [
        Math.floor(Math.random() * 300) + 100,
        Math.floor(Math.random() * 300) + 100,
        Math.floor(Math.random() * 300) + 100
      ];
      
      bridge.executeSound({
        channel: 1,
        period: periods[Math.floor(Math.random() * 3)],
        duration: 12,
        volume: 15
      });
    }, 150);

    toast({ title: "Arpeggio Started", description: "Cycling random frequencies (Hardware Gate)." });
  }, [bridge, audioContext, hardwareGainNode, isArpeggioPlaying, resetToPiano, toast]);

  useEffect(() => {
    const btnEmergency = document.getElementById('btnEmergency');
    const btnTestTone = document.getElementById('btnTestTone');
    const btnArpeggio = document.getElementById('btnArpeggio');

    if (btnEmergency) btnEmergency.addEventListener('click', handleEmergencyBeep);
    if (btnTestTone) btnTestTone.addEventListener('click', playTestTone);
    if (btnArpeggio) btnArpeggio.addEventListener('click', playRandomArpeggio);

    return () => {
      if (btnEmergency) btnEmergency.removeEventListener('click', handleEmergencyBeep);
      if (btnTestTone) btnTestTone.removeEventListener('click', playTestTone);
      if (btnArpeggio) btnArpeggio.removeEventListener('click', playRandomArpeggio);
    };
  }, [handleEmergencyBeep, playTestTone, playRandomArpeggio]);

  const handleSave = async () => {
    if (!firestore) return;
    if (!presetName.trim()) return;
    const presetData = {
      name: presetName,
      volume,
      noise: noisePeriod,
      createdAt: serverTimestamp(),
    };
    addDoc(collection(firestore, "soundPresets"), presetData)
      .then(() => {
        toast({ title: "Success", description: `Preset "${presetName}" saved!` });
        setIsSaveDialogOpen(false);
        setPresetName("");
      })
      .catch(async () => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: 'soundPresets',
          operation: 'create',
          requestResourceData: presetData,
        }));
      });
  };

  const handleLoadPreset = (preset: { volume: number; noise: number }) => {
    setVolume(preset.volume);
    setNoisePeriod(preset.noise);
    if (bridge) bridge.writeRegister(6, preset.noise & 0x1F);
    setIsGalleryOpen(false);
  };

  const volumeVal = useMemo(() => [volume], [volume]);
  const noisePeriodVal = useMemo(() => [noisePeriod], [noisePeriod]);
  const masterPitchVal = useMemo(() => [masterPitch], [masterPitch]);
  const detuneVal = useMemo(() => [detune], [detune]);

  return (
    <>
      <Card className="h-full">
        <CardHeader>
          <CardTitle>Sound Controls</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6">
          <div className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="volume">Volume ({volume === 16 ? 'ENV' : volume})</Label>
              <Slider id="volume" min={0} max={16} step={1} value={volumeVal} onValueChange={(v) => setVolume(v[0])} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="noise">Noise Period ({noisePeriod})</Label>
              <Slider id="noise" min={0} max={31} step={1} value={noisePeriodVal} onValueChange={(v) => {
                setNoisePeriod(v[0]);
                if (bridge) bridge.writeRegister(6, v[0] & 0x1F);
              }} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="master-pitch">Master Pitch ({masterPitch.toFixed(2)}x)</Label>
              <Slider id="master-pitch" min={0.5} max={2} step={0.01} value={masterPitchVal} onValueChange={(v) => setMasterPitch(v[0])} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="detune">Detune B/C ({detune})</Label>
              <Slider id="detune" min={-20} max={20} step={1} value={detuneVal} onValueChange={(v) => setDetune(v[0])} />
            </div>
          </div>
          <div className="flex items-center space-x-6">
            <Label>Channels</Label>
            <div className="flex items-center space-x-2">
              <Switch id="channel-a" checked={activeChannels.A} onCheckedChange={(c) => setActiveChannels({...activeChannels, A: c})} />
              <Label htmlFor="channel-a">A</Label>
            </div>
            <div className="flex items-center space-x-2">
              <Switch id="channel-b" checked={activeChannels.B} onCheckedChange={(c) => setActiveChannels({...activeChannels, B: c})} />
              <Label htmlFor="channel-b">B</Label>
            </div>
            <div className="flex items-center space-x-2">
              <Switch id="channel-c" checked={activeChannels.C} onCheckedChange={(c) => setActiveChannels({...activeChannels, C: c})} />
              <Label htmlFor="channel-c">C</Label>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button id="btnArpeggio" size="sm" variant={isArpeggioPlaying ? "destructive" : "default"}>
              {isArpeggioPlaying ? "Stop Arpeggio" : "Random Arpeggio"}
            </Button>
            <Button id="btnTestTone" size="sm" variant="outline" disabled={isTestRunning}>Play Test Tone</Button>
            <Button size="sm" variant="outline" onClick={() => setIsSaveDialogOpen(true)}>Save Preset</Button>
            <Button size="sm" variant="outline" onClick={() => setIsGalleryOpen(true)}>Gallery</Button>
            <Button id="btnEmergency" size="sm" variant="destructive">Emergency Beep</Button>
          </div>
        </CardContent>
      </Card>
      
      <Dialog open={isSaveDialogOpen} onOpenChange={setIsSaveDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Save Sound Preset</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="name" className="text-right">Name</Label>
              <Input id="name" value={presetName} onChange={(e) => setPresetName(e.target.value)} className="col-span-3" />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="secondary">Cancel</Button></DialogClose>
            <Button type="submit" onClick={handleSave}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <PresetGallery open={isGalleryOpen} onOpenChange={setIsGalleryOpen} onLoad={handleLoadPreset} />
    </>
  );
}