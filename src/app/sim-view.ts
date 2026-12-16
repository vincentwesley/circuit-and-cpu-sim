import { Sim } from "../sim/engine";
import type { PinNets } from "../sim/netlist";
import type { End } from "../sim/types";

/** Read values and pulse waves for the wires of the circuit at `path` inside a running simulation. */
export function probeReader(sim: Sim, path: string) {
  const nets = (end: End): number[] | undefined => {
    const pn: PinNets | undefined = end.part ? sim.net.probes.get(path ? `${path}/${end.part}` : end.part) : sim.net.probes.get(path);
    return pn?.[end.pin];
  };
  return {
    value: (end: End): number | undefined => {
      const n = nets(end);
      return n ? sim.get(n) : undefined;
    },
    wave: (end: End): number => {
      const n = nets(end);
      if (!n) return -1;
      let w = -1;
      for (const x of n) {
        const l = sim.tickLayer[x];
        if (l >= 0 && (w < 0 || l < w)) w = l;
      }
      return w;
    },
    /** Values on the circuit's own output pins. */
    outputs: (): Record<string, number> => {
      const pn = sim.net.probes.get(path) ?? {};
      return Object.fromEntries(Object.entries(pn).map(([k, v]) => [k, sim.get(v)]));
    },
  };
}
