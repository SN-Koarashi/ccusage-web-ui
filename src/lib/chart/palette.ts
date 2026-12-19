import { m3 } from "@/theme/m3Tokens.generated";

/**
 * Chart colors. The categorical slots are the validated reference palette
 * (dark steps), checked against our card surface with the dataviz validator:
 *
 *   node validate_palette.js "<SERIES>" --mode dark --surface "#1d1b20"
 *   → lightness band, chroma floor, adjacent CVD ΔE ≥ 10.1, normal-vision
 *     ΔE ≥ 21.1, contrast ≥ 3:1 — all PASS.
 *
 * The order is part of the CVD safety: never reorder or cycle. Past seven
 * series, fold the tail into "Other" (a neutral, not an eighth hue).
 */
export const SERIES = [
  "#338ced", // blue
  "#e76624", // orange
  "#00a888", // aqua
  "#d28e05", // yellow
  "#e24d8b", // magenta
  "#0aac23", // green
  "#9887ef", // violet
] as const;

/** De-emphasis neutral for "Other" and context marks. */
export const OTHER = "#79757f";

/** Sequential blue ramp, near-surface (low) → light (high) for dark mode. */
export const SEQUENTIAL = ["#0e3d7e", "#1757ac", "#2370cd", "#338ced", "#6aabf1", "#9dc8f7", "#cce3fd"];

/** Chart chrome, derived from the M3 roles of the surrounding UI. */
export const chrome = {
  surface: m3.surfaceContainerLow,
  /** Empty calendar cells, tracks. */
  empty: m3.surfaceContainerHigh,
  grid: m3.surfaceContainerHighest,
  axis: m3.outlineVariant,
  textPrimary: m3.onSurface,
  textSecondary: m3.onSurfaceVariant,
  tooltipBg: m3.surfaceContainerHighest,
} as const;

/** White reads on every dark categorical step. */
export const LABEL_ON_FILL = "#ffffff";

/** Color of a key given its slot map; unslotted keys (and Other) are neutral. */
export function slotColor(slots: Map<string, number>, key: string): string {
  const slot = slots.get(key);
  return slot == null ? OTHER : SERIES[slot];
}


/**
 * Status colors (reference palette): reserved for state, never a series.
 * Always shown with an icon and a label, never by color alone.
 */
export const STATUS = {
  good: "#0aac23",
  warning: "#fbb315",
  critical: "#dc3c3d",
} as const;
