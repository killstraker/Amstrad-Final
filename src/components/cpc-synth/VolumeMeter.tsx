
"use client";

import { useEffect, useRef } from "react";
import { useSynth } from "./SynthProvider";

export default function VolumeMeter() {
    const { analyserNode } = useSynth();
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        if (!analyserNode || !canvasRef.current) return;

        const canvas = canvasRef.current;
        const canvasCtx = canvas.getContext("2d");
        if (!canvasCtx) return;
        
        const bufferLength = analyserNode.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);

        let animationFrameId: number;
        
        const draw = () => {
            animationFrameId = requestAnimationFrame(draw);
            
            analyserNode.getByteFrequencyData(dataArray);

            // Clear with a slight fade effect for "retro phosphor" feel
            canvasCtx.fillStyle = "rgba(0, 0, 128, 0.4)"; 
            canvasCtx.fillRect(0, 0, canvas.width, canvas.height);

            // Calculate average volume (RMS-ish)
            let sum = 0;
            for(let i = 0; i < bufferLength; i++) {
                sum += dataArray[i];
            }
            const avg = sum / bufferLength;

            // Map average to canvas width
            const barWidth = (avg / 128) * canvas.width; // 128 is a good sensitivity peak

            // Draw primary level
            canvasCtx.fillStyle = "hsl(var(--primary))";
            canvasCtx.fillRect(0, 0, Math.min(barWidth, canvas.width), canvas.height);
            
            // Draw "Peak" flicker
            if (barWidth > canvas.width * 0.8) {
                canvasCtx.fillStyle = "white";
                canvasCtx.fillRect(canvas.width - 5, 0, 5, canvas.height);
            }
        };

        draw();

        return () => {
            cancelAnimationFrame(animationFrameId);
        };

    }, [analyserNode]);

    if (!analyserNode) return (
      <div className="w-[100px] h-[10px] rounded-sm border border-primary/20 bg-primary/5" />
    );

    return (
      <div className="relative">
        <canvas 
          ref={canvasRef} 
          width="100" 
          height="12" 
          className="rounded-sm border border-primary/50 bg-[#000080] shadow-[0_0_5px_rgba(131,204,255,0.3)]" 
        />
        {/* Decorative Grid Overlays */}
        <div className="absolute inset-0 pointer-events-none flex justify-between px-2">
           <div className="w-[1px] h-full bg-primary/20"></div>
           <div className="w-[1px] h-full bg-primary/20"></div>
           <div className="w-[1px] h-full bg-primary/20"></div>
        </div>
      </div>
    );
}
