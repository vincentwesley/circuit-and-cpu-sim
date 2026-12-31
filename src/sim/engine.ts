import { CLK, NET1, type Netlist } from "./netlist";

export class UnstableError extends Error {
  constructor() {
    super("The circuit never settles: a loop keeps flipping (for example a NOT wired back into itself).");
  }
}

/**
 * Event-driven, zero-delay simulator. Gates update one at a time in breadth-first order, so a cross-coupled
 * NAND pair settles into one of its two states instead of oscillating. `layer` records, for each net, the wave
 * (0, 1, 2...) in which it last changed during the most recent settle: the UI uses it to animate signals.
 */
export class Sim {
  readonly v: Uint8Array;
  readonly layer: Int32Array;
  readonly rom = new Uint16Array(256);
  readonly ram = new Uint8Array(256);
  /** Gate index per entry; specials (ROMs then RAMs) are numbered after the gates. */
  private readonly fanStart: Int32Array;
  private readonly fan: Int32Array;
  private readonly nGates: number;
  private readonly queued: Uint8Array;
  /** Waves from the rising clock edge of the last tick (where the interesting propagation happens). */
  tickLayer: Int32Array;
  private cur: number[] = [];
  lastWaves = 0;

  constructor(readonly net: Netlist) {
    const nets = net.nets;
    this.v = new Uint8Array(nets);
    this.v[NET1] = 1;
    this.layer = new Int32Array(nets).fill(-1);
    this.tickLayer = new Int32Array(nets).fill(-1);
    this.nGates = net.ga.length;
    const total = this.nGates + net.roms.length + net.rams.length;
    this.queued = new Uint8Array(total);
    const lists: number[][] = Array.from({ length: nets }, () => []);
    for (let g = 0; g < this.nGates; g++) {
      lists[net.ga[g]].push(g);
      if (net.gb[g] !== net.ga[g]) lists[net.gb[g]].push(g);
    }
    net.roms.forEach((r, i) => r.addr.forEach((n) => lists[n].push(this.nGates + i)));
    net.rams.forEach((r, i) => r.addr.forEach((n) => lists[n].push(this.nGates + net.roms.length + i)));
    this.fanStart = new Int32Array(nets + 1);
    let at = 0;
    for (let n = 0; n < nets; n++) {
      this.fanStart[n] = at;
      at += lists[n].length;
    }
    this.fanStart[nets] = at;
    this.fan = Int32Array.from(lists.flat());
    for (let g = 0; g < total; g++) this.push(g);
    this.settle();
  }

  private push(g: number): void {
    if (!this.queued[g]) {
      this.queued[g] = 1;
      this.cur.push(g);
    }
  }

  private touch(n: number, wave: number, next: number[]): void {
    this.layer[n] = wave;
    for (let k = this.fanStart[n]; k < this.fanStart[n + 1]; k++) {
      const g = this.fan[k];
      if (!this.queued[g]) {
        this.queued[g] = 1;
        next.push(g);
      }
    }
  }

  private read(nets: number[]): number {
    let x = 0;
    for (let i = 0; i < nets.length; i++) x |= this.v[nets[i]] << i;
    return x;
  }

  /** Propagate until nothing changes. */
  settle(): void {
    const { ga, gb, go, roms, rams } = this.net;
    const v = this.v;
    this.layer.fill(-1);
    let wave = 0;
    let steps = 0;
    const limit = 2000 + 400 * (this.nGates + roms.length + rams.length);
    // Within a wave, gates update one at a time and later gates see earlier results (this breaks latch symmetry);
    // gates woken by a change go into the next wave.
    while (this.cur.length) {
      const list = this.cur;
      const next: number[] = [];
      this.cur = next;
      for (let i = 0; i < list.length; i++) {
        const g = list[i];
        this.queued[g] = 0;
        if (++steps > limit) {
          this.cur = [];
          this.queued.fill(0);
          throw new UnstableError();
        }
        if (g < this.nGates) {
          const out = v[ga[g]] & v[gb[g]] ? 0 : 1;
          const o = go[g];
          if (v[o] !== out) {
            v[o] = out;
            this.touch(o, wave, next);
          }
        } else if (g < this.nGates + roms.length) {
          const r = roms[g - this.nGates];
          const word = this.rom[this.read(r.addr)];
          for (let b = 0; b < 16; b++) {
            const bit = (word >> b) & 1;
            if (v[r.data[b]] !== bit) {
              v[r.data[b]] = bit;
              this.touch(r.data[b], wave, next);
            }
          }
        } else {
          const r = rams[g - this.nGates - roms.length];
          const byte = this.ram[this.read(r.addr)];
          for (let b = 0; b < 8; b++) {
            const bit = (byte >> b) & 1;
            if (v[r.q[b]] !== bit) {
              v[r.q[b]] = bit;
              this.touch(r.q[b], wave, next);
            }
          }
        }
      }
      wave++;
    }
    this.lastWaves = wave;
  }

  get(nets: number[]): number {
    return this.read(nets);
  }

  /** Set some top-level inputs (by name) and settle. */
  set(values: Record<string, number>): void {
    for (const [name, val] of Object.entries(values)) {
      const nets = this.net.inputs[name];
      if (!nets) continue;
      for (let i = 0; i < nets.length; i++) {
        const b = (val >> i) & 1;
        if (this.v[nets[i]] !== b) {
          this.v[nets[i]] = b;
          for (let k = this.fanStart[nets[i]]; k < this.fanStart[nets[i] + 1]; k++) this.push(this.fan[k]);
        }
      }
    }
    this.settle();
  }

  outputs(): Record<string, number> {
    return Object.fromEntries(Object.entries(this.net.outputs).map(([k, n]) => [k, this.read(n)]));
  }

  /** One clock cycle: RAM writes on the rising edge, then the clock goes high and back low. */
  tick(): void {
    for (const r of this.net.rams) if (this.v[r.st]) this.ram[this.read(r.addr)] = this.read(r.d);
    this.net.rams.forEach((_, i) => this.push(this.nGates + this.net.roms.length + i));
    this.setClock(1);
    this.tickLayer.set(this.layer);
    const rise = this.lastWaves;
    this.setClock(0);
    // Nets the falling edge changed (the open master latches) light up after the rising wave.
    for (let n = 0; n < this.layer.length; n++) if (this.layer[n] >= 0 && this.tickLayer[n] < 0) this.tickLayer[n] = rise + this.layer[n];
  }

  /** Rising half only, so the UI can show the clock high. */
  setClock(level: 0 | 1): void {
    if (this.v[CLK] === level) return;
    this.v[CLK] = level;
    for (let k = this.fanStart[CLK]; k < this.fanStart[CLK + 1]; k++) this.push(this.fan[k]);
    this.settle();
  }

  /**
   * Resets a computer and loads its program. The reset tick runs with an empty ROM (every word a nop), so it
   * changes no register or RAM: with the program already in, the reset tick ran the first instruction once,
   * and a program that starts with addi 1 began at 2 (the emulator, and the player, start at 0 with nothing done).
   */
  resetComputer(words: ArrayLike<number>): void {
    this.loadRom([]);
    this.set({ rst: 1 });
    this.tick();
    this.set({ rst: 0 });
    this.loadRom(words);
  }

  loadRom(words: ArrayLike<number>): void {
    this.rom.fill(0);
    for (let i = 0; i < Math.min(256, words.length); i++) this.rom[i] = words[i];
    this.net.roms.forEach((_, i) => this.push(this.nGates + i));
    this.settle();
  }

  get gateCount(): number {
    return this.nGates;
  }
}

