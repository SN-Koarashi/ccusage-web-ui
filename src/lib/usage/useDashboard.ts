"use client";

import { useMemo } from "react";
import { useIsMutating } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { agentLabel } from "./agents";
import { OTHER_KEY, filterDimensions, filterRange, groupBy } from "./aggregate";
import { todayIn } from "./dates";
import { previousRange, resolveRange, type Filters } from "./filters";
import { projectLabels } from "./labels";
import type { Fact } from "./types";
import { useFilters } from "./useFilters";
import { REFRESH_KEY, useUsage } from "./useUsage";

export interface DashboardScope {
  /** Restrict every slice to one project (the project detail page). */
  projectId?: string;
}

/**
 * Everything a dashboard page derives from the payload and the URL filters.
 * All charts on a page read this one slice, so their numbers agree.
 */
export function useDashboard(scope: DashboardScope = {}) {
  const t = useTranslations();
  const query = useUsage();
  const { filters, update } = useFilters();
  const refreshing = useIsMutating({ mutationKey: REFRESH_KEY }) > 0;
  const data = query.data;
  const { projectId } = scope;

  const derived = useMemo(() => {
    if (!data) return null;
    const today = todayIn(data.config.timezone);
    const range = resolveRange(filters, today, data.range.first);
    const prev = previousRange(filters, range);
    // A fixed project ignores the agent/project filters of the list pages.
    const effective: Filters = projectId ? { ...filters, agents: [], projects: [] } : filters;
    const dims = filterDimensions(data.facts, effective);
    const scoped = projectId ? dims.filter((f) => f.projectId === projectId) : dims;
    const facts = data.facts;
    const rank = (keyOf: (f: Fact) => string) => groupBy(facts, keyOf).map((r) => r.key);
    return {
      today,
      range,
      prev,
      current: filterRange(scoped, range),
      previous: prev ? filterRange(scoped, prev) : null,
      // Color slots follow each entity's rank over all data, so changing
      // filters never repaints one that stays on screen.
      stable: {
        projects: rank((f) => f.projectId),
        models: rank((f) => f.model),
        agents: rank((f) => f.agent),
      },
    };
  }, [data, filters, projectId]);

  const projectNames = useMemo(
    () => (data ? projectLabels(data.projects, t) : new Map<string, string>()),
    [data, t],
  );
  const projectAgents = useMemo(
    () => new Map(data?.projects.map((p) => [p.id, p.agents.map(agentLabel).join(" · ")]) ?? []),
    [data],
  );
  const other = t("charts.other");

  // Stable identity: pages use these in memo dependencies.
  const names = useMemo(
    () => ({
      project: (id: string) => projectNames.get(id) ?? id,
      agent: (key: string) => (key === OTHER_KEY ? other : agentLabel(key)),
      model: (key: string) => (key === OTHER_KEY ? other : key),
      /** Display names of the agents used in a project, highest cost first. */
      agentsOfProject: (id: string) => projectAgents.get(id) ?? "",
    }),
    [projectNames, projectAgents, other],
  );

  return {
    query,
    data,
    filters,
    update,
    derived,
    names,
    /** Hold the last render, dimmed, while data reloads. */
    dimmed: (query.isFetching && !query.isPending) || refreshing,
  };
}

export type Dashboard = ReturnType<typeof useDashboard>;
