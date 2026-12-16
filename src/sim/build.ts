import { chip } from "./chips";
import type { Circuit, Part, Wire } from "./types";
import { autoLayout } from "./layout";

/** A signal inside a circuit being built: a source end plus its width. */
export interface Sig {
  part: string;
  pin: string;
  width: number;
}

/** Small builder for reference circuits: `use` places a part, wires its inputs and returns its outputs. */
export class Builder {
  private parts: Part[] = [];
  private wires: Wire[] = [];
  private n = 0;
  constructor(private readonly chipId: string) {}

  input(name: string): Sig {
    const pin = chip(this.chipId).inputs.find((x) => x.name === name);
    if (!pin) throw new Error(`${this.chipId} has no input ${name}`);
    return { part: "", pin: name, width: pin.width };
  }

  use(chipId: string, inputs: Record<string, Sig>, param?: number): Record<string, Sig> {
    const def = chip(chipId);
    const id = `p${++this.n}`;
    this.parts.push({ id, chip: chipId, x: 0, y: 0, ...(param === undefined ? {} : { param }) });
    for (const [pin, sig] of Object.entries(inputs)) {
      const want = def.inputs.find((x) => x.name === pin);
      if (!want) throw new Error(`${chipId} has no input ${pin}`);
      if (want.width !== sig.width) throw new Error(`${this.chipId}: width mismatch into ${chipId}.${pin}`);
      this.wires.push({ from: { part: sig.part, pin: sig.pin }, to: { part: id, pin } });
    }
    return Object.fromEntries(def.outputs.map((o) => [o.name, { part: id, pin: o.name, width: o.width }]));
  }

  output(name: string, sig: Sig): void {
    const pin = chip(this.chipId).outputs.find((x) => x.name === name);
    if (!pin) throw new Error(`${this.chipId} has no output ${name}`);
    if (pin.width !== sig.width) throw new Error(`${this.chipId}: width mismatch into output ${name}`);
    this.wires.push({ from: { part: sig.part, pin: sig.pin }, to: { part: "", pin: name } });
  }

  /** Point an existing part input at a new source (closes feedback loops). */
  rewire(part: string, pin: string, sig: Sig): void {
    const w = this.wires.find((x) => x.to.part === part && x.to.pin === pin);
    if (w) w.from = { part: sig.part, pin: sig.pin };
    else this.wires.push({ from: { part: sig.part, pin: sig.pin }, to: { part, pin } });
  }

  done(): Circuit {
    return autoLayout(this.chipId, { parts: this.parts, wires: this.wires });
  }
}

export function build(chipId: string, body: (b: Builder) => void): Circuit {
  const b = new Builder(chipId);
  body(b);
  return b.done();
}
