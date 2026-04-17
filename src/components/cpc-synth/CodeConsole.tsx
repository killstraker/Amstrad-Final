"use client";

import { useEffect, useRef, useState } from "react";
import { useSynth } from "./SynthProvider";
import LocomotiveBasicInterpreter from "@/lib/locomotive-basic-interpreter";
import { Button } from "@/components/ui/button";
import { Maximize2, Minimize2 } from "lucide-react";

interface CodeConsoleProps {
  interpreter: LocomotiveBasicInterpreter | null;
}

export default function CodeConsole({ interpreter }: CodeConsoleProps) {
  const { canvasRef } = useSynth();
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in an input/textarea
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
        return;
      }

      if (interpreter) {
        interpreter.setKeyState(e.key, true);

        // Standard keyboard shortcuts should not leak into BASIC buffer
        if (e.ctrlKey || e.metaKey || e.altKey) {
            return;
        }

        // Prevent browser defaults for Amstrad-captured keys
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backspace', 'Tab', ' ', 'Enter'].includes(e.key)) {
          e.preventDefault();
        }
        
        interpreter.handleKeyDown(e);
      }
    };

    const handleGlobalKeyUp = (e: KeyboardEvent) => {
      if (interpreter) {
        interpreter.setKeyState(e.key, false);
      }
    };

    const handlePaste = (e: ClipboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
        return;
      }
      
      const text = e.clipboardData?.getData('text');
      if (text && interpreter) {
        e.preventDefault();
        interpreter.handlePaste(text);
      }
    };

    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    window.addEventListener("keyup", handleGlobalKeyUp);
    window.addEventListener("paste", handlePaste);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    
    return () => {
      window.removeEventListener("keydown", handleGlobalKeyDown);
      window.removeEventListener("keyup", handleGlobalKeyUp);
      window.removeEventListener("paste", handlePaste);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, [interpreter]);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch((err) => {
        console.error(`Error attempting to enable full-screen mode: ${err.message}`);
      });
    } else {
      document.exitFullscreen();
    }
  };

  return (
    <div 
      ref={containerRef}
      className="emulator-container relative aspect-[4/3] w-full max-w-full overflow-hidden bg-[#0000FF] p-0 m-0 border-8 border-[#333] shadow-[0_20px_50px_rgba(0,0,0,0.5)] rounded-xl group"
    >
      <canvas 
        id="monitor-canvas"
        ref={canvasRef} 
        width={640} 
        height={400} 
        className="w-full h-full object-fill block p-0 m-0"
        style={{ imageRendering: 'pixelated', backgroundColor: '#0000FF' }}
        tabIndex={0}
        onClick={() => canvasRef.current?.focus()}
      />
      
      {/* Subtle Scanline overlay */}
      <div className="absolute inset-0 pointer-events-none opacity-10 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.1)_50%)] bg-[length:100%_4px] z-50"></div>

      {/* Fullscreen Toggle Button */}
      <Button
        variant="ghost"
        size="icon"
        className="absolute top-4 right-4 z-[60] opacity-0 group-hover:opacity-100 transition-opacity bg-black/40 hover:bg-black/60 text-white border border-white/20"
        onClick={toggleFullscreen}
      >
        {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
      </Button>
    </div>
  );
}
