"use client";

import { useState, useEffect } from "react";
import { useSynth } from "./SynthProvider";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const registerInfo = [
  { name: "R0", desc: "A Tone Fine", bits: 8 },
  { name: "R1", desc: "A Tone Coarse", bits: 4 },
  { name: "R2", desc: "B Tone Fine", bits: 8 },
  { name: "R3", desc: "B Tone Coarse", bits: 4 },
  { name: "R4", desc: "C Tone Fine", bits: 8 },
  { name: "R5", desc: "C Tone Coarse", bits: 4 },
  { name: "R6", desc: "Noise Period", bits: 5 },
  { name: "R7", desc: "Mixer Ctrl", bits: 8 },
  { name: "R8", desc: "A Volume", bits: 5 },
  { name: "R9", desc: "B Volume", bits: 5 },
  { name: "R10", desc: "C Volume", bits: 5 },
  { name: "R11", desc: "Env Fine", bits: 8 },
  { name: "R12", desc: "Env Coarse", bits: 8 },
  { name: "R13", desc: "Env Shape", bits: 4 },
];

const formatBinary = (value: number, bits: number) => {
  return value.toString(2).padStart(bits, "0");
};

const formatHex = (value: number) => {
  return `&${value.toString(16).toUpperCase().padStart(2, "0")}`;
};

export default function CPCLearningCenter() {
  const { registers, recentlyUpdated } = useSynth();

  return (
    <Card className="h-full border-0 shadow-none bg-transparent">
      <CardHeader className="px-4 py-4">
        <CardTitle className="text-lg uppercase tracking-tight">AY-3-8910 Status</CardTitle>
        <CardDescription className="text-[10px] uppercase">
          Real-time PSG register readout.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto text-[10px] font-code">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent border-primary/10">
                <TableHead className="h-8 px-4 text-primary">Reg</TableHead>
                <TableHead className="h-8 px-4 text-primary">Val</TableHead>
                <TableHead className="h-8 px-4 text-right text-primary">Binary</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {registerInfo.map((reg, index) => (
                <TableRow 
                  key={reg.name} 
                  className={cn(
                    "h-6 transition-colors duration-300 border-primary/5", 
                    recentlyUpdated.includes(index) ? 'bg-primary/20' : 'bg-transparent'
                  )}
                >
                  <TableCell className="px-4 py-1 font-bold">{reg.name}</TableCell>
                  <TableCell className="px-4 py-1">{formatHex(registers[index])}</TableCell>
                  <TableCell className="px-4 py-1 text-right">{formatBinary(registers[index], reg.bits)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="p-4 mt-2 border-t border-primary/10">
          <p className="text-[9px] text-muted-foreground leading-relaxed">
            SYSTEM ADDRESS: &F4XX (Control) / &F6XX (Data)<br/>
            CLOCK RATE: 1.000 MHz (Internal)
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
