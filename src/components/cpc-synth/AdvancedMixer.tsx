"use client";
import { useState, useMemo, memo, useCallback, useEffect, useRef } from "react";
import { useSynth } from "./SynthProvider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

const envelopeShapes = [
  { value: "9", label: "Single Decay (\\___)" },
  { value: "13", label: "Single Attack (/¯¯¯)" },
  { value: "14", label: "Triangle Repeat (/\\/\\)" },
  { value: "8", label: "Sawtooth Repeat (\\\\\\)" },
  { value: "11", label: "Sawtooth Decay (\\|¯¯)" },
  { value: "12", label: "Sawtooth Attack (/|___)" },
  { value: "15", label: "Attack Hold (/¯¯)" },
  { value: "10", label: "Decay Repeat (\\|\\|)" },
];

interface AdvancedMixerProps {
    noisePeriod: number;
    setNoisePeriod: (v: number) => void;
    masterPitch: number;
    setMasterPitch: (v: number) => void;
    detune: number;
    setDetune: (v: number) => void;
    envelopePeriod: number;
    setEnvelopePeriod: (v: number) => void;
    envelopeShape: number;
    setEnvelopeShape: (v: number) => void;
}

const AdvancedMixer = memo(({
    noisePeriod,
    setNoisePeriod,
    masterPitch,
    setMasterPitch,
    detune,
    setDetune,
    envelopePeriod,
    setEnvelopePeriod,
    envelopeShape,
    setEnvelopeShape
}: AdvancedMixerProps) => {
    const { bridge } = useSynth();

    const noiseVal = useMemo(() => [noisePeriod], [noisePeriod]);
    const pitchVal = useMemo(() => [masterPitch], [masterPitch]);
    const detuneVal = useMemo(() => [detune], [detune]);
    const envPeriodVal = useMemo(() => [envelopePeriod], [envelopePeriod]);

    const [autoTrigger, setAutoTrigger] = useState(false);
    const [glide, setGlide] = useState(0);
    const triggerInterval = useRef<NodeJS.Timeout | null>(null);

    const handleNoiseChange = (v: number) => {
        setNoisePeriod(v);
        if (bridge && bridge.getRegister(6) !== (v & 0x1F)) {
            bridge.writeRegister(6, v & 0x1F);
        }
    };

    const handleGlideChange = (v: number) => {
        setGlide(v);
        if (bridge) bridge.setGlide(v);
    };

    const handleEnvPeriodChange = (v: number) => {
        setEnvelopePeriod(v);
        if (bridge) {
            const r11 = v & 0xFF;
            const r12 = (v >> 8) & 0xFF;
            if (bridge.getRegister(11) !== r11) bridge.writeRegister(11, r11);
            if (bridge.getRegister(12) !== r12) bridge.writeRegister(12, r12);
        }
    };

    const triggerEnvelope = useCallback(() => {
        if (bridge) {
            // AY re-triggers envelope on R13 write
            bridge.writeRegister(13, envelopeShape & 0x0F);
        }
    }, [bridge, envelopeShape]);

    useEffect(() => {
        if (autoTrigger) {
            triggerInterval.current = setInterval(triggerEnvelope, 1000);
        } else {
            if (triggerInterval.current) clearInterval(triggerInterval.current);
        }
        return () => {
            if (triggerInterval.current) clearInterval(triggerInterval.current);
        };
    }, [autoTrigger, triggerEnvelope]);

    const handleEnvShapeChange = (v: string) => {
        const shape = Number(v);
        setEnvelopeShape(shape);
        if (bridge && bridge.getRegister(13) !== (shape & 0x0F)) {
            bridge.writeRegister(13, shape & 0x0F);
        }
    };

    return (
        <Card className="border-neutral-800 bg-neutral-900/50">
            <CardHeader className="p-3 pb-0">
                <CardTitle className="text-sm font-code flex justify-between items-center">
                    Master Controls
                    <div className="flex items-center gap-2">
                         <Label className="text-[8px] uppercase text-muted-foreground">Auto-Trigger (1Hz)</Label>
                         <Switch checked={autoTrigger} onCheckedChange={setAutoTrigger} className="h-4 w-8" />
                    </div>
                </CardTitle>
            </CardHeader>
            <CardContent className="p-3 grid gap-6">
                <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-1">
                        <Label className="text-[10px] uppercase text-muted-foreground">Noise Period ({noisePeriod})</Label>
                        <Slider min={0} max={31} step={1} value={noiseVal} onValueChange={(v) => handleNoiseChange(v[0])} />
                    </div>
                    <div className="grid gap-1">
                        <Label className="text-[10px] uppercase text-muted-foreground">Master Pitch ({masterPitch.toFixed(2)}x)</Label>
                        <Slider min={0.5} max={2} step={0.01} value={pitchVal} onValueChange={(v) => setMasterPitch(v[0])} />
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-2 border-t border-neutral-800">
                    <div className="grid gap-1">
                        <Label className="text-[10px] uppercase text-muted-foreground">Glide (Portamento)</Label>
                        <Slider 
                            min={0} max={1} step={0.01} 
                            value={[glide]} 
                            onValueChange={(v) => handleGlideChange(v[0])} 
                        />
                    </div>
                    <div className="flex items-end pb-1">
                        <span className="text-[9px] text-muted-foreground uppercase">{glide > 0 ? `${(glide * 100).toFixed(0)}% Speed` : "Instant"}</span>
                    </div>
                </div>

                <div className="grid gap-2 pt-4 border-t border-neutral-800">
                    <div className="flex justify-between items-center">
                        <Label className="text-[10px] uppercase text-primary font-bold">Hardware Envelope (R11-R13)</Label>
                        <Button variant="outline" size="xs" onClick={triggerEnvelope} className="h-5 text-[8px] uppercase px-2">Trigger Now</Button>
                    </div>
                    <div className="grid gap-4">
                        <div className="grid gap-1">
                            <Label className="text-[9px] text-muted-foreground">Period: {envelopePeriod}</Label>
                            <Slider min={0} max={65535} step={1} value={envPeriodVal} onValueChange={(v) => handleEnvPeriodChange(v[0])} />
                        </div>
                        <RadioGroup value={String(envelopeShape)} onValueChange={handleEnvShapeChange} className="grid grid-cols-2 gap-y-2 gap-x-1">
                            {envelopeShapes.map(s => (
                                <div key={s.value} className="flex items-center gap-1.5">
                                    <RadioGroupItem value={s.value} id={`master-shape-${s.value}`} className="h-3 w-3" />
                                    <Label htmlFor={`master-shape-${s.value}`} className="text-[9px] leading-none text-neutral-400 whitespace-nowrap">{s.label}</Label>
                                </div>
                            ))}
                        </RadioGroup>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
});

export default AdvancedMixer;
