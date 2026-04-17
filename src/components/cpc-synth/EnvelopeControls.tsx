"use client";
import { useEffect, useMemo } from "react";
import { useSynth } from "./SynthProvider";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";

const envelopeShapes = [
  { value: "9", label: "Single Decay (\\___)" },
  { value: "13", label: "Single Attack (/¯¯¯)" },
  { value: "14", label: "Triangle Repeat (/\\/\\)" },
  { value: "8", label: "Sawtooth Repeat (\\\\\\)" },
  { value: "10", label: "Single Decay (\\__)" },
  { value: "11", label: "Sawtooth Decay (\\|¯¯)" },
  { value: "12", label: "Sawtooth Attack (/|___)" },
  { value: "15", label: "Attack Hold (/¯¯)" },
];

interface EnvelopeControlsProps {
  envelopePeriod: number;
  setEnvelopePeriod: (value: number) => void;
  envelopeShape: number;
  setEnvelopeShape: (value: number) => void;
  envelopeChannels: { A: boolean; B: boolean; C: boolean; };
  setEnvelopeChannels: (value: { A: boolean; B: boolean; C: boolean; }) => void;
  volume: number;
  setBasicCommand: (command: string) => void;
}

export default function EnvelopeControls({
  envelopePeriod,
  setEnvelopePeriod,
  envelopeShape,
  setEnvelopeShape,
  envelopeChannels,
  setEnvelopeChannels,
  volume,
  setBasicCommand,
}: EnvelopeControlsProps) {
  const { bridge } = useSynth();

  // Real-time register updates for R11 (Fine) and R12 (Coarse)
  useEffect(() => {
    if (!bridge) return;
    const r11 = envelopePeriod & 0xFF;
    const r12 = (envelopePeriod >> 8) & 0xFF;
    if (bridge.getRegister(11) !== r11) bridge.writeRegister(11, r11);
    if (bridge.getRegister(12) !== r12) bridge.writeRegister(12, r12);
  }, [bridge, envelopePeriod]);

  // Real-time register updates for R13 (Shape)
  useEffect(() => {
    if (!bridge) return;
    const r13 = envelopeShape & 0x0F;
    if (bridge.getRegister(13) !== r13) bridge.writeRegister(13, r13);
  }, [bridge, envelopeShape]);

  // Volume registers 8,9,10: bit 4 (value 16) enables HW envelope
  useEffect(() => {
    if (!bridge) return;
    const vol = volume & 0x0F;
    const r8 = envelopeChannels.A ? 16 : vol;
    const r9 = envelopeChannels.B ? 16 : vol;
    const r10 = envelopeChannels.C ? 16 : vol;
    
    if (bridge.getRegister(8) !== r8) bridge.writeRegister(8, r8);
    if (bridge.getRegister(9) !== r9) bridge.writeRegister(9, r9);
    if (bridge.getRegister(10) !== r10) bridge.writeRegister(10, r10);
  }, [bridge, envelopeChannels, volume]);

  const envelopePeriodVal = useMemo(() => [envelopePeriod], [envelopePeriod]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Hardware Envelope Master</CardTitle>
        <CardDescription>Direct control over AY-3-8910 Registers 11, 12, 13.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        <div className="grid gap-2">
          <Label htmlFor="env-period">Envelope Period (R11/R12): {envelopePeriod}</Label>
          <Slider
            id="env-period"
            min={0}
            max={65535}
            step={1}
            value={envelopePeriodVal}
            onValueChange={(v) => {
              setEnvelopePeriod(v[0]);
              setBasicCommand(`ENV 1, ${envelopeShape}, ${v[0]}`);
            }}
          />
        </div>
        <div className="grid gap-2">
            <Label>Envelope Shape (R13)</Label>
            <RadioGroup
                value={String(envelopeShape)}
                onValueChange={(v) => setEnvelopeShape(Number(v))}
                className="grid grid-cols-2 gap-2"
            >
                {envelopeShapes.map(shape => (
                     <div key={shape.value} className="flex items-center space-x-2">
                        <RadioGroupItem value={shape.value} id={`shape-${shape.value}`} />
                        <Label htmlFor={`shape-${shape.value}`} className="text-[10px]">{shape.label}</Label>
                    </div>
                ))}
            </RadioGroup>
        </div>
        <div className="grid gap-2">
          <Label>Volume Sync (Set Bit 4 to 1)</Label>
          <div className="flex items-center space-x-6">
            <div className="flex items-center space-x-2">
              <Switch id="env-channel-a" checked={envelopeChannels.A} onCheckedChange={(c) => setEnvelopeChannels({...envelopeChannels, A: c})} />
              <Label htmlFor="env-channel-a">A</Label>
            </div>
            <div className="flex items-center space-x-2">
              <Switch id="env-channel-b" checked={envelopeChannels.B} onCheckedChange={(c) => setEnvelopeChannels({...envelopeChannels, B: c})} />
              <Label htmlFor="env-channel-b">B</Label>
            </div>
            <div className="flex items-center space-x-2">
              <Switch id="env-channel-c" checked={envelopeChannels.C} onCheckedChange={(c) => setEnvelopeChannels({...envelopeChannels, C: c})} />
              <Label htmlFor="env-channel-c">C</Label>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
