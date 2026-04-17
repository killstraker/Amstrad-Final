"use client";
import { useMemo, memo } from "react";
import { useSynth } from "./SynthProvider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

interface ChannelStripProps {
    channel: 'A' | 'B' | 'C';
    volume: number;
    setVolume: (val: number) => void;
    pan: number;
    setPan: (val: number) => void;
    toneEnabled: boolean;
    setToneEnabled: (val: boolean) => void;
    noiseEnabled: boolean;
    setNoiseEnabled: (val: boolean) => void;
    envelopeEnabled: boolean;
    setEnvelopeEnabled: (val: boolean) => void;
}

const ChannelStrip = memo(({
    channel,
    volume,
    setVolume,
    pan,
    setPan,
    toneEnabled,
    setToneEnabled,
    noiseEnabled,
    setNoiseEnabled,
    envelopeEnabled,
    setEnvelopeEnabled
}: ChannelStripProps) => {
    const { bridge } = useSynth();
    const channelIdx = channel === 'A' ? 0 : channel === 'B' ? 1 : 2;
    const volReg = 8 + channelIdx;

    const volumeVal = useMemo(() => [volume], [volume]);
    const panVal = useMemo(() => [pan * 100], [pan]);

    const handleVolumeChange = (v: number) => {
        setVolume(v);
        if (bridge) {
            // If envelope is currently on, we don't write the 0-15 volume,
            // but we update the state so when it turns off, it has the right value.
            if (!envelopeEnabled) {
                bridge.writeRegister(volReg, v & 0x0F);
            }
        }
    };

    const handleEnvelopeToggle = (enabled: boolean) => {
        setEnvelopeEnabled(enabled);
        if (bridge) {
            const finalVol = enabled ? 16 : (volume & 0x0F);
            bridge.writeRegister(volReg, finalVol);
            if (enabled) {
                // Trigger envelope on toggle for immediate feedback
                bridge.writeRegister(13, bridge.getRegister(13));
            }
        }
    };

    const handlePanChange = (v: number) => {
        const p = v / 100;
        setPan(p);
        if (bridge) bridge.setPan(channelIdx, p);
    };

    return (
        <Card className="border-neutral-800 bg-neutral-900/50">
            <CardHeader className="p-3 pb-0">
                <CardTitle className="text-sm font-code flex justify-between">
                    Channel {channel}
                    <span className="text-[10px] text-muted-foreground uppercase">AY-3-8910</span>
                </CardTitle>
            </CardHeader>
            <CardContent className="p-3 grid gap-4">
                <div className="grid gap-1">
                    <Label className="text-[10px] uppercase text-muted-foreground">Volume ({volume === 16 || envelopeEnabled ? 'ENV' : volume})</Label>
                    <Slider 
                        min={0} max={15} step={1} 
                        value={volumeVal} 
                        onValueChange={(v) => handleVolumeChange(v[0])}
                        disabled={envelopeEnabled}
                    />
                </div>

                <div className="grid gap-1">
                    <Label className="text-[10px] uppercase text-muted-foreground">Pan ({Math.round(pan * 100)}%)</Label>
                    <Slider 
                        min={0} max={100} step={1} 
                        value={panVal} 
                        onValueChange={(v) => handlePanChange(v[0])}
                    />
                </div>

                <div className="flex flex-col gap-2 pt-2 border-t border-neutral-800">
                    <div className="flex items-center justify-between">
                        <Label className="text-[10px] uppercase">Tone</Label>
                        <Switch checked={toneEnabled} onCheckedChange={setToneEnabled} />
                    </div>
                    <div className="flex items-center justify-between">
                        <Label className="text-[10px] uppercase">Noise</Label>
                        <Switch checked={noiseEnabled} onCheckedChange={setNoiseEnabled} />
                    </div>
                    <div className="flex items-center justify-between">
                        <Label className="text-[10px] uppercase text-primary">Envelope</Label>
                        <Switch checked={envelopeEnabled} onCheckedChange={handleEnvelopeToggle} />
                    </div>
                </div>
            </CardContent>
        </Card>
    );
});

export default ChannelStrip;
