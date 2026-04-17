'use client';

import VolumeMeter from "./VolumeMeter";

export default function Header() {
  return (
    <header className="flex items-center justify-between border-b border-primary/20 pb-4">
      <div className="flex flex-col">
        <h1 className="font-headline text-2xl font-bold text-primary md:text-3xl tracking-tight">
          BO-CPC <span className="text-primary/50 text-xl font-code">AMSTRAD</span>
        </h1>
        <p className="text-[10px] uppercase font-code tracking-[0.3em] text-muted-foreground">
          Locomotive BASIC 1.1 Virtual Station
        </p>
      </div>
      <div className="flex items-center gap-6">
        <div className="hidden md:flex flex-col items-end">
          <span className="text-[10px] font-bold text-primary uppercase mb-1">Output Level</span>
          <VolumeMeter />
        </div>
        <div className="rounded-md border-2 border-primary px-4 py-1.5 bg-primary/10 shadow-[0_0_15px_rgba(131,204,255,0.3)]">
          <span className="text-sm font-bold text-primary uppercase font-code tracking-tighter">
            CPC 6128 v1.9
          </span>
        </div>
      </div>
    </header>
  );
}
