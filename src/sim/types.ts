/** A pin on a chip. `clock` pins are wired to the global clock automatically when the chip is used as a part. */
export interface PinDef {
  name: string;
  width: number;
  clock?: boolean;
}

export type Primitive = "nand" | "const0" | "const1" | "const8" | "split" | "join" | "rom" | "ram";

export interface ChipDef {
  id: string;
  name: string;
  /** One line shown in the parts bin and the level brief. */
  blurb: string;
  inputs: PinDef[];
  outputs: PinDef[];
  primitive?: Primitive;
  /** For split/join: the bit groups, LSB first, e.g. [8, 8] or [1,1,1]. */
  groups?: number[];
  /** Built automatically from a one-bit chip (not8, and8, mux8...). */
  auto?: boolean;
  /** Combinational behaviour, used by tests. Inputs and outputs are unsigned integers. */
  spec?: (i: Record<string, number>) => Record<string, number>;
}

/** One end of a wire. `part` is "" for the circuit's own inputs (as a source) or outputs (as a sink). */
export interface End {
  part: string;
  pin: string;
}

export interface Wire {
  from: End;
  to: End;
}

export interface Part {
  id: string;
  chip: string;
  x: number;
  y: number;
  /** const8 value. */
  param?: number;
}

export interface Circuit {
  parts: Part[];
  wires: Wire[];
}
