/**
 * @fileOverview A utility for parsing Amstrad CPC .DSK (Disk Image) files.
 * It handles "MV - CPC" (standard) and "EXTENDED" formats.
 */

export interface DskEntry {
    filename: string;
    extension: string;
    fullName: string;
    isDeleted: boolean;
    user: number;
    blocks: number[];
    fileSize: number;
}

/**
 * Parses the directory of an AMSDOS formatted .DSK image.
 */
export function getDskDirectory(buffer: ArrayBuffer): DskEntry[] {
    const view = new DataView(buffer);
    const decoder = new TextDecoder();
    
    const signature = decoder.decode(buffer.slice(0, 8));
    if (!signature.startsWith("MV - CPC") && !signature.startsWith("EXTENDED")) {
        throw new Error("Invalid DSK signature. Only 'MV - CPC' and 'EXTENDED' formats are supported.");
    }

    const trackOffsets = getTrackOffsets(buffer);
    let entries: DskEntry[] = [];
    
    // Try Track 0 first (DATA format)
    if (trackOffsets[0] !== undefined) {
        entries = [...entries, ...parseDirectoryAt(view, trackOffsets[0] + 0x100)];
    }
    
    // Try Track 2 (SYSTEM format)
    if (entries.length < 2 && trackOffsets[2] !== undefined) {
        entries = [...entries, ...parseDirectoryAt(view, trackOffsets[2] + 0x100)];
    }

    const uniqueEntries: DskEntry[] = [];
    const seen = new Set<string>();
    
    for (const entry of entries) {
        if (!entry.isDeleted && !seen.has(entry.fullName)) {
            uniqueEntries.push(entry);
            seen.add(entry.fullName);
        }
    }

    return uniqueEntries;
}

function getTrackOffsets(buffer: ArrayBuffer): number[] {
    const view = new DataView(buffer);
    const decoder = new TextDecoder();
    const signature = decoder.decode(buffer.slice(0, 8));
    const trackCount = view.getUint8(0x30);
    const offsets: number[] = [];

    let currentOffset = 0x100;

    if (signature.startsWith("MV - CPC")) {
        const trackSize = view.getUint16(0x32, true);
        for (let i = 0; i < trackCount; i++) {
            offsets.push(currentOffset);
            currentOffset += trackSize;
        }
    } else {
        for (let i = 0; i < trackCount; i++) {
            offsets.push(currentOffset);
            const sizeHighByte = view.getUint8(0x34 + i);
            currentOffset += sizeHighByte * 256;
        }
    }
    return offsets;
}

function parseDirectoryAt(view: DataView, startOffset: number): DskEntry[] {
    const entries: DskEntry[] = [];
    const entrySize = 32;
    const maxEntries = 64; 

    for (let i = 0; i < maxEntries; i++) {
        const offset = startOffset + (i * entrySize);
        if (offset + entrySize > view.byteLength) break;

        const user = view.getUint8(offset);
        if (user === 0xE5) continue; 
        if (user > 15) continue; 

        let filename = "";
        for (let j = 0; j < 8; j++) {
            const char = view.getUint8(offset + 1 + j) & 0x7F;
            if (char >= 32 && char <= 126) filename += String.fromCharCode(char);
        }
        filename = filename.trim();

        let extension = "";
        for (let j = 0; j < 3; j++) {
            const char = view.getUint8(offset + 9 + j) & 0x7F;
            if (char >= 32 && char <= 126) extension += String.fromCharCode(char);
        }
        extension = extension.trim();

        const blocks: number[] = [];
        for (let j = 0; j < 16; j++) {
            const block = view.getUint8(offset + 16 + j);
            if (block > 0) blocks.push(block);
        }

        const records = view.getUint8(offset + 15);
        const fileSize = records * 128;

        if (filename.length > 0) {
            entries.push({
                filename,
                extension,
                fullName: `${filename}.${extension}`,
                isDeleted: false,
                user,
                blocks,
                fileSize
            });
        }
    }
    return entries;
}

export function getFileBuffer(dskBuffer: ArrayBuffer, entry: DskEntry): Uint8Array {
    const trackOffsets = getTrackOffsets(dskBuffer);
    const sectorsPerBlock = 2; 
    const sectorsPerTrack = 9;
    const sectorSize = 512;
    
    const chunks: Uint8Array[] = [];

    for (const block of entry.blocks) {
        const startLogicalSector = block * sectorsPerBlock;
        for (let s = 0; s < sectorsPerBlock; s++) {
            const logicalSector = startLogicalSector + s;
            const track = Math.floor(logicalSector / sectorsPerTrack);
            const sectorInTrack = logicalSector % sectorsPerTrack;
            const trackBase = trackOffsets[track];
            if (trackBase === undefined) continue;
            const offset = trackBase + 0x100 + (sectorInTrack * sectorSize);
            if (offset + sectorSize <= dskBuffer.byteLength) {
                chunks.push(new Uint8Array(dskBuffer.slice(offset, offset + sectorSize)));
            }
        }
    }

    const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
    const combined = new Uint8Array(totalLength);
    let currentPos = 0;
    for (const chunk of chunks) {
        combined.set(chunk, currentPos);
        currentPos += chunk.length;
    }
    
    if (combined.length > 128) {
        const actualLength = combined[64] | (combined[65] << 8) | (combined[66] << 16);
        if (actualLength > 0 && actualLength < combined.length) {
            return combined.slice(0, 128 + actualLength);
        }
    }
    
    return combined;
}