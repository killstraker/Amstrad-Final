"use client";
import { useState, useMemo, memo, useEffect, useRef } from "react";
import { useSynth } from "./SynthProvider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface LFOState {
    enabled: boolean;
    rate: number;
    depth: number;
    target: 'pitch' | 'volume';
}

const ModulationPanel = memo(() => {
    const { bridge } = useSynth();
    
    const [lfoA, setLfoA] = useState<LFOState>({ enabled: false, rate: 5, depth: 10, target: 'pitch' });
    const [lfoB, setLfoB] = useState<LFOState>({ enabled: false, rate: 5, depth: 10, target: 'pitch' });
    const [lfoC, setLfoC] = useState<LFOState>({ enabled: false, rate: 5, depth: 10, target: 'pitch' });

    // Sync LFOs to Bridge whenever they change
    useEffect(() => {
        if (bridge) bridge.setLFO({ channel: 0, ...lfoA });
    }, [bridge, lfoA]);

    useEffect(() => {
        if (bridge) bridge.setLFO({ channel: 1, ...lfoB });
    }, [bridge, lfoB]);

    useEffect(() => {
        if (bridge) bridge.setLFO({ channel: 2, ...lfoC });
    }, [bridge, lfoC]);

    const LFOControls = ({ state, setState, label }: { state: LFOState, setState: (s: LFOState) => void, label: string }) => (
        <div className="grid gap-4 p-3 border border-neutral-800 rounded-lg bg-neutral-900/30">
            <div className="flex items-center justify-between">
                <Label className="text-[10px] uppercase font-bold text-primary">{label}</Label>
                <Switch checked={state.enabled} onCheckedChange={(v) => setState({...state, enabled: v})} />
            </div>
            
            <div className="grid gap-3">
                <div className="grid gap-1">
                    <div className="flex justify-between text-[9px] uppercase text-muted-foreground">
                        <span>Rate</span>
                        <span>{state.rate.toFixed(1)} Hz</span>
                    </div>
                    <Slider 
                        min={0.1} max={20} step={0.1} 
                        value={[state.rate]} 
                        onValueChange={(v) => setState({...state, rate: v[0]})} 
                    />
                </div>
                <div className="grid gap-1">
                    <div className="flex justify-between text-[9px] uppercase text-muted-foreground">
                        <span>Depth</span>
                        <span>{state.depth}%</span>
                    </div>
                    <Slider 
                        min={0} max={100} step={1} 
                        value={[state.depth]} 
                        onValueChange={(v) => setState({...state, depth: v[0]})} 
                    />
                </div>
                <Tabs value={state.target} onValueChange={(v: any) => setState({...state, target: v})} className="w-full">
                    <TabsList className="grid grid-cols-2 h-6 w-full">
                        <TabsTrigger value="pitch" className="text-[8px] uppercase">Vibrato</TabsTrigger>
                        <TabsTrigger value="volume" className="text-[8px] uppercase">Tremolo</TabsTrigger>
                    </TabsList>
                </Tabs>
            </div>
        </div>
    );

    return (
        <Card className="border-neutral-800 bg-neutral-900/50">
            <CardHeader className="p-3 pb-0">
                <CardTitle className="text-sm font-code flex justify-between items-center">
                    Modulation (Software LFO)
                    <span className="text-[10px] text-muted-foreground uppercase tracking-widest">Z80 Driver Simulation</span>
                </CardTitle>
            </CardHeader>
            <CardContent className="p-3 grid grid-cols-1 md:grid-cols-3 gap-3">
                <LFOControls label="LFO A" state={lfoA} setState={setLfoA} />
                <LFOControls label="LFO B" state={lfoB} setState={setLfoB} />
                <LFOControls label="LFO C" state={lfoC} setState={setLfoC} />
            </CardContent>
        </Card>
    );
});

export default ModulationPanel;
