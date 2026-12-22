import { chip } from "../sim/chips";
import { ORDER, unlocksOf } from "../sim/levels";
import type { Resolver } from "../sim/netlist";
import { reference } from "../sim/reference";
import type { Circuit, End, Part, Wire } from "../sim/types";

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
/** A copy of saved text this version couldn't fully read, kept before it is first written over. */
export const BACKUP_KEY = "circuit-cpu-sim.v1.backup";

const empty = (): Progress => ({ v: 1, solved: {}, skipped: {}, drafts: {} });

const isEnd = (e: unknown): boolean => !!e && typeof e === "object" && typeof (e as End).part === "string" && typeof (e as End).pin === "string";
const isWire = (w: unknown): w is Wire => !!w && typeof w === "object" && isEnd((w as Wire).from) && isEnd((w as Wire).to);
const isPart = (x: unknown): boolean => {
  const p = x as Part | null;
  return !!p && typeof p === "object" && typeof p.id === "string" && typeof p.chip === "string" && hasChip(p.chip) && Number.isFinite(p.x) && Number.isFinite(p.y);
};
const isCircuit = (c: unknown): c is Circuit =>
  !!c && typeof c === "object" && Array.isArray((c as Circuit).parts) && Array.isArray((c as Circuit).wires) && (c as Circuit).parts.every(isPart);

export interface Parsed {
  progress: Progress;
  /** True when something in the saved text was left out (unreadable, malformed or from a newer version). */
  lost: boolean;
  /** Saved by a newer version of the game: this one must not write over it. */
  newer: boolean;
}

/** Read saved progress, leaving out anything malformed or naming a chip that doesn't exist, and say whether anything was. */
export function read(raw: string | null): Parsed {
  const p = empty();
  if (!raw) return { progress: p, lost: false, newer: false };
  let lost = false;
  let newer: boolean;
  try {
    const d = JSON.parse(raw) as Partial<Record<keyof Progress, unknown>>;
    if (!d || typeof d !== "object" || Array.isArray(d)) return { progress: p, lost: true, newer: false };
    newer = typeof d.v === "number" && d.v > 1;
    const map = (x: unknown): Record<string, unknown> => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : ((lost ||= x !== undefined), {}));
    for (const [id, c] of Object.entries(map(d.solved))) {
      // A solved circuit is used inside every later chip: keep it only if every wire is whole.
      if (ORDER.includes(id) && isCircuit(c) && c.wires.every(isWire)) p.solved[id] = c;
      else lost = true;
    }
    for (const [id, c] of Object.entries(map(d.drafts))) {
      if (!ORDER.includes(id) || !isCircuit(c)) {
        lost = true;
        continue;
      }
      // A draft is work in progress: keep the parts and the wires that are whole.
      const wires = c.wires.filter(isWire);
      if (wires.length !== c.wires.length) lost = true;
      p.drafts[id] = { ...c, wires };
    }
    for (const id of Object.keys(map(d.skipped))) {
      if (ORDER.includes(id)) p.skipped[id] = true;
      else lost = true;
    }
    if (typeof d.program === "string" && d.program.length < 20000) p.program = d.program;
    else if (d.program !== undefined) lost = true;
  } catch {
    return { progress: p, lost: true, newer: false }; // unreadable: start fresh in memory; load() keeps a copy of the text
  }
  return { progress: p, lost: lost || newer, newer };
}

/** Read saved progress, dropping anything malformed or naming a chip that doesn't exist. */
export const parse = (raw: string | null): Progress => read(raw).progress;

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

const storage = (): Storage | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export function load(): Progress {
  canSave = true;
  try {
    const ls = storage();
    if (!ls) throw new Error("no storage");
    const raw = ls.getItem(KEY);
    const r = read(raw);
    state = r.progress;
    // Never let the first save wipe what this version couldn't read: keep the text, once.
    if (r.lost && raw !== null && ls.getItem(BACKUP_KEY) === null) ls.setItem(BACKUP_KEY, raw);
    if (r.newer) canSave = false;
  } catch {
    canSave = false;
  }
  return state;
}

export const progress = (): Progress => state;

/**
 * Apply one change to the latest saved progress and write it back. Reading first means two open tabs can't
 * undo each other: a level solved in one tab stays solved when the other saves a draft.
 */
function update(change: (p: Progress) => void): void {
  change(state);
  if (!canSave) return;
  try {
    const ls = storage()!;
    const raw = ls.getItem(KEY);
    const r = read(raw);
    if (r.lost && raw !== null && ls.getItem(BACKUP_KEY) === null) ls.setItem(BACKUP_KEY, raw);
    if (r.newer) {
      canSave = false;
      return;
    }
    const latest = r.progress;
    change(latest);
    // Keep what this tab knows too (e.g. the stored text was unreadable at the start).
    for (const key of ["solved", "drafts"] as const) for (const [id, c] of Object.entries(state[key])) latest[key][id] ??= c;
    for (const id of Object.keys(state.skipped)) if (!latest.solved[id]) latest.skipped[id] = true;
    if (latest.program === undefined && state.program !== undefined) latest.program = state.program;
    state = latest;
    ls.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: progress lasts for this visit only */
  }
}

export function saveDraft(id: string, c: Circuit): void {
  update((p) => {
    p.drafts[id] = c;
  });
}
export function markSolved(id: string, c: Circuit): void {
  const copy = structuredClone(c);
  update((p) => {
    p.solved[id] = copy;
    delete p.skipped[id];
  });
}
export function markSkipped(id: string): void {
  update((p) => {
    if (!p.solved[id]) p.skipped[id] = true;
  });
}
export function saveProgram(src: string): void {
  update((p) => {
    p.program = src;
  });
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
