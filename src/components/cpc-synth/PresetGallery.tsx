
"use client";

import { useEffect, useState, useMemo } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Card, CardFooter, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SoundPreset } from "@/lib/types";
import { useSynth } from "./SynthProvider";
import { Play } from "lucide-react";
import { Skeleton } from "../ui/skeleton";
import { useFirestore, useCollection } from "@/firebase";
import { collection, query, orderBy, limit } from "firebase/firestore";

interface PresetGalleryProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLoad: (preset: { volume: number; noise: number }) => void;
}

export default function PresetGallery({ open, onOpenChange, onLoad }: PresetGalleryProps) {
  const db = useFirestore();
  const { bridge } = useSynth();

  const presetsQuery = useMemo(() => {
    if (!db) return null;
    return query(collection(db, "soundPresets"), orderBy("createdAt", "desc"), limit(50));
  }, [db]);

  const { data: presets, loading, error } = useCollection<SoundPreset>(presetsQuery);

  const playPreset = (preset: SoundPreset) => {
    bridge?.executeSound({
      channel: 1,
      period: 142, // Default to A4
      duration: 50,
      volume: preset.volume,
      noise: preset.noise > 0 ? preset.noise : undefined,
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Sound Preset Gallery</SheetTitle>
          <SheetDescription>
            Explore and load sounds saved by the community.
          </SheetDescription>
        </SheetHeader>
        <ScrollArea className="h-[calc(100vh-8rem)] pr-4 mt-4">
          <div className="grid gap-4">
            {loading && Array.from({ length: 3 }).map((_, i) => (
                <Card key={i}>
                    <CardHeader>
                        <Skeleton className="h-5 w-3/4" />
                        <Skeleton className="h-4 w-1/2" />
                    </CardHeader>
                     <CardFooter className="flex justify-between">
                        <Skeleton className="h-10 w-20" />
                        <Skeleton className="h-10 w-10" />
                     </CardFooter>
                </Card>
            ))}
            {error && <p className="text-destructive text-center py-8">Error loading presets: {error.message}</p>}
            {!loading && !error && (!presets || presets.length === 0) && (
              <p className="text-muted-foreground text-center py-8">No presets found yet. Be the first to save one!</p>
            )}
            {!loading && presets && presets.map((preset) => (
              <Card key={preset.id}>
                <CardHeader>
                  <CardTitle>{preset.name}</CardTitle>
                  <CardDescription>Volume: {preset.volume}, Noise: {preset.noise}</CardDescription>
                </CardHeader>
                <CardFooter className="flex justify-between">
                  <Button onClick={() => onLoad(preset)}>Load</Button>
                  <Button variant="ghost" size="icon" onClick={() => playPreset(preset)}>
                    <Play className="h-4 w-4" />
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
