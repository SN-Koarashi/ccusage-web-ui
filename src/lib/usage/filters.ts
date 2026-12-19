import { addDays, daysBetween, isDate, monthStart } from "./dates";

/**
 * Dashboard filters. They live in the URL query string so a view can be
 * bookmarked or shared; every chart on a page reads the same slice.
 */

export const RANGE_PRESETS = ["7d", "30d", "90d", "mtd", "all"] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];
export type RangeKind = RangePreset | "custom";

export type Metric = "cost" | "tokens";

export interface Filters {
  range: RangeKind;
  /** Only for `custom`. */
  from?: string;
  to?: string;
  /** Empty = all. */
  agents: string[];
  projects: string[];
  models: string[];
  metric: Metric;
}

export const DEFAULT_RANGE: RangePreset = "30d";

function list(value: string | null): string[] {
  if (!value) return [];
  return [...new Set(value.split(",").map((v) => v.trim()).filter(Boolean))];
}

type QueryLike = { get(name: string): string | null };

export function parseFilters(query: QueryLike): Filters {
  const rawRange = query.get("range");
  const from = query.get("from");
  const to = query.get("to");

  let range: RangeKind = DEFAULT_RANGE;
  if (rawRange === "custom" && isDate(from) && isDate(to)) range = "custom";
  else if ((RANGE_PRESETS as readonly string[]).includes(rawRange ?? "")) {
    range = rawRange as RangePreset;
  }

  return {
    range,
    ...(range === "custom"
      ? from! <= to!
        ? { from: from!, to: to! }
        : { from: to!, to: from! }
      : {}),
    agents: list(query.get("agents")),
    projects: list(query.get("projects")),
    models: list(query.get("models")),
    metric: query.get("metric") === "tokens" ? "tokens" : "cost",
  };
}

/** Inverse of {@link parseFilters}; defaults are left out to keep URLs short. */
export function serializeFilters(filters: Filters): URLSearchParams {
  const q = new URLSearchParams();
  if (filters.range !== DEFAULT_RANGE) q.set("range", filters.range);
  if (filters.range === "custom" && filters.from && filters.to) {
    q.set("from", filters.from);
    q.set("to", filters.to);
  }
  if (filters.agents.length) q.set("agents", filters.agents.join(","));
  if (filters.projects.length) q.set("projects", filters.projects.join(","));
  if (filters.models.length) q.set("models", filters.models.join(","));
  if (filters.metric !== "cost") q.set("metric", filters.metric);
  return q;
}

export interface DateRange {
  from: string;
  to: string;
}

/**
 * Concrete dates for the selected range.
 * @param today  today in the data's timezone
 * @param first  earliest date with data, for `all`
 */
export function resolveRange(filters: Filters, today: string, first: string | null): DateRange {
  switch (filters.range) {
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "30d":
      return { from: addDays(today, -29), to: today };
    case "90d":
      return { from: addDays(today, -89), to: today };
    case "mtd":
      return { from: monthStart(today), to: today };
    case "all":
      return { from: first && first < today ? first : today, to: today };
    case "custom":
      return { from: filters.from!, to: filters.to! };
  }
}

/** The equally long period right before `range`, for deltas; none for `all`. */
export function previousRange(filters: Filters, range: DateRange): DateRange | null {
  if (filters.range === "all") return null;
  const length = daysBetween(range.from, range.to) + 1;
  return { from: addDays(range.from, -length), to: addDays(range.from, -1) };
}
