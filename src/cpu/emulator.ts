import { ALU_OPS, condJump, decode } from "../sim/chips";

/** Instruction-level model of the CPU. The gate-level computer must match it tick for tick. */
export class Emulator {
  pc = 0;
  a = 0;
  out = 0;
  readonly ram = new Uint8Array(256);
  readonly outs: number[] = [];
  halted = false;
  steps = 0;

  constructor(readonly rom: ArrayLike<number>) {}

  step(): void {
    if (this.halted) return;
    const w = this.rom[this.pc] ?? 0;
    const d = decode(w);
    if (w & 0x8000) {
      const jump = condJump(this.a, d.lt, d.eq, d.gt);
      if (jump && d.operand === this.pc) this.halted = true;
      this.pc = jump ? d.operand : (this.pc + 1) & 0xff;
    } else {
      const y = d.src ? this.ram[d.operand] : d.operand;
      const r = ALU_OPS[d.op].fn(this.a, y);
      if (d.wrM) this.ram[d.operand] = r;
      if (d.ldA) this.a = r;
      if (d.ldOut) {
        this.out = r;
        this.outs.push(r);
      }
      this.pc = (this.pc + 1) & 0xff;
    }
    this.steps++;
  }

  run(max = 10000): void {
    while (!this.halted && this.steps < max) this.step();
  }
}
