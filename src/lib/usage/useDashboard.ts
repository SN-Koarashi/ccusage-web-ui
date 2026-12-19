"use client";

import { useMemo } from "react";

import { filterDimensions, filterRange, groupBy } from "./aggregate";
import { todayIn } from "./dates";
import { previousRange, resolveRange } from "./filters";
import { useFilters } from "./useFilters";
import { useUsage } from "./useUsage";

/**
 * Everything a dashboard page derives from the payload and the URL filters.
 * All charts on a page read this one slice, so their numbers agree.
 */
export function useDashboard() {
  const query = useUsage();
  const { filters, update } = useFilters();
  const data = query.data;

  const derived = useMemo(() => {
    if (!data) return null;
    const today = todayIn(data.config.timezone);
    const range = resolveRange(filters, today, data.range.first);
    const prev = previousRange(filters, range);
    const scoped = filterDimensions(data.facts, filters);
    return {
      today,
      range,
      prev,
      current: filterRange(scoped, range),
      previous: prev ? filterRange(scoped, prev) : null,
      // Color slots follow each project's rank over all data, so changing
      // filters never repaints a project that stays on screen.
      stableProjectOrder: groupBy(data.facts, (f) => f.projectId).map((r) => r.key),
    };
  }, [data, filters]);

  return { query, data, filters, update, derived };
}
