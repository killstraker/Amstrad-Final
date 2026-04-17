"use client";
import { memo } from "react";
import { useSynth } from "./SynthProvider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const SFXPanel = memo(() => {
    const { bridge, hardwareGainNode, audioContext } = useSynth();

    const triggerSFX = (type: string) => {
        if (!bridge || !hardwareGainNode || !audioContext) return;

        // Open hardware gain
        const now = audioContext.currentTime;
        hardwareGainNode.gain.setTargetAtTime(0.5, now, 0.01);
        
        // Save current mixer state to restore later
        const originalMixer = bridge.getRegister(7);
        
        switch (type) {
            case 'KICK':
                bridge.writeRegister(7, (bridge.getRegister(7) & ~0b000001) | 0b001000);
                bridge.writeRegister(0, 0x00);
                bridge.writeRegister(1, 0x04);
                bridge.writeRegister(11, 0x00);
                bridge.writeRegister(12, 0x05);
                bridge.writeRegister(8, 0x10);
                bridge.writeRegister(13, 9);
                break;
            case 'SNARE':
                bridge.writeRegister(7, (bridge.getRegister(7) | 0b000010) & ~0b010000);
                bridge.writeRegister(6, 0x0F);
                bridge.writeRegister(11, 0x00); 
                bridge.writeRegister(12, 0x08); 
                bridge.writeRegister(9, 0x10);
                bridge.writeRegister(13, 9);
                break;
            case 'HIHAT':
                bridge.writeRegister(7, (bridge.getRegister(7) | 0b000100) & ~0b100000);
                bridge.writeRegister(6, 0x03);
                bridge.writeRegister(11, 0x00);
                bridge.writeRegister(12, 0x01);
                bridge.writeRegister(10, 0x10); 
                bridge.writeRegister(13, 9);
                break;
            case 'LASER':
                bridge.writeRegister(7, (bridge.getRegister(7) & ~0b000001) | 0b001000);
                bridge.writeRegister(0, 0x80); // Sharper pitch
                bridge.writeRegister(1, 0x00);
                bridge.writeRegister(11, 0x00);
                bridge.writeRegister(12, 0x04);
                bridge.writeRegister(8, 0x10);
                bridge.writeRegister(13, 9);
                break;
            case 'EXPLOSION':
                bridge.writeRegister(7, bridge.getRegister(7) & ~0b111000);
                bridge.writeRegister(6, 0x1F);
                bridge.writeRegister(11, 0x00);
                bridge.writeRegister(12, 0x20);
                bridge.writeRegister(8, 0x10);
                bridge.writeRegister(9, 0x10);
                bridge.writeRegister(10, 0x10);
                bridge.writeRegister(13, 9);
                break;
        }

        // Restore original mixer and volumes after the SFX decay (approx 500ms)
        setTimeout(() => {
            if (bridge && hardwareGainNode && audioContext) {
                bridge.writeRegister(7, originalMixer);
                // Also reset volumes to 0 if they were envelope-bound
                if (type === 'KICK' || type === 'LASER') bridge.writeRegister(8, 0);
                if (type === 'SNARE') bridge.writeRegister(9, 0);
                if (type === 'HIHAT') bridge.writeRegister(10, 0);
                if (type === 'EXPLOSION') {
                    bridge.writeRegister(8, 0);
                    bridge.writeRegister(9, 0);
                    bridge.writeRegister(10, 0);
                }
                // Fade out hardware gain
                hardwareGainNode.gain.setTargetAtTime(0, audioContext.currentTime, 0.1);
            }
        }, 600);
    };

    return (
        <Card className="border-neutral-800 bg-neutral-900/50">
            <CardHeader className="p-3 pb-0">
                <CardTitle className="text-sm font-code">SFX & Drum Pads (Z80 Macros)</CardTitle>
            </CardHeader>
            <CardContent className="p-3 grid grid-cols-5 gap-2">
                <Button onClick={() => triggerSFX('KICK')} className="h-12 text-[10px] bg-red-950/40 hover:bg-red-900/60 border-red-900/50">KICK</Button>
                <Button onClick={() => triggerSFX('SNARE')} className="h-12 text-[10px] bg-blue-950/40 hover:bg-blue-900/60 border-blue-900/50">SNARE</Button>
                <Button onClick={() => triggerSFX('HIHAT')} className="h-12 text-[10px] bg-yellow-950/40 hover:bg-yellow-900/60 border-yellow-900/50">HI-HAT</Button>
                <Button onClick={() => triggerSFX('LASER')} className="h-12 text-[10px] bg-green-950/40 hover:bg-green-900/60 border-green-900/50">LASER</Button>
                <Button onClick={() => triggerSFX('EXPLOSION')} className="h-12 text-[10px] bg-orange-950/40 hover:bg-orange-900/60 border-orange-900/50">BOOM</Button>
            </CardContent>
        </Card>
    );
});

export default SFXPanel;
