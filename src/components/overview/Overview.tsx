"use client";

import { useMemo } from "react";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import { useTranslations } from "next-intl";

import { DashboardStates } from "@/components/dashboard/DataStates";
import { FilterBar } from "@/components/filters/FilterBar";
import { ChartCard } from "@/components/charts/ChartCard";
import { PartsTable } from "@/components/charts/PartsTable";
import { ProjectTable } from "@/components/charts/ProjectTable";
import { RankedBars } from "@/components/charts/RankedBars";
import { DAILY_TOP_N, StackedDailyChart } from "@/components/charts/StackedDailyChart";
import { SERIES, slotColor } from "@/lib/chart/palette";
import {
  assignSlots,
  dailyTotals,
  groupBy,
  stackedDaily,
  topWithOther,
} from "@/lib/usage/aggregate";
import { projectHref } from "@/lib/usage/links";
import { useDashboard } from "@/lib/usage/useDashboard";
import { CalendarHeatmap } from "./CalendarHeatmap";
import { KpiRow } from "./KpiRow";

const MODELS_TOP_N = 6;

export function Overview() {
  const t = useTranslations();
  const dash = useDashboard();
  const { filters, update, derived, names, dimmed } = dash;
  const metric = filters.metric;

  const view = useMemo(() => {
    if (!derived) return null;
    const { current, range, stable } = derived;
    const stacked = stackedDaily(current, range, metric, (f) => f.projectId, DAILY_TOP_N);
    const slots = assignSlots(stable.projects, stacked.series.map((s) => s.key), SERIES.length);
    return {
      stacked,
      slots,
      daily: dailyTotals(current, range, metric),
      projects: groupBy(current, (f) => f.projectId, "cost"),
      agents: topWithOther(groupBy(current, (f) => f.agent, metric), 6, metric),
      models: topWithOther(groupBy(current, (f) => f.model, metric), MODELS_TOP_N, metric),
    };
  }, [derived, metric]);

  return (
    <DashboardStates dash={dash}>
      {({ data, derived }) =>
        view && (
          <Stack spacing={2}>
            <FilterBar data={data} filters={filters} range={derived.range} onChange={update} />

            <KpiRow current={derived.current} previous={derived.previous} range={derived.range} />

            <StackedDailyChart
              title={t("charts.daily.title")}
              subtitle={t("charts.daily.subtitle", { count: DAILY_TOP_N })}
              stacked={view.stacked}
              metric={metric}
              labelOf={names.project}
              colorOf={(key) => slotColor(view.slots, key)}
              dimmed={dimmed}
            />

            <Grid container spacing={2}>
              <Grid size={{ xs: 12, lg: 7 }}>
                <CalendarHeatmap values={view.daily} range={derived.range} metric={metric} dimmed={dimmed} />
              </Grid>
              <Grid size={{ xs: 12, md: 6, lg: 5 }}>
                <Stack spacing={2}>
                  <ChartCard
                    title={t("charts.agents.title")}
                    subtitle={t("charts.agents.subtitle")}
                    dimmed={dimmed}
                    fill={false}
                    empty={view.agents.length === 0}
                    chart={<RankedBars parts={view.agents} metric={metric} labelOf={names.agent} />}
                    table={() => <PartsTable parts={view.agents} metric={metric} labelOf={names.agent} />}
                  />
                  <ChartCard
                    title={t("charts.models.title")}
                    subtitle={t("charts.models.subtitle", { count: MODELS_TOP_N })}
                    dimmed={dimmed}
                    fill={false}
                    empty={view.models.length === 0}
                    chart={<RankedBars parts={view.models} metric={metric} labelOf={names.model} />}
                    table={() => <PartsTable parts={view.models} metric={metric} labelOf={names.model} />}
                  />
                </Stack>
              </Grid>
            </Grid>

            <ProjectTable
              rows={view.projects}
              agentsOf={names.agentsOfProject}
              labelOf={names.project}
              swatchOf={(key) => (view.slots.has(key) ? slotColor(view.slots, key) : null)}
              hrefOf={(id) => projectHref(id, filters)}
              dimmed={dimmed}
            />
          </Stack>
        )
      }
    </DashboardStates>
  );
}
