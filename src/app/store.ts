import { chip } from "../sim/chips";
import { ORDER, unlocksOf } from "../sim/levels";
import type { Resolver } from "../sim/netlist";
import { reference } from "../sim/reference";
import type { Circuit } from "../sim/types";

/** Everything the game saves, in this browser only. Bump `v` with a migration, never by wiping. */
export interface Progress {
  v: 1;
  /** Circuits that passed their tests. */
  solved: Record<string, Circuit>;
  /** Levels skipped with the built-in chip. */
  skipped: Record<string, true>;
  /** Work in progress, saved as you edit. */
  drafts: Record<string, Circuit>;
  program?: string;
}

export const KEY = "circuit-cpu-sim.v1";

const empty = (): Progress => ({ v: 1, solved: {}, skipped: {}, drafts: {} });

const isCircuit = (c: unknown): c is Circuit =>
  !!c && typeof c === "object" && Array.isArray((c as Circuit).parts) && Array.isArray((c as Circuit).wires);

/** Read saved progress, dropping anything malformed or naming a chip that doesn't exist. */
export function parse(raw: string | null): Progress {
  const p = empty();
  if (!raw) return p;
  try {
    const d = JSON.parse(raw) as Partial<Progress>;
    const valid = (c: unknown): c is Circuit =>
      isCircuit(c) && c.parts.every((x) => typeof x?.id === "string" && typeof x.chip === "string" && hasChip(x.chip) && Number.isFinite(x.x) && Number.isFinite(x.y));
    for (const key of ["solved", "drafts"] as const) {
      for (const [id, c] of Object.entries(d[key] ?? {})) if (ORDER.includes(id) && valid(c)) p[key][id] = c;
    }
    for (const id of Object.keys(d.skipped ?? {})) if (ORDER.includes(id)) p.skipped[id] = true;
    if (typeof d.program === "string" && d.program.length < 20000) p.program = d.program;
  } catch {
    /* unreadable: start fresh, but leave the stored text alone */
  }
  return p;
}

function hasChip(id: string): boolean {
  try {
    chip(id);
    return true;
  } catch {
    return false;
  }
}

let state: Progress = empty();
let canSave = true;

export function load(): Progress {
  try {
    state = parse(localStorage.getItem(KEY));
  } catch {
    canSave = false;
  }
  return state;
}

export const progress = (): Progress => state;

function save(): void {
  if (!canSave) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: progress lasts for this visit only */
  }
}

export function saveDraft(id: string, c: Circuit): void {
  state.drafts[id] = c;
  save();
}
export function markSolved(id: string, c: Circuit): void {
  state.solved[id] = structuredClone(c);
  delete state.skipped[id];
  save();
}
export function markSkipped(id: string): void {
  if (!state.solved[id]) state.skipped[id] = true;
  save();
}
export function saveProgram(src: string): void {
  state.program = src;
  save();
}
export function resetAll(): void {
  state = empty();
  save();
}

export type LevelStatus = "solved" | "skipped" | "open" | "locked";

export function statusOf(id: string): LevelStatus {
  if (state.solved[id]) return "solved";
  if (state.skipped[id]) return "skipped";
  const i = ORDER.indexOf(id);
  if (i === 0) return "open";
  const prev = ORDER[i - 1];
  return state.solved[prev] || state.skipped[prev] ? "open" : "locked";
}

/** The level a returning player should go to next. */
export function nextLevel(): string {
  return ORDER.find((id) => statusOf(id) === "open") ?? ORDER[ORDER.length - 1];
}

/** Which level owns a chip (auto chips belong to the level that unlocks them). */
export const levelOf = (id: string): string | undefined => ORDER.find((l) => unlocksOf(l).includes(id));

/** The player's chips where solved, built-in ones otherwise. */
export const resolver: Resolver = (id) => state.solved[id] ?? reference(id);

/** Whether a chip runs on the player's own circuit (directly or via its level). */
export const isOwn = (id: string): boolean => !!state.solved[id];
