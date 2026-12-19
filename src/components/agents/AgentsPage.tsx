"use client";

import { useMemo } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useLocale, useTranslations } from "next-intl";

import { ChartCard } from "@/components/charts/ChartCard";
import { DataTable } from "@/components/charts/DataTable";
import { DAILY_TOP_N, StackedDailyChart } from "@/components/charts/StackedDailyChart";
import { DashboardStates } from "@/components/dashboard/DataStates";
import { FilterBar } from "@/components/filters/FilterBar";
import { SERIES, slotColor } from "@/lib/chart/palette";
import { formatCost, formatInteger, formatPercent, formatTokens } from "@/lib/format";
import { agentLabel } from "@/lib/usage/agents";
import { assignSlots, groupBy, stackedDaily, type GroupRow } from "@/lib/usage/aggregate";
import { useDashboard } from "@/lib/usage/useDashboard";

const SEP = "\u0000";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <Typography variant="caption" color="text.secondary" component="div">
        {label}
      </Typography>
      <Typography variant="body1" sx={{ fontWeight: 500 }}>
        {value}
      </Typography>
    </div>
  );
}

/** Small multiples: one card per agent, same fields in the same places. */
function AgentCard({
  row,
  share,
  topModel,
  color,
}: {
  row: GroupRow;
  share: number;
  topModel: string;
  color: string;
}) {
  const t = useTranslations("agents");
  const locale = useLocale();
  const perMillion = row.tokens > 0 ? (row.cost / row.tokens) * 1_000_000 : 0;
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1 }}>
          <Box aria-hidden sx={{ width: 10, height: 10, borderRadius: "2px", bgcolor: color }} />
          <Typography variant="subtitle1" component="h3">
            {agentLabel(row.key)}
          </Typography>
        </Stack>
        <Typography sx={{ fontSize: 32, lineHeight: 1.15 }}>{formatCost(row.cost, locale)}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {formatTokens(row.tokens, locale)} token
        </Typography>
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1.5 }}>
          <Stat label={t("share")} value={formatPercent(share, locale, 1)} />
          <Stat label={t("costPerMillion")} value={formatCost(perMillion, locale)} />
          <Stat label={t("activeDays")} value={formatInteger(row.activeDays, locale)} />
          <Stat label={t("topModel")} value={topModel} />
        </Box>
      </CardContent>
    </Card>
  );
}

export function AgentsPage() {
  const t = useTranslations();
  const locale = useLocale();
  const dash = useDashboard();
  const { filters, update, derived, names, dimmed } = dash;
  const metric = filters.metric;

  const view = useMemo(() => {
    if (!derived) return null;
    const { current, range, stable } = derived;
    const agents = groupBy(current, (f) => f.agent, "cost");
    const totalCost = agents.reduce((s, r) => s + r.cost, 0);
    const pairs = groupBy(current, (f) => `${f.agent}${SEP}${f.model}`, "cost").map((r) => {
      const [agent, model] = r.key.split(SEP);
      return { ...r, agent, model };
    });
    const agentCost = new Map(agents.map((a) => [a.key, a.cost]));
    const agentRank = new Map(agents.map((a, i) => [a.key, i]));
    pairs.sort((a, b) => (agentRank.get(a.agent) ?? 0) - (agentRank.get(b.agent) ?? 0) || b.cost - a.cost);
    const topModel = new Map<string, string>();
    for (const p of pairs) if (!topModel.has(p.agent)) topModel.set(p.agent, p.model);
    const stacked = stackedDaily(current, range, metric, (f) => f.agent, DAILY_TOP_N);
    return {
      agents,
      totalCost,
      pairs,
      agentCost,
      topModel,
      stacked,
      // Slots for every agent on screen (cards included), by overall rank.
      slots: assignSlots(stable.agents, agents.map((a) => a.key), SERIES.length),
    };
  }, [derived, metric]);

  return (
    <DashboardStates dash={dash}>
      {({ data, derived }) =>
        view && (
          <Stack spacing={2}>
            <FilterBar data={data} filters={filters} range={derived.range} onChange={update} />

            {data.projects.some((p) => p.unattributed) && (
              <Alert severity="info" variant="outlined">
                {t("agents.unattributedNote")}
              </Alert>
            )}

            <Grid container spacing={2} sx={{ opacity: dimmed ? 0.55 : 1, transition: "opacity 150ms" }}>
              {view.agents.map((row) => (
                <Grid key={row.key} size={{ xs: 12, sm: 6, lg: 4 }}>
                  <AgentCard
                    row={row}
                    share={view.totalCost > 0 ? row.cost / view.totalCost : 0}
                    topModel={view.topModel.get(row.key) ?? "—"}
                    color={slotColor(view.slots, row.key)}
                  />
                </Grid>
              ))}
            </Grid>

            <StackedDailyChart
              title={t("agents.daily.title")}
              stacked={view.stacked}
              metric={metric}
              labelOf={names.agent}
              colorOf={(key) => slotColor(view.slots, key)}
              dimmed={dimmed}
            />

            <ChartCard
              title={t("agents.models.title")}
              subtitle={t("agents.models.subtitle")}
              dimmed={dimmed}
              empty={view.pairs.length === 0}
              chart={
                <DataTable
                  rows={view.pairs}
                  rowKey={(r) => r.key}
                  maxHeight={480}
                  columns={[
                    { key: "agent", label: t("columns.agent"), render: (r) => agentLabel(r.agent) },
                    { key: "model", label: t("columns.model"), render: (r) => r.model },
                    { key: "cost", label: t("columns.cost"), numeric: true, render: (r) => formatCost(r.cost, locale) },
                    {
                      key: "share",
                      label: t("charts.share"),
                      numeric: true,
                      render: (r) => {
                        const total = view.agentCost.get(r.agent) ?? 0;
                        return formatPercent(total > 0 ? r.cost / total : 0, locale, 1);
                      },
                    },
                    { key: "tokens", label: t("columns.tokens"), numeric: true, render: (r) => formatTokens(r.tokens, locale) },
                    { key: "days", label: t("columns.activeDays"), numeric: true, render: (r) => formatInteger(r.activeDays, locale) },
                  ]}
                />
              }
            />
          </Stack>
        )
      }
    </DashboardStates>
  );
}
