
"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useSynth } from "./SynthProvider";
import LocomotiveBasicInterpreter from "@/lib/locomotive-basic-interpreter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { MixerSettings } from "./MixerMatrix";
import { HardDrive, Play, Trash2, Code, Calculator, Eraser, Square, User, FastForward } from "lucide-react";
import { getDskDirectory, getFileBuffer, DskEntry } from "@/lib/dsk-parser";
import DSKExplorer from "./DSKExplorer";
import { useToast } from "@/hooks/use-toast";
import { detokenize } from "@/lib/basic-detokenizer";

const sieveScript = [
    '10 LIMIT = 100: DIM P(LIMIT)',
    '20 FOR I = 2 TO LIMIT: P(I) = 1: NEXT I',
    '30 FOR I = 2 TO SQR(LIMIT)',
    '40 IF P(I) = 1 THEN FOR J = I*I TO LIMIT STEP I: P(J) = 0: NEXT J',
    '50 NEXT I',
    '60 FOR I = 2 TO LIMIT',
    '70 IF P(I) = 1 THEN PRINT I;',
    '80 NEXT I',
    '90 PRINT'
];

const inputTestScript = [
    '10 PRINT "WHAT IS YOUR NAME";: INPUT N$',
    '20 PRINT "AND YOUR AGE";: INPUT A',
    '30 PRINT "HELLO "; N$; ", IN 10 YEARS YOU WILL BE"; A+10',
];

const inkeyTestScript = [
    '10 PRINT "PRESS ANY KEY (Q TO QUIT)..."',
    '20 A$ = INKEY$',
    '30 IF A$ <> "" THEN PRINT "KEY PRESSED: "; A$',
    '40 IF A$ = "Q" OR A$ = "q" THEN STOP',
    '50 GOTO 20'
];

interface CPCCodeEditorProps {
    onStateUpdate: (updates: {
      volume?: number;
      noise?: number;
      channel?: number;
      vEnvDef?: { shape: number; period: number; };
      mixer?: MixerSettings;
    }) => void;
}

export default function CPCCodeEditor({ onStateUpdate }: CPCCodeEditorProps) {
    const { bridge, audioContext, isReady, canvasRef } = useSynth();
    const { toast } = useToast();
    const [interpreter, setInterpreter] = useState<LocomotiveBasicInterpreter | null>(null);
    const [input, setInput] = useState("");
    const [history, setHistory] = useState<string[]>(["CPC Locomotive BASIC 1.0", "Ready"]);
    const [isRunning, setIsRunning] = useState(false);
    const [isWaitingForInput, setIsWaitingForInput] = useState(false);
    const inputResolver = useRef<((val: string) => void) | null>(null);

    const scrollAreaRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const currentDskBuffer = useRef<ArrayBuffer | null>(null);

    const [isDskOpen, setIsDskOpen] = useState(false);
    const [dskEntries, setDskEntries] = useState<DskEntry[]>([]);
    const [currentDskName, setCurrentDskName] = useState("");

    const printToConsole = useCallback((text: string) => {
        setHistory(prev => [...prev, text]);
    }, []);

    const handleInputRequest = useCallback((promptText: string) => {
        setIsWaitingForInput(true);
        printToConsole(promptText);
        return new Promise<string>((resolve) => {
            inputResolver.current = resolve;
        });
    }, [printToConsole]);

    useEffect(() => {
        if (bridge) {
            const newInterpreter = new LocomotiveBasicInterpreter(
                bridge, 
                printToConsole, 
                onStateUpdate, 
                canvasRef,
                handleInputRequest
            );
            setInterpreter(newInterpreter);
        }
    }, [bridge, onStateUpdate, printToConsole, canvasRef, handleInputRequest]);

    useEffect(() => {
        if (!interpreter) return;

        const handleGlobalKeyDown = (e: KeyboardEvent) => {
            interpreter.setKeyState(e.key, true);

            if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
                if (!isRunning) return; 
            }

            if (isWaitingForInput) return;

            if (e.metaKey || e.altKey) return;
            if (e.ctrlKey && e.key !== "Control") return;
            
            let key = e.key;
            if (key.length === 1) {
                interpreter.pushKey(key);
            } else if (key === "Enter") {
                interpreter.pushKey(String.fromCharCode(13));
            } else if (key === "Backspace") {
                interpreter.pushKey(String.fromCharCode(127));
            } else if (key === "Escape") {
                handleStop();
            }
        };

        const handleGlobalKeyUp = (e: KeyboardEvent) => {
            interpreter.setKeyState(e.key, false);
        };

        window.addEventListener("keydown", handleGlobalKeyDown);
        window.addEventListener("keyup", handleGlobalKeyUp);
        return () => {
            window.removeEventListener("keydown", handleGlobalKeyDown);
            window.removeEventListener("keyup", handleGlobalKeyUp);
        };
    }, [interpreter, isRunning, isWaitingForInput]);

    useEffect(() => {
        const viewport = scrollAreaRef.current?.querySelector("div[data-radix-scroll-area-viewport]");
        if (viewport) viewport.scrollTop = viewport.scrollHeight;
    }, [history]);
    
    const handleCommand = async (command: string) => {
        if (isWaitingForInput && inputResolver.current) {
            const val = command || "";
            const resolve = inputResolver.current;
            inputResolver.current = null;
            setIsWaitingForInput(false);
            resolve(val);
            return;
        }

        if (!command) return;

        if (audioContext?.state === 'suspended') await audioContext.resume();
        setHistory(prev => [...prev, `> ${command}`]);
        if (!interpreter) return;
        const result = await interpreter.addLine(command);
        if (result && (result as any).error) setHistory(prev => [...prev, `?${(result as any).error}`, "Ready"]);
        else if (!command.trim().match(/^\d+/)) {
             const u = command.trim().toUpperCase();
             if (u !== 'RUN' && u !== 'CONT') {
                setHistory(prev => [...prev, "Ready"]);
             }
        }
    };

    const handleRun = async () => {
        if (!interpreter || isRunning) return;
        if (audioContext?.state === 'suspended') await audioContext.resume();
        setIsRunning(true);
        setHistory(prev => [...prev, "> RUN"]);
        await interpreter.run();
        setIsRunning(false);
    };

    const handleCont = async () => {
        if (!interpreter || isRunning) return;
        if (audioContext?.state === 'suspended') await audioContext.resume();
        setIsRunning(true);
        setHistory(prev => [...prev, "> CONT"]);
        try {
            await interpreter.run(true);
        } catch (e: any) {}
        setIsRunning(false);
    };

    const handleStop = () => {
        if (!interpreter) return;
        interpreter.stop(true);
        setIsRunning(false);
        setIsWaitingForInput(false);
        if (inputResolver.current) {
            inputResolver.current("");
            inputResolver.current = null;
        }
    };

    const handleList = () => {
        if (!interpreter) return;
        const list = interpreter.list();
        setHistory(prev => [...prev, "> LIST", ...(list.length ? list : [""]), "Ready"]);
    };

    const handleNew = () => {
        if (!interpreter) return;
        interpreter.clear();
        setHistory(["CPC Locomotive BASIC 1.0", "Ready"]);
    };

    const handleNewWithoutClear = () => {
        if (!interpreter) return;
        interpreter.clear(true);
        setHistory(["CPC Locomotive BASIC 1.0", "Ready"]);
    };

    const handleCls = () => {
        if (!interpreter) return;
        interpreter.cls();
        setHistory(prev => [...prev, "> CLS", "Ready"]);
    };

    const loadScript = async (script: string[], name: string) => {
        if (!interpreter) return;
        handleNewWithoutClear(); 
        for (const line of script) await interpreter.addLine(line);
        setHistory(prev => [...prev, `> LOAD "${name}"`]);
        handleList();
    };

    const handleDskUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            const buffer = ev.target?.result as ArrayBuffer;
            try {
                const entries = getDskDirectory(buffer);
                currentDskBuffer.current = buffer;
                setDskEntries(entries);
                setCurrentDskName(file.name);
                setIsDskOpen(true);
            } catch (err: any) {
                toast({ title: "Disk Error", description: err.message, variant: "destructive" });
            }
        };
        reader.readAsArrayBuffer(file);
    };

    const handleSelectDskFile = async (entry: DskEntry) => {
        if (!currentDskBuffer.current || !interpreter) return;
        try {
            const raw = getFileBuffer(currentDskBuffer.current, entry);
            const content = raw.slice(128);
            const isTokenized = content.length > 0 && content[0] === 0x01;
            const text = isTokenized ? detokenize(raw) : new TextDecoder().decode(content);
            setIsDskOpen(false); handleNewWithoutClear();
            const lines = text.split(/\r?\n/);
            for (const line of lines) {
                const trimmed = line.trim();
                if (/^\d+/.test(trimmed)) await interpreter.addLine(trimmed);
            }
            setHistory(prev => [...prev, `> LOAD "${entry.fullName}"`]);
            handleList();
        } catch (err: any) {
            toast({ title: "Error loading", description: err.message, variant: "destructive" });
        }
    };

    return (
        <Card className="h-full font-code">
            <CardHeader className="py-4">
                <CardTitle className="text-xl flex items-center justify-between">
                    Locomotive BASIC Editor
                    <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={handleCls}>
                            <Eraser className="h-4 w-4 mr-1" /> CLS
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                            <HardDrive className="h-4 w-4 mr-1" /> Load .DSK
                        </Button>
                    </div>
                    <input type="file" ref={fileInputRef} onChange={handleDskUpload} accept=".dsk" className="hidden" />
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="bg-card text-primary rounded-md p-4 h-96 flex flex-col border shadow-inner">
                    <ScrollArea className="flex-1 pr-4" ref={scrollAreaRef}>
                        {history.map((line, idx) => (
                            <pre key={idx} className="whitespace-pre-wrap text-sm leading-relaxed">{line}</pre>
                        ))}
                    </ScrollArea>
                    <div className="flex items-center mt-2 border-t pt-2 border-primary/20">
                        <span className="text-primary mr-2 font-bold">{isWaitingForInput ? '?' : '>'}</span>
                        <Input 
                            value={input} onChange={(e) => setInput(e.target.value)} 
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    handleCommand(input);
                                    setInput("");
                                }
                            }}
                            className="bg-transparent text-primary border-0 focus-visible:ring-0 flex-1 p-0 h-auto font-code"
                            placeholder={isWaitingForInput ? "Enter value..." : (isRunning ? "Running..." : "Type command...")}
                            disabled={isRunning && !isWaitingForInput}
                            autoFocus
                        />
                    </div>
                </div>
                <div className="flex flex-wrap gap-2 mt-4">
                    {isRunning ? (
                        <Button variant="destructive" onClick={handleStop}><Square className="h-4 w-4 mr-1" /> STOP</Button>
                    ) : (
                        <>
                            <Button onClick={handleRun} disabled={!isReady}><Play className="h-4 w-4 mr-1" /> RUN</Button>
                            <Button variant="secondary" onClick={handleCont} disabled={!isReady}><FastForward className="h-4 w-4 mr-1" /> CONT</Button>
                        </>
                    )}
                    <Button onClick={handleList} variant="outline" disabled={isRunning}><Code className="h-4 w-4 mr-1" /> LIST</Button>
                    <Button onClick={handleNew} variant="destructive" disabled={isRunning}><Trash2 className="h-4 w-4 mr-1" /> NEW</Button>
                    <div className="flex-1" />
                    <Button onClick={() => loadScript(inkeyTestScript, "INKEY.BAS")} variant="outline" size="sm"><Calculator className="h-4 w-4 mr-1" /> INKEY TEST</Button>
                    <Button onClick={() => loadScript(inputTestScript, "INPUT.BAS")} variant="outline" size="sm"><User className="h-4 w-4 mr-1" /> INPUT TEST</Button>
                    <Button onClick={() => loadScript(sieveScript, "SIEVE.BAS")} variant="outline" size="sm" className="bg-primary/20"><Calculator className="h-4 w-4 mr-1" /> SIEVE TEST</Button>
                </div>
            </CardContent>
            <DSKExplorer open={isDskOpen} onOpenChange={setIsDskOpen} entries={dskEntries} onSelectFile={handleSelectDskFile} diskName={currentDskName} />
        </Card>
    );
}
