"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DskEntry } from "@/lib/dsk-parser";
import { FileCode, Binary, FileText, HardDrive, AlertCircle } from "lucide-react";

interface DSKExplorerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entries: DskEntry[];
  onSelectFile: (entry: DskEntry) => void;
  diskName: string;
}

export default function DSKExplorer({ open, onOpenChange, entries, onSelectFile, diskName }: DSKExplorerProps) {
  const getFileIcon = (ext: string) => {
    const e = ext.toUpperCase();
    if (e === 'BAS') return <FileCode className="h-4 w-4 text-primary" />;
    if (e === 'TXT') return <FileText className="h-4 w-4 text-muted-foreground" />;
    return <Binary className="h-4 w-4 text-accent-foreground" />;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl font-code">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <HardDrive className="h-5 w-5 text-primary" />
            <DialogTitle>Disk Explorer: {diskName}</DialogTitle>
          </div>
          <DialogDescription>
            Select a file to load. Binary games (.BIN) cannot be executed, but BASIC programs (.BAS) can be listed.
          </DialogDescription>
        </DialogHeader>
        
        <div className="border rounded-md mt-4">
          <ScrollArea className="h-[300px]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[50px]"></TableHead>
                  <TableHead>Filename</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-12 text-muted-foreground">
                      <div className="flex flex-col items-center gap-2">
                        <AlertCircle className="h-8 w-8 opacity-20" />
                        <p>No valid AMSDOS files found on this disk image.</p>
                        <p className="text-[10px]">The disk might be in a non-standard format or corrupted.</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  entries.map((entry, i) => (
                    <TableRow key={`${entry.fullName}-${i}`}>
                      <TableCell>{getFileIcon(entry.extension)}</TableCell>
                      <TableCell className="font-bold">{entry.filename}</TableCell>
                      <TableCell>{entry.extension}</TableCell>
                      <TableCell className="text-right">
                        <Button 
                          variant="outline" 
                          size="sm" 
                          onClick={() => onSelectFile(entry)}
                          disabled={entry.extension.toUpperCase() !== 'BAS'}
                        >
                          {entry.extension.toUpperCase() === 'BAS' ? 'View/Load' : 'System Only'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </ScrollArea>
        </div>
        
        <DialogFooter className="sm:justify-start">
          <p className="text-[10px] text-muted-foreground mt-2">
            AMSDOS Directory Format detected. Binary BASIC files will be automatically de-tokenized.
          </p>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
