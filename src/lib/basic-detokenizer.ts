/**
 * @fileOverview A robust de-tokenizer for Amstrad Locomotive BASIC binary files.
 * Based on the documented binary format of AMSDOS BASIC files.
 */

const TOKENS: Record<number, string> = {
  0x01: ':', 0x02: ';', 0x03: ',', 0x0E: '>', 0x0F: '=', 0x10: '<', 0x11: '+', 0x12: '-', 0x13: '*', 0x14: '/', 0x15: '^',
  0x16: 'AND', 0x17: 'OR', 0x18: 'XOR', 0x19: 'NOT',
  0x80: 'AFTER', 0x81: 'AUTO', 0x82: 'BORDER', 0x83: 'CALL', 0x84: 'CAT', 0x85: 'CHAIN', 0x86: 'CLEAR', 0x87: 'CLS', 0x88: 'CONT', 0x89: 'DATA', 
  0x8A: 'DEF', 0x8B: 'DEFINT', 0x8C: 'DEFREAL', 0x8D: 'DEFSTR', 0x8E: 'DEG', 0x8F: 'DELETE', 0x90: 'DIM', 0x91: 'DRAW', 0x92: 'DRAWR', 0x93: 'EDIT', 
  0x94: 'ELSE', 0x95: 'END', 0x96: 'ENT', 0x97: 'ENV', 0x98: 'ERASE', 0x99: 'ERROR', 0x9A: 'EVERY', 0x9B: 'FOR', 0x9C: 'GOSUB', 0x9D: 'GOTO', 
  0x9E: 'IF', 0x9F: 'INK', 0xA0: 'INPUT', 0xA1: 'KEY', 0xA2: 'LET', 0xA3: 'LINE', 0xA4: 'LIST', 0xA5: 'LOAD', 0xA6: 'LOCATE', 0xA7: 'MODE', 
  0xA8: 'MOVE', 0xA9: 'MOVER', 0xAA: 'NEXT', 0xAB: 'NEW', 0xAC: 'ON', 0xAD: 'ONBREAK', 0xAE: 'PAPER', 0xAF: 'PEN', 0xB0: 'PLOT', 0xB1: 'PLOTR', 
  0xB2: 'POKE', 0xB3: 'PRINT', 0xB4: 'RAD', 0xB5: 'RAD', 0xB6: 'RELEASE', 0xB7: 'REM', 0xB8: 'RENUM', 0xB9: 'RESTORE', 0xBA: 'RESUME', 
  0xBB: 'RETURN', 0xBC: 'RUN', 0xBD: 'SAVE', 0xBE: 'SPEED', 0xBF: 'STOP', 0xC0: 'SYMBOL', 0xC1: 'TAG', 0xC2: 'TAGOFF', 0xC3: 'TROFF', 
  0xC4: 'TRON', 0xC5: 'WAIT', 0xC6: 'WEND', 0xC7: 'WHILE', 0xC8: 'WIDTH', 0xC9: 'WINDOW', 0xCA: 'WRITE', 0xCB: 'ZONE', 0xCC: 'DI', 0xCD: 'EI',
  0xFF: 'MATH' 
};

const MATH_TOKENS: Record<number, string> = {
  0x00: 'ABS', 0x01: 'ASC', 0x02: 'ATN', 0x03: 'CHR$', 0x04: 'CINT', 0x05: 'COS', 0x06: 'CREAL', 0x07: 'EXP', 0x08: 'FIX', 0x09: 'FRE',
  0x0A: 'INKEY', 0x0B: 'INKEY$', 0x0C: 'INP', 0x0D: 'INT', 0x0E: 'JOY', 0x0F: 'LEN', 0x10: 'LOG', 0x11: 'LOG10', 0x12: 'LOWER$',
  0x13: 'PEEK', 0x14: 'PI', 0x15: 'POS', 0x16: 'RND', 0x17: 'SGN', 0x18: 'SIN', 0x19: 'SPACE$', 0x1A: 'SQ', 0x1B: 'SQR', 0x1C: 'STR$',
  0x1D: 'TAN', 0x1E: 'UNT', 0x1F: 'UPPER$', 0x20: 'VAL', 0x21: 'VPOS', 0x22: 'STRING$', 0x23: 'INSTR', 0x24: 'COPY$', 0x25: 'LEFT$',
  0x26: 'MID$', 0x27: 'RIGHT$'
};

export function detokenize(buffer: Uint8Array): string {
    let output = "";
    // Skip 128-byte AMSDOS header
    let ptr = buffer.length > 128 ? 128 : 0;
    
    // BASIC programs start with 0x01 marker byte
    if (ptr < buffer.length && buffer[ptr] === 0x01) {
        ptr++;
    }

    while (ptr < buffer.length - 2) {
        const nextRelOffset = buffer[ptr] | (buffer[ptr + 1] << 8);
        if (nextRelOffset === 0) break;

        const currentLineStart = ptr;
        const lineNumber = buffer[ptr + 2] | (buffer[ptr + 3] << 8);
        output += `${lineNumber} `;

        let linePtr = ptr + 4;
        const lineEnd = currentLineStart + nextRelOffset;

        while (linePtr < lineEnd) {
            const byte = buffer[linePtr];
            if (byte === 0x00) break; // End of statement marker

            if (byte === 0xFF) {
                const mathToken = buffer[linePtr + 1];
                output += (MATH_TOKENS[mathToken] || `MATH_${mathToken}`);
                linePtr += 2;
            } else if (byte >= 0x1C && byte <= 0x1D) {
                // Constants storage (2 bytes for int, 5 for float)
                linePtr += 6;
            } else if (byte === 0x0B || byte === 0x19 || byte === 0x16) {
                const val = buffer[linePtr + 1] | (buffer[linePtr + 2] << 8);
                output += val.toString();
                linePtr += 3;
            } else if (byte === 0x1A) {
                output += buffer[linePtr + 1].toString();
                linePtr += 2;
            } else if (byte >= 0x80) {
                output += (TOKENS[byte] || `[${byte.toString(16).toUpperCase()}]`);
                linePtr++;
            } else if (TOKENS[byte]) {
                output += TOKENS[byte];
                linePtr++;
            } else if (byte >= 32 && byte <= 126) {
                output += String.fromCharCode(byte);
                linePtr++;
            } else {
                linePtr++;
            }
        }
        output += "\n";
        ptr = currentLineStart + nextRelOffset;
    }

    return output.trim() || "10 REM Empty Program";
}