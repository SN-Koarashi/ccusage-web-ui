"use client";

import { useCallback, useMemo } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Grid from "@mui/material/Grid";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useLocale, useTranslations } from "next-intl";

import { FilterBar } from "@/components/filters/FilterBar";
import { ChartCard } from "@/components/charts/ChartCard";
import { DataTable } from "@/components/charts/DataTable";
import { RankedBars } from "@/components/charts/RankedBars";
import { OTHER, SERIES } from "@/lib/chart/palette";
import { formatMetric, formatPercent } from "@/lib/format";
import { agentLabel } from "@/lib/usage/agents";
import {
  OTHER_KEY,
  assignSlots,
  dailyTotals,
  groupBy,
  stackedDaily,
  topWithOther,
  type RankedPart,
} from "@/lib/usage/aggregate";
import { projectLabels } from "@/lib/usage/labels";
import { useDashboard } from "@/lib/usage/useDashboard";
import { useRefreshUsage } from "@/lib/usage/useUsage";
import { CalendarHeatmap } from "./CalendarHeatmap";
import { DailyChart, DAILY_TOP_N } from "./DailyChart";
import { KpiRow } from "./KpiRow";
import { ProjectTable } from "./ProjectTable";

const MODELS_TOP_N = 6;

function Loading() {
  return (
    <Stack spacing={2}>
      <Skeleton variant="rounded" height={32} width={520} />
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Skeleton variant="rounded" height={208} />
        </Grid>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Skeleton variant="rounded" height={208} />
        </Grid>
      </Grid>
      <Skeleton variant="rounded" height={420} />
    </Stack>
  );
}

function PartsTable({
  parts,
  metric,
  labelOf,
}: {
  parts: RankedPart[];
  metric: "cost" | "tokens";
  labelOf: (key: string) => string;
}) {
  const t = useTranslations("charts");
  const locale = useLocale();
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <DataTable
      rows={parts}
      rowKey={(p) => p.key}
      columns={[
        { key: "name", label: t("name"), render: (p) => labelOf(p.key) },
        { key: "value", label: t("value"), numeric: true, render: (p) => formatMetric(p.value, metric, locale) },
        {
          key: "share",
          label: t("share"),
          numeric: true,
          render: (p) => formatPercent(total > 0 ? p.value / total : 0, locale, 1),
        },
      ]}
    />
  );
}

export function Overview() {
  const t = useTranslations();
  const { query, data, filters, update, derived } = useDashboard();
  const refresh = useRefreshUsage();
  const dimmed = (query.isFetching && !query.isPending) || refresh.isPending;
  const metric = filters.metric;

  const labels = useMemo(() => (data ? projectLabels(data.projects, t) : new Map<string, string>()), [data, t]);
  const agentByProject = useMemo(
    () => new Map(data?.projects.map((p) => [p.id, p.agent]) ?? []),
    [data],
  );

  const view = useMemo(() => {
    if (!derived) return null;
    const { current, range, stableProjectOrder } = derived;
    const stacked = stackedDaily(current, range, metric, (f) => f.projectId, DAILY_TOP_N);
    const slots = assignSlots(stableProjectOrder, stacked.series.map((s) => s.key), SERIES.length);
    return {
      stacked,
      slots,
      daily: dailyTotals(current, range, metric),
      projects: groupBy(current, (f) => f.projectId, "cost"),
      agents: topWithOther(groupBy(current, (f) => f.agent, metric), 6, metric),
      models: topWithOther(groupBy(current, (f) => f.model, metric), MODELS_TOP_N, metric),
    };
  }, [derived, metric]);

  const labelOf = useCallback((key: string) => labels.get(key) ?? key, [labels]);
  const colorOf = useCallback(
    (key: string) => {
      const slot = view?.slots.get(key);
      return slot == null ? OTHER : SERIES[slot];
    },
    [view],
  );
  const swatchOf = useCallback(
    (key: string) => (view?.slots.has(key) ? colorOf(key) : null),
    [view, colorOf],
  );
  const agentOf = useCallback((id: string) => agentByProject.get(id) ?? "", [agentByProject]);
  const agentName = useCallback(
    (key: string) => (key === OTHER_KEY ? t("charts.other") : agentLabel(key)),
    [t],
  );
  const modelName = useCallback((key: string) => (key === OTHER_KEY ? t("charts.other") : key), [t]);

  if (query.isPending) return <Loading />;

  if (query.error && !data) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" onClick={() => query.refetch()}>
            {t("common.retry")}
          </Button>
        }
      >
        <Typography variant="subtitle2">{t("common.loadFailed")}</Typography>
        <Typography variant="body2" sx={{ fontFamily: "monospace", whiteSpace: "pre-wrap" }}>
          {query.error.message}
        </Typography>
      </Alert>
    );
  }

  if (!data || !derived || !view) return null;
  if (data.facts.length === 0) return <Alert severity="info">{t("common.noData")}</Alert>;

  return (
    <Stack spacing={2}>
      <FilterBar data={data} filters={filters} range={derived.range} onChange={update} />

      <KpiRow current={derived.current} previous={derived.previous} range={derived.range} />

      <DailyChart
        stacked={view.stacked}
        metric={metric}
        labelOf={labelOf}
        colorOf={colorOf}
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
              chart={<RankedBars parts={view.agents} metric={metric} labelOf={agentName} />}
              table={() => <PartsTable parts={view.agents} metric={metric} labelOf={agentName} />}
            />
            <ChartCard
              title={t("charts.models.title")}
              subtitle={t("charts.models.subtitle", { count: MODELS_TOP_N })}
              dimmed={dimmed}
              fill={false}
              empty={view.models.length === 0}
              chart={<RankedBars parts={view.models} metric={metric} labelOf={modelName} />}
              table={() => <PartsTable parts={view.models} metric={metric} labelOf={modelName} />}
            />
          </Stack>
        </Grid>
      </Grid>

      <ProjectTable
        rows={view.projects}
        agentOf={agentOf}
        labelOf={labelOf}
        swatchOf={swatchOf}
        dimmed={dimmed}
      />
    </Stack>
  );
}
