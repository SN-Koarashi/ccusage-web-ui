import { eachDay } from "./dates";
import type { DateRange, Filters, Metric } from "./filters";
import type { Fact } from "./types";

/** Key of the bucket that collects everything past the top N. */
export const OTHER_KEY = "__other__";

export function factTokens(f: Fact): number {
  return f.input + f.output + f.cacheCreate + f.cacheRead + f.reasoning;
}

export function metricValue(f: Fact, metric: Metric): number {
  return metric === "cost" ? f.cost : factTokens(f);
}

/** Agent / project / model filters only (no dates). */
export function filterDimensions(facts: Fact[], filters: Filters): Fact[] {
  const agents = filters.agents.length ? new Set(filters.agents) : null;
  const projects = filters.projects.length ? new Set(filters.projects) : null;
  const models = filters.models.length ? new Set(filters.models) : null;
  return facts.filter(
    (f) =>
      (!agents || agents.has(f.agent)) &&
      (!projects || projects.has(f.projectId)) &&
      (!models || models.has(f.model)),
  );
}

export function filterRange(facts: Fact[], range: DateRange): Fact[] {
  return facts.filter((f) => f.date >= range.from && f.date <= range.to);
}

export interface Totals {
  cost: number;
  tokens: number;
  input: number;
  output: number;
  cacheCreate: number;
  cacheRead: number;
  reasoning: number;
  /** Days with any usage. */
  activeDays: number;
  /** Projects with any usage. */
  projects: number;
}

export function summarize(facts: Fact[]): Totals {
  const t: Totals = {
    cost: 0,
    tokens: 0,
    input: 0,
    output: 0,
    cacheCreate: 0,
    cacheRead: 0,
    reasoning: 0,
    activeDays: 0,
    projects: 0,
  };
  const days = new Set<string>();
  const projects = new Set<string>();
  for (const f of facts) {
    t.cost += f.cost;
    t.tokens += factTokens(f);
    t.input += f.input;
    t.output += f.output;
    t.cacheCreate += f.cacheCreate;
    t.cacheRead += f.cacheRead;
    t.reasoning += f.reasoning;
    days.add(f.date);
    projects.add(f.projectId);
  }
  t.activeDays = days.size;
  t.projects = projects.size;
  return t;
}

/** Share of prompt tokens served from cache; null when there were none. */
export function cacheHitRate(t: Pick<Totals, "input" | "cacheCreate" | "cacheRead">): number | null {
  const prompt = t.input + t.cacheCreate + t.cacheRead;
  return prompt > 0 ? t.cacheRead / prompt : null;
}

/** Relative change; null when there is nothing to compare against. */
export function delta(current: number, previous: number | null | undefined): number | null {
  if (previous == null || previous === 0) return null;
  return (current - previous) / previous;
}

/** One value per day of the range, zero-filled for days without usage. */
export function dailyTotals(facts: Fact[], range: DateRange, metric: Metric): number[] {
  const dates = eachDay(range.from, range.to);
  const index = new Map(dates.map((d, i) => [d, i]));
  const values = new Array<number>(dates.length).fill(0);
  for (const f of facts) {
    const i = index.get(f.date);
    if (i != null) values[i] += metricValue(f, metric);
  }
  return values;
}

export interface GroupRow {
  key: string;
  cost: number;
  tokens: number;
  input: number;
  output: number;
  cacheCreate: number;
  cacheRead: number;
  reasoning: number;
  activeDays: number;
  lastDate: string;
}

/** Totals per key, largest `metric` first. */
export function groupBy(
  facts: Fact[],
  keyOf: (f: Fact) => string,
  metric: Metric = "cost",
): GroupRow[] {
  const rows = new Map<string, GroupRow & { days: Set<string> }>();
  for (const f of facts) {
    const key = keyOf(f);
    let r = rows.get(key);
    if (!r) {
      r = {
        key,
        cost: 0,
        tokens: 0,
        input: 0,
        output: 0,
        cacheCreate: 0,
        cacheRead: 0,
        reasoning: 0,
        activeDays: 0,
        lastDate: f.date,
        days: new Set(),
      };
      rows.set(key, r);
    }
    r.cost += f.cost;
    r.tokens += factTokens(f);
    r.input += f.input;
    r.output += f.output;
    r.cacheCreate += f.cacheCreate;
    r.cacheRead += f.cacheRead;
    r.reasoning += f.reasoning;
    r.days.add(f.date);
    if (f.date > r.lastDate) r.lastDate = f.date;
  }
  return [...rows.values()]
    .map(({ days, ...r }) => ({ ...r, activeDays: days.size }))
    .sort((a, b) => b[metric] - a[metric] || a.key.localeCompare(b.key));
}

export interface RankedPart {
  key: string;
  value: number;
}

/** Top `n` rows by `metric`; the rest folded into one {@link OTHER_KEY} part. */
export function topWithOther(rows: GroupRow[], n: number, metric: Metric): RankedPart[] {
  const sorted = [...rows].sort((a, b) => b[metric] - a[metric]);
  const head = sorted.slice(0, n).map((r) => ({ key: r.key, value: r[metric] }));
  const rest = sorted.slice(n).reduce((sum, r) => sum + r[metric], 0);
  return rest > 0 ? [...head, { key: OTHER_KEY, value: rest }] : head;
}

export interface StackedSeries {
  key: string;
  values: number[];
  total: number;
}

export interface Stacked {
  dates: string[];
  /** Largest first; {@link OTHER_KEY} last when present. */
  series: StackedSeries[];
}

/**
 * Daily values split by `keyOf`, keeping the `topN` largest keys over the
 * range and folding the rest into {@link OTHER_KEY}.
 */
export function stackedDaily(
  facts: Fact[],
  range: DateRange,
  metric: Metric,
  keyOf: (f: Fact) => string,
  topN: number,
): Stacked {
  const dates = eachDay(range.from, range.to);
  const index = new Map(dates.map((d, i) => [d, i]));
  const top = new Set(
    groupBy(facts, keyOf, metric)
      .filter((r) => r[metric] > 0)
      .slice(0, topN)
      .map((r) => r.key),
  );

  const byKey = new Map<string, number[]>();
  for (const f of facts) {
    const i = index.get(f.date);
    if (i == null) continue;
    const raw = keyOf(f);
    const key = top.has(raw) ? raw : OTHER_KEY;
    let values = byKey.get(key);
    if (!values) {
      values = new Array<number>(dates.length).fill(0);
      byKey.set(key, values);
    }
    values[i] += metricValue(f, metric);
  }

  const series = [...byKey.entries()]
    .map(([key, values]) => ({ key, values, total: values.reduce((a, b) => a + b, 0) }))
    .filter((s) => s.total > 0)
    .sort((a, b) => {
      if (a.key === OTHER_KEY) return 1;
      if (b.key === OTHER_KEY) return -1;
      return b.total - a.total || a.key.localeCompare(b.key);
    });

  return { dates, series };
}

/**
 * Color slots that follow the entity, not its rank in the current view.
 *
 * `stableOrder` ranks every key over the whole dataset (unfiltered); its first
 * `slots` keys own a fixed slot, so filtering never repaints them. A visible
 * key outside that set borrows a slot no other visible key uses.
 */
export function assignSlots(
  stableOrder: string[],
  visible: string[],
  slots: number,
): Map<string, number> {
  const owned = new Map(stableOrder.slice(0, slots).map((k, i) => [k, i]));
  const result = new Map<string, number>();
  const taken = new Set<number>();

  for (const key of visible) {
    const slot = owned.get(key);
    if (slot != null) {
      result.set(key, slot);
      taken.add(slot);
    }
  }

  // Slots owned by keys that are not on screen are free to lend.
  const free = Array.from({ length: slots }, (_, i) => i).filter((i) => !taken.has(i));
  for (const key of visible) {
    if (key === OTHER_KEY || result.has(key)) continue;
    const slot = free.shift();
    if (slot != null) result.set(key, slot);
  }
  return result;
}

/** The `n` largest keys by `metric` (non-zero only), largest first. */
export function topKeys(
  facts: Fact[],
  keyOf: (f: Fact) => string,
  metric: Metric,
  n: number,
): string[] {
  return groupBy(facts, keyOf, metric)
    .filter((r) => r[metric] > 0)
    .slice(0, n)
    .map((r) => r.key);
}

