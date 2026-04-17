"use client";
import { useEffect } from "react";
import { useSynth } from "./SynthProvider";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export interface MixerSettings {
  toneA: boolean;
  toneB: boolean;
  toneC: boolean;
  noiseA: boolean;
  noiseB: boolean;
  noiseC: boolean;
}

interface MixerMatrixProps {
  settings: MixerSettings;
  setSettings: (settings: MixerSettings | ((prev: MixerSettings) => MixerSettings)) => void;
  setBasicCommand: (command: string) => void;
}

export default function MixerMatrix({ settings, setSettings, setBasicCommand }: MixerMatrixProps) {
    const { bridge } = useSynth();

    const updateHardwareMixer = (newSettings: MixerSettings) => {
        let mixerVal = 0;
        // AY-3-8910 Mixer is ACTIVE LOW: 0 = Enable, 1 = Disable
        if (!newSettings.toneA) mixerVal |= (1 << 0);
        if (!newSettings.toneB) mixerVal |= (1 << 1);
        if (!newSettings.toneC) mixerVal |= (1 << 2);
        if (!newSettings.noiseA) mixerVal |= (1 << 3);
        if (!newSettings.noiseB) mixerVal |= (1 << 4);
        if (!newSettings.noiseC) mixerVal |= (1 << 5);
        
        const finalVal = mixerVal | 0xC0;
        
        // Only write if different from hardware to avoid feedback loops
        if (bridge && bridge.getRegister(7) !== finalVal) {
            bridge.writeRegister(7, finalVal);
            setBasicCommand(`REM Mixer Register (R7) = ${finalVal}`);
        }
    };

    const handleToggle = (key: keyof MixerSettings, value: boolean) => {
        const newSettings = { ...settings, [key]: value };
        setSettings(newSettings);
        updateHardwareMixer(newSettings);
    };

    // Hardware sync when settings change, with an explicit check to break loops
    useEffect(() => {
        if (!bridge) return;
        
        // Calculate what the hardware SHOULD be
        let mixerVal = 0;
        if (!settings.toneA) mixerVal |= (1 << 0);
        if (!settings.toneB) mixerVal |= (1 << 1);
        if (!settings.toneC) mixerVal |= (1 << 2);
        if (!settings.noiseA) mixerVal |= (1 << 3);
        if (!settings.noiseB) mixerVal |= (1 << 4);
        if (!settings.noiseC) mixerVal |= (1 << 5);
        const desiredVal = mixerVal | 0xC0;

        // Only update if different from current hardware state
        if (bridge.getRegister(7) !== desiredVal) {
            updateHardwareMixer(settings);
        }
    }, [settings, bridge]);

    return (
        <Card>
            <CardHeader>
                <CardTitle>Mixer Matrix (R7)</CardTitle>
                <CardDescription>0 = ENABLE, 1 = DISABLE. Logic is active low.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-4 gap-4 items-center">
                <div></div>
                <div className="text-[10px] font-bold text-center">A</div>
                <div className="text-[10px] font-bold text-center">B</div>
                <div className="text-[10px] font-bold text-center">C</div>

                <Label className="text-right text-xs">Tone</Label>
                <div className="flex justify-center"><Switch checked={settings.toneA} onCheckedChange={(v) => handleToggle('toneA', v)} /></div>
                <div className="flex justify-center"><Switch checked={settings.toneB} onCheckedChange={(v) => handleToggle('toneB', v)} /></div>
                <div className="flex justify-center"><Switch checked={settings.toneC} onCheckedChange={(v) => handleToggle('toneC', v)} /></div>

                <Label className="text-right text-xs">Noise</Label>
                <div className="flex justify-center"><Switch checked={settings.noiseA} onCheckedChange={(v) => handleToggle('noiseA', v)} /></div>
                <div className="flex justify-center"><Switch checked={settings.noiseB} onCheckedChange={(v) => handleToggle('noiseB', v)} /></div>
                <div className="flex justify-center"><Switch checked={settings.noiseC} onCheckedChange={(v) => handleToggle('noiseC', v)} /></div>
            </CardContent>
        </Card>
    );
}
