'use client';

import CPCSoundBridge from './cpc-sound-bridge';

/**
 * Standard Locomotive BASIC 1.1 Error Codes
 */
const BASIC_ERRORS: Record<number, string> = {
    1: "Unexpected NEXT",
    2: "Syntax Error",
    3: "Unexpected RETURN",
    4: "DATA exhausted",
    5: "Improper argument",
    6: "Overflow",
    7: "Memory full",
    8: "Line does not exist",
    9: "Subscript out of range",
    10: "Array already dimensioned",
    11: "Division by zero",
    12: "Invalid direct command",
    13: "Type mismatch",
    14: "String too long",
    17: "Can't CONT",
    22: "Unexpected WEND",
    23: "WEND missing",
    26: "Break",
    28: "File already exists",
    30: "End of file",
    31: "File not found"
};

const CPC_COLORS = [
    '#000000', '#000080', '#0000FF', '#800000', '#800080', '#8000FF', '#FF0000', '#FF0080', '#FF00FF',
    '#008000', '#008080', '#0080FF', '#800000', '#808080', '#8080FF', '#FF8000', '#FF8080', '#FF80FF',
    '#00FF00', '#00FF80', '#00FFFF', '#80FF00', '#80FF80', '#80FFFF', '#FFFF00', '#FFFF80', '#FFFFFF'
];

interface ForLoopState {
    varName: string;
    end: number;
    step: number;
    lineIdx: number;
    stmtIdx: number;
}

class LocomotiveBasicInterpreter {
    private soundBridge: CPCSoundBridge;
    private canvasRef?: React.RefObject<HTMLCanvasElement | null>;
    private printHistory: (text: string) => void;
    private onStateUpdate?: (updates: any) => void;
    private onInputRequest?: (prompt: string) => Promise<string>;
    
    public commandBuffer: string = "";
    public isWaitingForInput: boolean = false;
    
    public programLines: Map<number, string> = new Map(); 
    private variables: Map<string, any> = new Map(); 
    private arrays: Map<string, any[]> = new Map();
    private pressedKeys: Set<string> = new Set(); 

    private palette: { c1: number, c2: number }[] = new Array(16).fill(0).map((_, i) => ({ c1: i, c2: i }));
    private penIdx: number = 1; 
    private paperIdx: number = 0; 
    private cursorX: number = 1;
    private cursorY: number = 1;
    private grX: number = 0;
    private grY: number = 0;
    private originX: number = 0;
    private originY: number = 0;
    private mode: number = 1; 
    
    private windowLeft: number = 1;
    private windowRight: number = 40;
    private windowTop: number = 1;
    private windowBottom: number = 25;
    private isTagEnabled: boolean = false;
    private angleMode: 'DEG' | 'RAD' = 'DEG';

    private flashPhase: number = 0;
    private flashTimeout: NodeJS.Timeout | null = null;

    public isRunning = false;
    private lineIdx: number = 0;
    private stmtIdx: number = 0;
    private currentRunningLineNumber: number | null = null;
    private displayList: any[] = []; 
    private screenBuffer: string[][] = [];
    private forStack: ForLoopState[] = [];

    // DATA handling
    private dataValues: { val: any, line: number }[] = [];
    private dataPointer: number = 0;

    // Input handling
    private inputResolve?: (value: string) => void;

    // Sound handling
    private soundQueues: Map<number, any[]> = new Map([[1,[]], [2,[]], [4,[]]]);
    private channelBusy: Map<number, boolean> = new Map([[1,false],[2,false],[4,false]]);
    private releaseFlags: Set<number> = new Set();

    private gosubStack: { lineIdx: number, stmtIdx: number }[] = [];

    constructor(
        soundBridge: CPCSoundBridge, 
        print: (text: string) => void, 
        onStateUpdate?: (updates: any) => void, 
        canvasRef?: React.RefObject<HTMLCanvasElement | null>,
        onInputRequest?: (prompt: string) => Promise<string>
    ) {
        this.soundBridge = soundBridge;
        this.printHistory = print;
        this.onStateUpdate = onStateUpdate;
        this.canvasRef = canvasRef;
        this.onInputRequest = onInputRequest;
        
        this.initPalette();
        this.penIdx = 1; 
        this.paperIdx = 0; 

        this.screenBuffer = Array.from({ length: 27 }, () => new Array(81).fill(" "));
        
        this.initFlashTimer();
    }

    public start() {
        this.cls();
        this.printDirect("Amstrad 128K Microcomputer  (v3)");
        this.newline();
        this.printDirect("(c)1985 Amstrad Consumer Electronics plc");
        this.printDirect("        and Locomotive Software Ltd.");
        this.newline();
        this.printDirect("BASIC 1.1");
        this.newline();
        this.printDirect("Ready");
        this.render();
    }

    public stop(isManual: boolean = false) {
        this.isRunning = false;
        this.isWaitingForInput = false;
        if (isManual) {
            this.newline();
            this.printDirect("Break");
            this.printDirect("Ready");
        }
    }

    private initFlashTimer() {
        if (this.flashTimeout) clearTimeout(this.flashTimeout);
        const scheduleNext = () => {
            this.flashTimeout = setTimeout(() => {
                this.flashPhase = 1 - this.flashPhase;
                this.render();
                scheduleNext();
            }, 500);
        };
        scheduleNext();
    }

    private initPalette() {
        this.palette[0] = { c1: 2, c2: 2 };   // Blue
        this.palette[1] = { c1: 24, c2: 24 }; // Yellow
        this.palette[2] = { c1: 26, c2: 26 }; // White
        this.palette[3] = { c1: 6, c2: 6 };   // Red
        this.palette[4] = { c1: 20, c2: 20 }; // Cyan
        this.palette[5] = { c1: 0, c2: 0 };   // Black
        this.palette[6] = { c1: 1, c2: 1 };   // Navy
        this.palette[7] = { c1: 8, c2: 8 };   // Purple
        this.palette[8] = { c1: 10, c2: 10 }; // Sky Blue
        this.palette[9] = { c1: 12, c2: 12 }; // Maroon
        this.palette[10] = { c1: 14, c2: 14 }; // Magenta
        this.palette[11] = { c1: 16, c2: 16 }; // Orange
        this.palette[12] = { c1: 18, c2: 18 }; // Green
        this.palette[13] = { c1: 22, c2: 22 }; // Lime
        this.palette[14] = { c1: 25, c2: 25 }; // Pastel Yellow
        this.palette[15] = { c1: 2, c2: 2 };   // Blue
    }

    private getColor(idx: number): string {
        const safeIdx = ((Math.floor(idx || 0) % 16) + 16) % 16;
        const p = this.palette[safeIdx];
        if (!p) return CPC_COLORS[0];
        const colorIdx = this.flashPhase === 0 ? p.c1 : p.c2;
        return CPC_COLORS[colorIdx % 27];
    }

    private render() {
        const ctx = this.canvasRef?.current?.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = this.getColor(this.paperIdx);
        ctx.fillRect(0, 0, 640, 400);
        
        ctx.save();
        const cols = this.mode === 0 ? 20 : (this.mode === 1 ? 40 : 80);
        const cellH = 400 / 25;
        const charW = 640 / cols;

        for (const op of this.displayList) {
            if (op.type === 'text') {
                if (op.paper !== undefined) {
                    ctx.fillStyle = this.getColor(op.paper);
                    ctx.fillRect(op.x, op.y - op.h, 640 / (this.mode === 0 ? 20 : (this.mode === 1 ? 40 : 80)), op.h);
                }
                ctx.fillStyle = this.getColor(op.pen);
                // Use VT323 for authentic retro look
                ctx.font = `${op.h * 1.1}px "VT323", monospace`; 
                ctx.textBaseline = 'bottom';
                ctx.fillText(op.txt, op.x, op.y);
            } else if (op.type === 'pixel') {
                ctx.fillStyle = this.getColor(op.pen);
                const w = this.mode === 0 ? 4 : (this.mode === 1 ? 2 : 1);
                const h = 2;
                const px = Math.floor(op.x / w) * w;
                const py = Math.floor(op.y / h) * h;
                ctx.fillRect(px, 399 - py - (h - 1), w, h);
            } else if (op.type === 'line') {
                ctx.strokeStyle = this.getColor(op.pen);
                ctx.lineWidth = this.mode === 0 ? 4 : (this.mode === 1 ? 2 : 1);
                ctx.lineCap = "square";
                ctx.beginPath();
                ctx.moveTo(op.x1, 399 - op.y1);
                ctx.lineTo(op.x2, 399 - op.y2);
                ctx.stroke();
            } else if (op.type === 'circle') {
                ctx.strokeStyle = this.getColor(op.pen);
                ctx.lineWidth = this.mode === 0 ? 4 : (this.mode === 1 ? 2 : 1);
                ctx.beginPath();
                ctx.arc(op.x, 399 - op.y, op.r, 0, 2 * Math.PI);
                ctx.stroke();
            }
        }

        if (!this.isRunning || this.isWaitingForInput) {
            const cursorXPos = (this.cursorX - 1) * charW;
            const cursorYPos = this.cursorY * cellH;
            if (this.flashPhase === 0) {
                ctx.fillStyle = this.getColor(this.penIdx);
                ctx.fillRect(cursorXPos, cursorYPos - cellH + 2, charW, cellH - 2);
            }
        }
        ctx.restore();
    }

    private newline() {
        this.cursorX = this.windowLeft;
        this.cursorY++;
        if (this.cursorY > this.windowBottom) {
            this.scrollWindow();
            this.cursorY = this.windowBottom;
        }
    }

    public printDirect(text: string, withNewline: boolean = true) {
        if (this.isTagEnabled) {
            this.printTag(text);
            return;
        }

        const cols = this.mode === 0 ? 20 : (this.mode === 1 ? 40 : 80);
        const cellH = 400 / 25;
        const charW = 640 / cols;

        for (const char of text) {
            if (char === '\u0007' || char.charCodeAt(0) === 7) {
                this.soundBridge.emergencyBeep(440, 0.2);
                continue;
            }

            if (this.cursorY >= 1 && this.cursorY <= 25 && this.cursorX >= 1 && this.cursorX <= cols) {
                this.screenBuffer[this.cursorY][this.cursorX] = char;
            }

            const x = (this.cursorX - 1) * charW;
            const y = this.cursorY * cellH;
            this.displayList = this.displayList.filter(op => !(Math.abs(op.x - x) < 0.1 && Math.abs(op.y - y) < 0.1));
            this.displayList.push({ type: 'text', txt: char, x, y, pen: this.penIdx, paper: this.paperIdx, h: cellH });
            this.cursorX++;
            if (this.cursorX > cols) this.newline();
        }
        if (withNewline) this.newline();
        this.render();
    }

    private printTag(text: string) {
        const cellH = 400 / 25;
        const cols = this.mode === 0 ? 20 : (this.mode === 1 ? 40 : 80);
        const charW = 640 / cols;

        for (const char of text) {
            if (char === '\u0007' || char.charCodeAt(0) === 7) {
                this.soundBridge.emergencyBeep(440, 0.2);
                continue;
            }

            this.displayList.push({ 
                type: 'text', 
                txt: char, 
                x: this.grX + this.originX, 
                y: this.grY + this.originY, 
                pen: this.penIdx, 
                h: cellH 
            });
            this.grX += charW;
        }
        this.render();
    }

    private testPixel(x: number, y: number): number {
        // Naive check of display list in reverse
        for (let i = this.displayList.length - 1; i >= 0; i--) {
            const op = this.displayList[i];
            if (op.type === 'pixel') {
                if (Math.abs(op.x - x) < 0.5 && Math.abs(op.y - y) < 0.5) return op.pen;
            }
        }
        return this.paperIdx;
    }

    private scrollWindow() {
        const cellH = 400 / 25;
        this.displayList = this.displayList.filter(op => {
            if (op.type === 'text') {
                op.y -= cellH;
                return op.y > cellH; 
            }
            return true;
        });

        for (let y = 1; y < 25; y++) {
            this.screenBuffer[y] = [...this.screenBuffer[y + 1]];
        }
        this.screenBuffer[25].fill(" ");
    }

    public setKeyState(key: string, isPressed: boolean) {
        const k = key.toUpperCase();
        if (isPressed) this.pressedKeys.add(k);
        else this.pressedKeys.delete(k);
    }

    public pushKey(key: string) {
        this.pressedKeys.add(key.toUpperCase());
        setTimeout(() => this.pressedKeys.delete(key.toUpperCase()), 100);
    }

    public handleKeyDown(e: KeyboardEvent) {
        if (this.isRunning && !this.isWaitingForInput) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        
        if (e.key === "Enter") {
            const cmd = this.commandBuffer;
            this.commandBuffer = "";
            this.printDirect("");
            if (this.isWaitingForInput) {
                this.isWaitingForInput = false;
                this.inputResolve?.(cmd);
            } else {
                this.addLine(cmd);
            }
        } else if (e.key === "Backspace") {
            if (this.commandBuffer.length > 0) {
                this.commandBuffer = this.commandBuffer.slice(0, -1);
                this.displayList.pop();
                const cols = this.mode === 0 ? 20 : (this.mode === 1 ? 40 : 80);
                this.cursorX--;
                if (this.cursorX < 1) {
                  this.cursorY--;
                  this.cursorX = cols;
                }
                if (this.cursorX >= 1 && this.cursorY >= 1 && this.cursorY <= 25) {
                    this.screenBuffer[this.cursorY][this.cursorX] = " ";
                }
                this.render();
            }
        } else if (e.key.length === 1) {
            this.commandBuffer += e.key;
            this.printDirect(e.key, false);
        }
    }

    public handlePaste(text: string) {
        for (const char of text) {
            if (char === '\n' || char === '\r') {
                const cmd = this.commandBuffer;
                this.commandBuffer = "";
                this.printDirect("");
                this.addLine(cmd);
            } else {
                this.commandBuffer += char;
                this.printDirect(char, false);
            }
        }
    }

    public async addLine(line: string): Promise<{ error?: string }> {
        const m = line.trim().match(/^(\d+)\s*(.*)/);
        if (m) {
            const num = parseInt(m[1], 10);
            const code = m[2].trim();
            if (code) this.programLines.set(num, code);
            else this.programLines.delete(num);
        } else {
            const directStmts = this.splitStatements(line);
            for (let i = 0; i < directStmts.length; i++) {
                const stmt = directStmts[i].trim();
                if (!stmt) continue;
                try {
                    await this.handleStatement(stmt);
                } catch (e: any) {
                    this.reportError(2);
                }
            }
            if (!this.isRunning) this.printDirect("Ready");
        }
        return {};
    }

    private splitStatements(line: string): string[] {
        const result: string[] = [];
        let current = "";
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
            const char = line[i];
            if (char === '"') inQuotes = !inQuotes;
            if (char === ':' && !inQuotes) {
                result.push(current);
                current = "";
            } else current += char;
        }
        if (current.trim()) result.push(current);
        return result;
    }

    private splitArgs(args: string): string[] {
        const parts = [];
        let current = "";
        let inQuotes = false;
        let bracketLevel = 0;
        for (let i = 0; i < args.length; i++) {
            if (args[i] === '"') inQuotes = !inQuotes;
            if (!inQuotes) {
                if (args[i] === '(') bracketLevel++;
                if (args[i] === ')') bracketLevel--;
                if (bracketLevel === 0 && args[i] === ',') {
                    parts.push(current.trim());
                    current = "";
                } else current += args[i];
            } else current += args[i];
        }
        parts.push(current.trim());
        return parts;
    }

    public list(): string[] {
        return Array.from(this.programLines.entries())
            .sort((a, b) => a - b)
            .map(([num, code]) => `${num} ${code}`);
    }

    public cls() { 
        this.displayList = []; 
        this.cursorX = this.windowLeft;
        this.cursorY = this.windowTop;
        this.grX = 0;
        this.grY = 0;
        // ORIGIN is not reset by CLS
        this.screenBuffer.forEach(row => row.fill(" "));
        this.render();
    }

    public clear(preserveProgram: boolean = false) { 
        this.variables.clear();
        this.arrays.clear();
        this.forStack = [];
        this.gosubStack = [];
        this.dataPointer = 0;
        if (this.soundBridge) this.soundBridge.reset(); 
        if (!preserveProgram) {
            this.programLines.clear();
            this.dataValues = [];
        }
        this.render();
    }

    private reportError(code: number) {
        let msg = BASIC_ERRORS[code] || "Unknown Error";
        const loc = this.currentRunningLineNumber ? ` in ${this.currentRunningLineNumber}` : "";
        this.printHistory(`?${msg}${loc}`);
        this.printDirect(`${msg}${loc}`);
        this.isRunning = false;
    }

    private collectData() {
        this.dataValues = [];
        this.dataPointer = 0;
        const lineNums = Array.from(this.programLines.keys()).sort((a, b) => a - b);
        for (const ln of lineNums) {
            const lineCode = this.programLines.get(ln) || "";
            const stmts = this.splitStatements(lineCode);
            for (const stmt of stmts) {
                const trimmed = stmt.trim();
                if (trimmed.toUpperCase().startsWith("DATA")) {
                    const dataStr = trimmed.substring(4).trim();
                    const values = this.splitArgs(dataStr);
                    for (const val of values) {
                        this.dataValues.push({ val: this.evaluateDataValue(val), line: ln });
                    }
                }
            }
        }
    }

    private evaluateDataValue(val: string): any {
        const trimmed = val.trim();
        if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
            return trimmed.substring(1, trimmed.length - 1);
        }
        const num = Number(trimmed);
        if (!isNaN(num) && trimmed !== "" && !trimmed.match(/[a-z]/i)) return num;
        return trimmed;
    }

    private async handleStatement(stmt: string): Promise<void> {
        const trimmed = stmt.trim();
        if (!trimmed) return;

        const commandMatch = trimmed.match(/^([A-Z\$]+)(.*)/i);
        if (!commandMatch) return;

        const cmd = commandMatch[1].toUpperCase();
        const args = commandMatch[2].trim();

        if (cmd === 'NEW') { 
            this.clear(false); 
            this.start(); 
            return; 
        }
        if (cmd === 'CLEAR') { this.clear(true); return; }
        if (cmd === 'RUN') { await this.run(); return; }
        if (cmd === 'LIST') {
            const lines = this.list();
            for (const line of lines) this.printDirect(line);
            return;
        }
        if (cmd === 'END') {
            this.isRunning = false;
            return;
        }
        if (cmd === 'CLS') { this.cls(); return; }

        if (cmd === 'MODE') {
            const m = Math.floor(this.evaluate(args) || 1);
            this.mode = Math.min(2, Math.max(0, m));
            this.cls();
            return;
        }

        if (cmd === 'BORDER') {
            this.evaluate(args);
            this.render();
            return;
        }

        if (cmd === 'ENV') {
            const p = this.splitArgs(args).map(a => this.evaluate(a));
            if (p.length >= 3 && this.onStateUpdate) {
                this.onStateUpdate({ vEnvDef: { shape: p[1], period: p[2] } });
            }
            return;
        }

        if (cmd === 'ENT') {
            const p = this.splitArgs(args).map(a => this.evaluate(a));
            if (this.onStateUpdate) this.onStateUpdate({ tEnvDef: p });
            return;
        }

        if (cmd === 'LOCATE') {
            const p = this.splitArgs(args).map(a => this.evaluate(a));
            if (p.length >= 2) {
                this.cursorX = Math.floor(Number(p[0]) || 1);
                this.cursorY = Math.floor(Number(p[1]) || 1);
                this.render();
            }
            return;
        }

        if (cmd === 'DATA') {
            return;
        }

        if (cmd === 'INPUT' || cmd === 'LINE INPUT') {
            const isLineInput = cmd === 'LINE INPUT';
            let vars: string[] = [];
            let prompt = "? ";

            const promptMatch = args.match(/^"([^"]*)"\s*[;,]\s*(.*)/i);
            if (promptMatch) {
                prompt = promptMatch[1];
                vars = this.splitArgs(promptMatch[2]);
            } else {
                vars = this.splitArgs(args);
                if (vars.length === 0) { this.reportError(2); return; }
            }

            this.printDirect(prompt, false);
            const inputVal = await new Promise<string>(resolve => {
                this.isWaitingForInput = true;
                this.inputResolve = resolve;
            });

            if (isLineInput) {
                const varName = vars[0].trim().toUpperCase();
                if (varName.endsWith('$')) {
                    this.variables.set(varName, inputVal);
                } else {
                    this.reportError(13);
                }
            } else {
                const inputs = inputVal.split(',').map(v => v.trim());
                for (let i = 0; i < vars.length; i++) {
                    const varName = vars[i].trim().toUpperCase();
                    if (!varName) continue;
                    const val = inputs[i] || "";
                    if (varName.endsWith('$')) {
                        this.variables.set(varName, val);
                    } else {
                        this.variables.set(varName, parseFloat(val) || 0);
                    }
                }
            }
            return;
        }

        if (cmd === 'READ') {
            const varNames = this.splitArgs(args);
            for (const name of varNames) {
                const upperName = name.trim().toUpperCase();
                if (!upperName) continue;
                if (this.dataPointer >= this.dataValues.length) {
                    this.reportError(4);
                    return;
                }
                const item = this.dataValues[this.dataPointer++];
                const isStringTarget = upperName.endsWith('$');
                const dataValue = item.val;

                if (isStringTarget) {
                    this.variables.set(upperName, String(dataValue));
                } else {
                    if (typeof dataValue !== 'number') {
                        this.reportError(13); 
                        return;
                    }
                    this.variables.set(upperName, dataValue);
                }
            }
            return;
        }

        if (cmd === 'DIM') {
            const dims = this.splitArgs(args);
            for (const d of dims) {
                const match = d.match(/^([A-Z][A-Z0-9]*\$?)\((.*)\)$/i);
                if (match) {
                    const name = match[1].toUpperCase();
                    const sizes = match[2].split(',').map(s => Math.floor(this.evaluate(s)));
                    if (sizes.length === 1) {
                        this.arrays.set(name, new Array(sizes[0] + 1).fill(name.endsWith('$') ? "" : 0));
                    } else if (sizes.length === 2) {
                        this.arrays.set(name, Array.from({ length: sizes[0] + 1 }, () => new Array(sizes[1] + 1).fill(name.endsWith('$') ? "" : 0)));
                    }
                }
            }
            return;
        }

        if (cmd === 'RESTORE') {
            const lineNumStr = args.trim();
            if (lineNumStr === "") {
                this.dataPointer = 0;
            } else {
                const targetLine = parseInt(this.evaluate(lineNumStr), 10);
                if (isNaN(targetLine)) {
                    this.reportError(2);
                    return;
                }
                const index = this.dataValues.findIndex(item => item.line >= targetLine);
                if (index !== -1) {
                    this.dataPointer = index;
                } else {
                    this.dataPointer = this.dataValues.length;
                }
            }
            return;
        }

        if (cmd === 'FOR') {
            const forMatch = args.match(/^([A-Z][A-Z0-9]*)\s*=\s*(.*?)\s+TO\s+(.*?)(?:\s+STEP\s+(.*))?$/i);
            if (forMatch) {
                const varName = forMatch[1].toUpperCase();
                const startVal = Number(this.evaluate(forMatch[2]));
                const endVal = Number(this.evaluate(forMatch[3]));
                const stepVal = forMatch[4] ? Number(this.evaluate(forMatch[4])) : 1;
                
                this.variables.set(varName, startVal);
                this.forStack.push({
                    varName,
                    end: endVal,
                    step: stepVal,
                    lineIdx: this.lineIdx,
                    stmtIdx: this.stmtIdx
                });
            } else {
                this.reportError(2);
            }
            return;
        }

        if (cmd === 'NEXT') {
            if (this.forStack.length === 0) {
                this.reportError(1);
                return;
            }
            
            const nextVar = args.trim().toUpperCase();
            let loopIdx = this.forStack.length - 1;
            
            if (nextVar) {
                while (loopIdx >= 0 && this.forStack[loopIdx].varName !== nextVar) {
                    loopIdx--;
                }
                if (loopIdx < 0) {
                    this.reportError(1); 
                    return;
                }
                this.forStack.splice(loopIdx + 1);
            }
            
            const loop = this.forStack[loopIdx];
            const currentVal = Number(this.variables.get(loop.varName) || 0);
            const nextVal = currentVal + loop.step;
            
            this.variables.set(loop.varName, nextVal);
            
            const isDone = (loop.step > 0 && nextVal > loop.end) || (loop.step < 0 && nextVal < loop.end);
            
            if (isDone) {
                this.forStack.pop();
            } else {
                this.lineIdx = loop.lineIdx;
                this.stmtIdx = loop.stmtIdx + 1;
            }
            return;
        }

        if (cmd === 'CAT') {
            this.printDirect("Drive A: user 0");
            let count = 0;
            const keys = [];
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key && key.startsWith("cpc_drive_a_")) keys.push(key);
            }
            keys.sort().forEach(key => {
                const fileName = key.replace("cpc_drive_a_", "").toUpperCase();
                const parts = fileName.split('.');
                const namePart = (parts[0] || "").padEnd(8);
                const extPart = (parts[1] || "BAS").padEnd(3);
                this.printDirect(`${namePart}.${extPart}  1K`);
                count++;
            });
            this.printDirect(`Free: ${170 - count}K`);
            return;
        }

        if (cmd === 'ERA') {
            const fileName = args.replace(/"/g, '').trim().toLowerCase();
            localStorage.removeItem(`cpc_drive_a_${fileName}`);
            return;
        }

        if (cmd === 'SAVE') {
            const fileName = args.replace(/"/g, '').trim();
            if (!fileName) { this.reportError(2); return; }
            const data = JSON.stringify(Array.from(this.programLines.entries()));
            localStorage.setItem(`cpc_drive_a_${fileName.toLowerCase()}`, data);
            return;
        }

        if (cmd === 'LOAD') {
            const parts = args.split(',');
            const fileName = parts[0].replace(/"/g, '').trim();
            const autoRun = parts[1]?.trim().toUpperCase() === 'R';
            if (!fileName) { this.reportError(2); return; }
            const data = localStorage.getItem(`cpc_drive_a_${fileName.toLowerCase()}`);
            if (!data) { this.reportError(31); return; }
            this.clear(false);
            const parsed = JSON.parse(data);
            this.programLines = new Map(parsed);
            if (autoRun) setTimeout(() => this.run(), 50);
            return;
        }
        
        if (cmd === 'PRINT' || cmd === '?') {
            if (!args.trim()) {
                this.newline();
                this.render();
                return;
            }

            let currentIdx = 0;
            let lastWasSep = false;

            while (currentIdx < args.length) {
                let inQuotes = false;
                let bracketLevel = 0;
                let nextSepIdx = -1;
                for (let i = currentIdx; i < args.length; i++) {
                    if (args[i] === '"') inQuotes = !inQuotes;
                    if (!inQuotes) {
                        if (args[i] === '(') bracketLevel++;
                        if (args[i] === ')') bracketLevel--;
                        if (bracketLevel === 0 && (args[i] === ';' || args[i] === ',')) {
                            nextSepIdx = i;
                            break;
                        }
                    }
                }

                let exprStr = "";
                let sep = "";
                if (nextSepIdx === -1) {
                    exprStr = args.substring(currentIdx).trim();
                    currentIdx = args.length;
                    lastWasSep = false;
                } else {
                    exprStr = args.substring(currentIdx, nextSepIdx).trim();
                    sep = args[nextSepIdx];
                    currentIdx = nextSepIdx + 1;
                    lastWasSep = true;
                }

                if (exprStr) {
                    this.printDirect(String(this.evaluate(exprStr)), false);
                }

                if (sep === ',') {
                    const tabSize = 13; 
                    const nextTab = Math.ceil(this.cursorX / tabSize) * tabSize + 1;
                    const cols = this.mode === 0 ? 20 : (this.mode === 1 ? 40 : 80);
                    while (this.cursorX < nextTab && this.cursorX <= cols) {
                        this.printDirect(" ", false);
                    }
                }
            }

            if (!lastWasSep) {
                this.newline();
            }
            this.render();
            return;
        }

        if (cmd === 'GOTO') {
            const val = this.evaluate(args);
            const target = parseInt(val, 10);
            const lineNums = Array.from(this.programLines.keys()).sort((a, b) => a - b);
            const idx = lineNums.indexOf(target);
            if (idx !== -1) {
                this.lineIdx = idx;
                this.stmtIdx = 0; 
            } else {
                this.reportError(8);
            }
            return;
        }

        if (cmd === 'GOSUB') {
            const target = parseInt(this.evaluate(args), 10);
            const lineNums = Array.from(this.programLines.keys()).sort((a, b) => a - b);
            const idx = lineNums.indexOf(target);
            if (idx !== -1) {
                this.gosubStack.push({ lineIdx: this.lineIdx, stmtIdx: this.stmtIdx + 1 });
                this.lineIdx = idx;
                this.stmtIdx = 0;
            } else {
                this.reportError(8);
            }
            return;
        }

        if (cmd === 'RETURN') {
            if (this.gosubStack.length === 0) {
                this.reportError(3);
                return;
            }
            const addr = this.gosubStack.pop()!;
            this.lineIdx = addr.lineIdx;
            this.stmtIdx = addr.stmtIdx;
            return;
        }

        if (cmd === 'SOUND') {
            const p = this.splitArgs(args).map(a => this.evaluate(a));
            if (p.length >= 3) {
                const status = Math.floor(Number(p[0]) || 0);
                const period = Math.floor(Number(p[1]) || 0);
                const duration = Math.floor(Number(p[2]) || 0);
                const volume = p.length > 3 ? Math.floor(Number(p[3])) : 15;
                
                // Parse status byte
                const channelMask = status & 0x07;
                const useNoise = !!(status & 0x10);
                const syncHold = !!(status & 0x40) || !!(status & 0x80);
                const flush = !!(status & 0x80);

                if (channelMask === 0) return;

                const soundParams = {
                    channel: channelMask,
                    period: period,
                    duration: duration,
                    volume: volume,
                    noise: useNoise ? (p.length >= 7 ? Math.floor(Number(p[6])) : 1) : undefined,
                    sync: syncHold
                };

                // Add to queues
                for (let ch of [1, 2, 4]) {
                    if (channelMask & ch) {
                        if (flush) this.soundQueues.set(ch, []);
                        this.soundQueues.get(ch)?.push(soundParams);
                        this.processSoundQueue(ch);
                    }
                }
            }
            return;
        }

        if (cmd === 'RELEASE') {
            const mask = Math.floor(this.evaluate(args) || 7);
            for (let ch of [1, 2, 4]) {
                if (mask & ch) {
                    this.releaseFlags.add(ch);
                    this.processSoundQueue(ch);
                }
            }
            return;
        }

        if (cmd === 'DEG') {
            this.angleMode = 'DEG';
            return;
        }

        if (cmd === 'RAD') {
            this.angleMode = 'RAD';
            return;
        }

        if (cmd === 'TAG') {
            this.isTagEnabled = true;
            return;
        }

        if (cmd === 'TAGOFF') {
            this.isTagEnabled = false;
            return;
        }

        if (cmd === 'ORIGIN') {
             const p = this.splitArgs(args).map(a => this.evaluate(a));
             if (p.length >= 2) {
                 this.originX = Math.floor(Number(p[0]) || 0);
                 this.originY = Math.floor(Number(p[1]) || 0);
             }
             return;
        }

        if (cmd === 'MOVE') {
            const p = this.splitArgs(args).map(a => this.evaluate(a));
            if (p.length >= 2) {
                this.grX = Math.floor(Number(p[0]) || 0);
                this.grY = Math.floor(Number(p[1]) || 0);
            }
            return;
        }

        if (cmd === 'MOVER') {
            const p = this.splitArgs(args).map(a => this.evaluate(a));
            if (p.length >= 2) {
                this.grX += Math.floor(Number(p[0]) || 0);
                this.grY += Math.floor(Number(p[1]) || 0);
            }
            return;
        }

        if (cmd === 'PLOT') {
            const p = this.splitArgs(args).map(a => this.evaluate(a));
            if (p.length >= 2) {
                const x = Math.floor(Number(p[0]) || 0);
                const y = Math.floor(Number(p[1]) || 0);
                const pen = p.length >= 3 ? Math.floor(Number(p[2])) : this.penIdx;
                this.displayList.push({ type: 'pixel', x: x + this.originX, y: y + this.originY, pen });
                this.grX = x;
                this.grY = y;
                this.render();
            }
            return;
        }

        if (cmd === 'PLOTR') {
            const p = this.splitArgs(args).map(a => this.evaluate(a));
            if (p.length >= 2) {
                const dx = Math.floor(Number(p[0]) || 0);
                const dy = Math.floor(Number(p[1]) || 0);
                const x = this.grX + dx;
                const y = this.grY + dy;
                const pen = p.length >= 3 ? Math.floor(Number(p[2])) : this.penIdx;
                this.displayList.push({ type: 'pixel', x: x + this.originX, y: y + this.originY, pen });
                this.grX = x;
                this.grY = y;
                this.render();
            }
            return;
        }

        if (cmd === 'DRAW') {
            const p = this.splitArgs(args).map(a => this.evaluate(a));
            if (p.length >= 2) {
                const x = Math.floor(Number(p[0]) || 0);
                const y = Math.floor(Number(p[1]) || 0);
                const pen = p.length >= 3 ? Math.floor(Number(p[2])) : this.penIdx;
                this.displayList.push({ type: 'line', x1: this.grX + this.originX, y1: this.grY + this.originY, x2: x + this.originX, y2: y + this.originY, pen });
                this.grX = x;
                this.grY = y;
                this.render();
            }
            return;
        }

        if (cmd === 'DRAWR') {
            const p = this.splitArgs(args).map(a => this.evaluate(a));
            if (p.length >= 2) {
                const dx = Math.floor(Number(p[0]) || 0);
                const dy = Math.floor(Number(p[1]) || 0);
                const x = this.grX + dx;
                const y = this.grY + dy;
                const pen = p.length >= 3 ? Math.floor(Number(p[2])) : this.penIdx;
                this.displayList.push({ type: 'line', x1: this.grX + this.originX, y1: this.grY + this.originY, x2: x + this.originX, y2: y + this.originY, pen });
                this.grX = x;
                this.grY = y;
                this.render();
            }
            return;
        }

        if (cmd === 'CIRCLE') {
            const p = this.splitArgs(args).map(a => this.evaluate(a));
            if (p.length >= 3) {
                const x = Math.floor(Number(p[0]) || 0);
                const y = Math.floor(Number(p[1]) || 0);
                const r = Math.floor(Number(p[2]) || 0);
                const pen = p.length >= 4 ? Math.floor(Number(p[3])) : this.penIdx;
                this.displayList.push({ type: 'circle', x: x + this.originX, y: y + this.originY, r, pen });
                this.grX = x;
                this.grY = y;
                this.render();
            }
            return;
        }

        if (cmd === 'CLG') {
            const p = this.splitArgs(args).map(a => this.evaluate(a));
            const ink = p.length > 0 ? Math.floor(Number(p[0]) || 0) % 16 : -1;
            
            // On CPC CLG clears the graphics window. For now we clear all non-text display list items
            // unless we want to support full windowing.
            this.displayList = this.displayList.filter(op => op.type === 'text');
            
            if (ink !== -1) {
                // Fill background (simulated)
                // In a real CPC, it would fill the graphics window with the ink.
            }
            this.render();
            return;
        }

        if (cmd === 'INK') {
            const p = this.splitArgs(args).map(a => this.evaluate(a));
            if (p.length >= 2) {
                const idx = Math.floor(Number(p[0]) || 0) % 16;
                const c1 = Math.floor(Number(p[1]) || 0) % 27;
                const c2 = p.length >= 3 ? Math.floor(Number(p[2]) || 0) % 27 : c1;
                this.palette[idx] = { c1, c2 };
                this.render();
            }
            return;
        }

        if (cmd === 'PAPER') {
            const val = this.evaluate(args);
            this.paperIdx = Math.floor(Number(val) || 0) % 16;
            this.render();
            return;
        }

        if (cmd === 'PEN') {
            const val = this.evaluate(args);
            this.penIdx = Math.floor(Number(val) || 0) % 16;
            return;
        }
        if (trimmed.includes('=')) {
            const parts = trimmed.split('=');
            let lhs = parts[0].trim().toUpperCase();
            const rhs = parts.slice(1).join('=').trim();
            const val = this.evaluate(rhs);

            const arrayMatch = lhs.match(/^([A-Z][A-Z0-9]*\$?)\((.*)\)$/i);
            if (arrayMatch) {
                const name = arrayMatch[1];
                const indices = arrayMatch[2].split(',').map(i => Math.floor(this.evaluate(i)));
                const arr = this.arrays.get(name);
                if (arr) {
                    if (indices.length === 1) arr[indices[0]] = val;
                    else if (indices.length === 2 && arr[indices[0]]) arr[indices[0]][indices[1]] = val;
                }
                return;
            }

            if (lhs.match(/^[A-Z][A-Z0-9]*\$?$/)) {
              this.variables.set(lhs, val);
              return;
            }
        }
    }

    private async processSoundQueue(channel: number) {
        if (this.channelBusy.get(channel)) return;
        const queue = this.soundQueues.get(channel);
        if (!queue || queue.length === 0) return;

        const next = queue[0];
        if (next.sync && !this.releaseFlags.has(channel)) return;

        this.channelBusy.set(channel, true);
        const params = queue.shift();
        if (params.sync) this.releaseFlags.delete(channel);

        await this.soundBridge.executeSound(params);
        this.channelBusy.set(channel, false);
        this.processSoundQueue(channel); // Continue with next in queue
    }

    public evaluate(expr: string): any {
        let p = expr.trim();
        if (!p) return 0;

        if (p.startsWith('"') && p.endsWith('"')) {
            return p.substring(1, p.length - 1);
        }

        const vars: any = {};
        for (const [name, val] of this.variables.entries()) {
            const safeName = name.replace('$', '__str');
            vars[safeName] = val;
        }

        const funcs = {
            ABS: (n: any) => Math.abs(Number(n)),
            ASC: (s: any) => {
                if (s === undefined) throw new Error("Wrong number of parameters");
                return String(s).charCodeAt(0) || 0;
            },
            ATN: (n: any) => this.angleMode === 'DEG' ? Math.atan(Number(n)) * 180 / Math.PI : Math.atan(Number(n)),
            BIN: (n: any, p: any) => Number(n).toString(2).padStart(Number(p), '0'),
            CHR: (n: any) => {
                if (n === undefined) throw new Error("Wrong number of parameters");
                return String.fromCharCode(Math.floor(Number(n)));
            },
            COPYCHR: () => {
                return this.screenBuffer[this.cursorY]?.[this.cursorX] || " ";
            },
            COS: (n: any) => this.angleMode === 'DEG' ? Math.cos(Number(n) * Math.PI / 180) : Math.cos(Number(n)),
            DEC: (n: any, f: any) => Number(n).toFixed(2),
            EXP: (n: any) => Math.exp(Number(n)),
            FIX: (n: any) => Math.trunc(Number(n)),
            FRE: (n: any) => 65535,
            HEX: (n: any, p: any) => Number(n).toString(16).toUpperCase().padStart(Number(p), '0'),
            INKEY: () => Array.from(this.pressedKeys)[0] || "",
            INSTR: (s: any, f: any) => String(s).indexOf(String(f)) + 1,
            INT: (n: any) => Math.floor(Number(n)),
            JOY: (n: any) => 0,
            LEFT: (s: any, n: any) => {
                if (s === undefined || n === undefined) throw new Error("Wrong number of parameters");
                return String(s).substring(0, Math.max(0, Math.floor(Number(n))));
            },
            LEN: (s: any) => String(s).length,
            LOG: (n: any) => Math.log(Number(n)),
            LOG10: (n: any) => Math.log10(Number(n)),
            LOWER: (s: any) => String(s).toLowerCase(),
            MID: (s: any, p: any, n: any) => {
                if (s === undefined || p === undefined) throw new Error("Wrong number of parameters");
                const start = Math.max(1, Math.floor(Number(p))) - 1;
                const length = (n === undefined) ? String(s).length : Math.max(0, Math.floor(Number(n)));
                return String(s).substring(start, start + length);
            },
            PEEK: (n: any) => 0,
            PI: Math.PI,
            POS: (n: any) => this.cursorX,
            RND: () => Math.random(),
            ROUND: (n: any, p: any) => {
                const factor = Math.pow(10, Number(p) || 0);
                return Math.round(Number(n) * factor) / factor;
            },
            RIGHT: (s: any, n: any) => {
                if (s === undefined || n === undefined) throw new Error("Wrong number of parameters");
                const str = String(s);
                const length = Math.max(0, Math.floor(Number(n)));
                return str.substring(str.length - length);
            },
            SGN: (n: any) => Math.sign(Number(n)),
            SIN: (n: any) => this.angleMode === 'DEG' ? Math.sin(Number(n) * Math.PI / 180) : Math.sin(Number(n)),
            SPACE: (n: any) => " ".repeat(Math.max(0, Math.floor(Number(n)))),
            SQR: (n: any) => Math.sqrt(Number(n)),
            STR: (n: any) => {
                if (n === undefined) throw new Error("Wrong number of parameters");
                return String(n);
            },
            STRING: (n: any, s: any) => String(s).repeat(Math.max(0, Math.floor(Number(n)))),
            TAN: (n: any) => this.angleMode === 'DEG' ? Math.tan(Number(n) * Math.PI / 180) : Math.tan(Number(n)),
            UNT: (n: any) => 0,
            UPPER: (s: any) => String(s).toUpperCase(),
            VAL: (s: any) => parseFloat(String(s)) || 0,
            VPOS: (n: any) => this.cursorY,
            XPOS: () => this.grX,
            YPOS: () => this.grY,
            SQ: (c: any) => {
                const ch = Math.floor(Number(c) || 0);
                return this.soundQueues.get(ch)?.length || 0;
            },
            ARRAY: (name: string, ...indices: any[]) => {
                const arr = this.arrays.get(name.toUpperCase());
                if (!arr) return 0;
                if (indices.length === 1) return arr[indices[0]] || 0;
                if (indices.length === 2) return (arr[indices[0]] && arr[indices[0]][indices[1]]) || 0;
                return 0;
            },
            TEST: (x: any, y: any) => {
                const lx = Math.floor(Number(x) || 0) + this.originX;
                const ly = Math.floor(Number(y) || 0) + this.originY;
                return this.testPixel(lx, ly);
            },
            SIN: (n: any) => Math.sin(Number(n)),
            COS: (n: any) => Math.cos(Number(n)),
            TAN: (n: any) => Math.tan(Number(n)),
            ATN: (n: any) => Math.atan(Number(n)),
            SIN_DEG: (n: any) => Math.sin(Number(n) * Math.PI / 180),
            COS_DEG: (n: any) => Math.cos(Number(n) * Math.PI / 180),
            TAN_DEG: (n: any) => Math.tan(Number(n) * Math.PI / 180),
            ATN_DEG: (n: any) => Math.atan(Number(n)) * 180 / Math.PI,
            GETS: () => "OK",
            ERR: () => 0,
            ERL: () => 0
        };

        let jsExpr = p;

        jsExpr = jsExpr.replace(/#(\d+)/g, '$1');

        jsExpr = jsExpr.replace(/LEFT\$/gi, 'funcs.LEFT');
        jsExpr = jsExpr.replace(/RIGHT\$/gi, 'funcs.RIGHT');
        jsExpr = jsExpr.replace(/MID\$/gi, 'funcs.MID');
        jsExpr = jsExpr.replace(/CHR\$/gi, 'funcs.CHR');
        jsExpr = jsExpr.replace(/STR\$/gi, 'funcs.STR');
        jsExpr = jsExpr.replace(/BIN\$/gi, 'funcs.BIN');
        jsExpr = jsExpr.replace(/HEX\$/gi, 'funcs.HEX');
        jsExpr = jsExpr.replace(/SPACE\$/gi, 'funcs.SPACE');
        jsExpr = jsExpr.replace(/STRING\$/gi, 'funcs.STRING');
        jsExpr = jsExpr.replace(/LOWER\$/gi, 'funcs.LOWER');
        jsExpr = jsExpr.replace(/UPPER\$/gi, 'funcs.UPPER');
        jsExpr = jsExpr.replace(/COPYCHR\$/gi, 'funcs.COPYCHR');
        jsExpr = jsExpr.replace(/INKEY\$/gi, 'funcs.INKEY()');
        jsExpr = jsExpr.replace(/DEC\$/gi, 'funcs.DEC');

        jsExpr = jsExpr.replace(/\bLEN\b/gi, 'funcs.LEN');
        jsExpr = jsExpr.replace(/\bVAL\b/gi, 'funcs.VAL');
        jsExpr = jsExpr.replace(/\bABS\b/gi, 'funcs.ABS');
        jsExpr = jsExpr.replace(/\bASC\b/gi, 'funcs.ASC');
        jsExpr = jsExpr.replace(/\bSIN\b/gi, 'funcs.SIN');
        jsExpr = jsExpr.replace(/\bCOS\b/gi, 'funcs.COS');
        jsExpr = jsExpr.replace(/\bTAN\b/gi, 'funcs.TAN');
        jsExpr = jsExpr.replace(/\bATN\b/gi, 'funcs.ATN');
        jsExpr = jsExpr.replace(/\bSQR\b/gi, 'funcs.SQR');
        jsExpr = jsExpr.replace(/\bTAN\b/gi, 'funcs.TAN');
        jsExpr = jsExpr.replace(/\bVPOS\b/gi, 'funcs.VPOS');
        jsExpr = jsExpr.replace(/&([0-9A-Fa-f]+)/g, '0x$1');

        jsExpr = jsExpr.replace(/\b([A-Z][A-Z0-9]*\$?)(?!\w)(?!\s*\()/gi, (match) => {
            const upper = match.toUpperCase();
            if (['FUNCS', 'VARS', 'TO', 'STEP', 'THEN', 'ELSE', 'AND', 'OR', 'NOT', 'XOR'].includes(upper)) return match;
            if (!isNaN(Number(match))) return match;
            if (Object.keys(funcs).includes(upper.replace('$', ''))) return match;
            
            const safeName = upper.replace('$', '__str');
            if (Object.prototype.hasOwnProperty.call(vars, safeName)) {
                return `vars.${safeName}`;
            }
            return upper.endsWith('$') ? '""' : '0';
        });

        jsExpr = jsExpr.replace(/\b([A-Z][A-Z0-9]*\$?)\((.*?)\)/gi, (match, name, args) => {
             // Treat array as function call to funcs.ARRAY
             return `funcs.ARRAY("${name}", ${args})`;
        });

        try {
            const result = new Function('vars', 'funcs', `return (${jsExpr});`)(vars, funcs);
            return result;
        } catch (e) {
            return p;
        }
    }

    public async run(isCont: boolean = false): Promise<void> {
        if (this.isRunning && !isCont) return;
        this.isRunning = true;
        
        const lineNums = Array.from(this.programLines.keys()).sort((a, b) => a - b);
        if (!isCont) {
            this.lineIdx = 0;
            this.stmtIdx = 0;
            this.forStack = [];
            this.collectData(); 
        }
        
        try {
            while (this.isRunning && this.lineIdx < lineNums.length) {
                const ln = lineNums[this.lineIdx];
                this.currentRunningLineNumber = ln;
                const stmts = this.splitStatements(this.programLines.get(ln) || "");
                
                while (this.isRunning && this.stmtIdx < stmts.length) {
                    const currentLine = this.lineIdx;
                    const currentStmt = this.stmtIdx;
                    
                    const stmt = stmts[this.stmtIdx].trim();
                    if (stmt) {
                        await this.handleStatement(stmt);
                    }
                    
                    if (this.isRunning && this.lineIdx === currentLine && this.stmtIdx === currentStmt) {
                        this.stmtIdx++;
                    } else {
                        break;
                    }
                }
                
                if (!this.isRunning) break;
                
                if (this.stmtIdx >= stmts.length) {
                    this.lineIdx++;
                    this.stmtIdx = 0;
                }
                
                await new Promise(r => setTimeout(r, 5)); 
            }
        } catch (e) {
            this.reportError(2);
        }
        
        this.isRunning = false;
        this.currentRunningLineNumber = null;
    }
}

export default LocomotiveBasicInterpreter;