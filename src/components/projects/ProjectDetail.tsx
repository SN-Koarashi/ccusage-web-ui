"use client";

import { useMemo } from "react";
import { useParams } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ArrowBack from "@mui/icons-material/ArrowBack";
import { useTranslations } from "next-intl";

import { ChartCard } from "@/components/charts/ChartCard";
import { PartsTable } from "@/components/charts/PartsTable";
import { RankedBars } from "@/components/charts/RankedBars";
import { SessionTable } from "@/components/charts/SessionTable";
import { DAILY_TOP_N, StackedDailyChart } from "@/components/charts/StackedDailyChart";
import { DashboardStates } from "@/components/dashboard/DataStates";
import { FilterBar } from "@/components/filters/FilterBar";
import { RemountOnHide } from "@/components/layout/RemountOnHide";
import { KpiRow } from "@/components/overview/KpiRow";
import { Link, useRouter } from "@/i18n/navigation";
import { SERIES, slotColor } from "@/lib/chart/palette";
import { agentLabel } from "@/lib/usage/agents";
import { assignSlots, groupBy, stackedDaily, summarize, topWithOther, type RankedPart } from "@/lib/usage/aggregate";
import { sessionHref, withFilters } from "@/lib/usage/links";
import { useDashboard } from "@/lib/usage/useDashboard";
import { useSessions } from "@/lib/usage/useUsage";

function decode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

const TOKEN_TYPES = ["input", "output", "cacheCreate", "cacheRead", "reasoning"] as const;

export function ProjectDetail() {
  const t = useTranslations();
  const params = useParams<{ id: string }>();
  const id = decode(params.id);
  const dash = useDashboard({ projectId: id });
  const { filters, update, derived, names, dimmed, data } = dash;
  const sessionsQuery = useSessions();
  const router = useRouter();
  const metric = filters.metric;
  const project = data?.projects.find((p) => p.id === id);
  const back = withFilters("/projects", filters);
  const multiAgent = (project?.agents.length ?? 0) > 1;

  const view = useMemo(() => {
    if (!derived) return null;
    const { current, range, stable } = derived;
    const stacked = stackedDaily(current, range, metric, (f) => f.model, DAILY_TOP_N);
    const totals = summarize(current);
    const tokenParts: RankedPart[] = TOKEN_TYPES.map((k) => ({ key: k, value: totals[k] })).filter(
      (p) => p.value > 0 || p.key !== "reasoning",
    );
    return {
      stacked,
      slots: assignSlots(stable.models, stacked.series.map((s) => s.key), SERIES.length),
      models: topWithOther(groupBy(current, (f) => f.model, metric), 6, metric),
      agents: topWithOther(groupBy(current, (f) => f.agent, metric), 6, metric),
      tokenParts: tokenParts.sort((a, b) => b.value - a.value),
    };
  }, [derived, metric]);

  const sessions = useMemo(() => {
    const all = sessionsQuery.data?.sessions;
    if (!all || !derived) return [];
    const { from, to } = derived.range;
    const models = filters.models.length ? new Set(filters.models) : null;
    return all.filter(
      (s) =>
        s.projectId === id &&
        s.lastDate >= from &&
        s.firstDate <= to &&
        (!models || s.models.some((m) => models.has(m))),
    );
  }, [sessionsQuery.data, derived, id, filters.models]);

  const tokenLabel = (key: string) => t(`columns.${key as (typeof TOKEN_TYPES)[number]}`);

  return (
    <DashboardStates dash={dash}>
      {({ data, derived }) =>
        !project ? (
          <Stack spacing={2} sx={{ alignItems: "flex-start" }}>
            <Alert severity="warning" sx={{ width: "100%" }}>
              <Typography variant="subtitle2">{t("detail.notFound")}</Typography>
              {t("detail.notFoundBody")}
            </Alert>
            <RemountOnHide>
              <Button component={Link} href={back} startIcon={<ArrowBack />}>
                {t("detail.back")}
              </Button>
            </RemountOnHide>
          </Stack>
        ) : (
          view && (
            <Stack spacing={2}>
              <Box>
                <RemountOnHide>
                  <Button component={Link} href={back} startIcon={<ArrowBack />} size="small" sx={{ ml: -1, mb: 1 }}>
                    {t("detail.back")}
                  </Button>
                </RemountOnHide>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap" }} useFlexGap>
                  <Typography variant="h5" component="h2">
                    {names.project(project.id)}
                  </Typography>
                  {project.agents.map((a) => (
                    <Chip key={a} label={agentLabel(a)} size="small" />
                  ))}
                </Stack>
                {!project.unattributed && (
                  <Typography variant="body2" color="text.secondary" sx={{ fontFamily: "monospace", mt: 0.5 }}>
                    {t("detail.path")}: {project.path ?? project.raw}
                  </Typography>
                )}
              </Box>

              <FilterBar
                data={data}
                filters={filters}
                range={derived.range}
                onChange={update}
                dimensions={["models"]}
              />

              <KpiRow current={derived.current} previous={derived.previous} range={derived.range} />

              <StackedDailyChart
                title={t("detail.dailyByModel.title")}
                subtitle={t("detail.dailyByModel.subtitle", { count: DAILY_TOP_N })}
                stacked={view.stacked}
                metric={metric}
                labelOf={names.model}
                colorOf={(key) => slotColor(view.slots, key)}
                dimmed={dimmed}
              />

              <Grid container spacing={2}>
                {multiAgent && (
                  <Grid size={{ xs: 12, md: 4 }}>
                    <ChartCard
                      title={t("detail.agents.title")}
                      subtitle={t("detail.agents.subtitle")}
                      dimmed={dimmed}
                      empty={view.agents.length === 0}
                      chart={<RankedBars parts={view.agents} metric={metric} labelOf={names.agent} />}
                      table={() => <PartsTable parts={view.agents} metric={metric} labelOf={names.agent} />}
                    />
                  </Grid>
                )}
                <Grid size={{ xs: 12, md: multiAgent ? 4 : 6 }}>
                  <ChartCard
                    title={t("detail.tokenTypes.title")}
                    subtitle={t("detail.tokenTypes.subtitle")}
                    dimmed={dimmed}
                    empty={derived.current.length === 0}
                    chart={<RankedBars parts={view.tokenParts} metric="tokens" labelOf={tokenLabel} />}
                    table={() => <PartsTable parts={view.tokenParts} metric="tokens" labelOf={tokenLabel} />}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: multiAgent ? 4 : 6 }}>
                  <ChartCard
                    title={t("detail.models.title")}
                    subtitle={t("detail.models.subtitle")}
                    dimmed={dimmed}
                    empty={view.models.length === 0}
                    chart={<RankedBars parts={view.models} metric={metric} labelOf={names.model} />}
                    table={() => <PartsTable parts={view.models} metric={metric} labelOf={names.model} />}
                  />
                </Grid>
              </Grid>

              <ChartCard
                title={t("detail.sessions.title")}
                subtitle={t("detail.sessions.subtitle")}
                dimmed={dimmed}
                chart={
                  !project.agents.includes("claude") ? (
                    <Typography color="text.secondary" sx={{ py: 4, textAlign: "center" }}>
                      {t("detail.sessions.unavailable")}
                    </Typography>
                  ) : sessions.length === 0 && !sessionsQuery.isPending ? (
                    <Typography color="text.secondary" sx={{ py: 4, textAlign: "center" }}>
                      {t("detail.sessions.empty")}
                    </Typography>
                  ) : (
                    <SessionTable
                      sessions={sessions}
                      label={t("detail.sessions.title")}
                      onOpen={(sid) => router.push(sessionHref(sid, filters))}
                    />
                  )
                }
              />
            </Stack>
          )
        )
      }
    </DashboardStates>
  );
}
