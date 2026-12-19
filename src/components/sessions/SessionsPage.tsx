"use client";

import { useCallback, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useLocale, useTranslations } from "next-intl";

import { ChartCard } from "@/components/charts/ChartCard";
import { SessionTable } from "@/components/charts/SessionTable";
import { DashboardStates, LoadError } from "@/components/dashboard/DataStates";
import { FilterBar } from "@/components/filters/FilterBar";
import { usePathname, useRouter } from "@/i18n/navigation";
import { formatCost, formatInteger, formatSpan } from "@/lib/format";
import { useDashboard } from "@/lib/usage/useDashboard";
import { useSessions } from "@/lib/usage/useUsage";
import { SessionSheet } from "./SessionSheet";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent>
        <Typography variant="body2" color="text.secondary" component="h3">
          {label}
        </Typography>
        <Typography sx={{ fontSize: 28, lineHeight: 1.2, fontWeight: 500 }}>{value}</Typography>
      </CardContent>
    </Card>
  );
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function SessionsPage() {
  const t = useTranslations();
  const locale = useLocale();
  const dash = useDashboard();
  const { filters, update, derived, names, dimmed } = dash;
  const sessionsQuery = useSessions();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const openId = searchParams.get("session");

  // The open session lives in the URL next to the filters, so it can be linked.
  const setOpen = useCallback(
    (id: string | null) => {
      const query = new URLSearchParams(searchParams.toString());
      if (id) query.set("session", id);
      else query.delete("session");
      const qs = query.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [searchParams, pathname, router],
  );

  const sessions = useMemo(() => {
    const all = sessionsQuery.data?.sessions;
    if (!all || !derived) return [];
    const { from, to } = derived.range;
    const agents = filters.agents.length ? new Set(filters.agents) : null;
    const projects = filters.projects.length ? new Set(filters.projects) : null;
    const models = filters.models.length ? new Set(filters.models) : null;
    return all.filter(
      (s) =>
        s.lastDate >= from &&
        s.firstDate <= to &&
        (!agents || agents.has(s.agent)) &&
        (!projects || projects.has(s.projectId)) &&
        (!models || s.models.some((m) => models.has(m))),
    );
  }, [sessionsQuery.data, derived, filters]);

  const stats = useMemo(() => {
    const total = sessions.reduce((s, x) => s + x.cost, 0);
    const spans = sessions.map((s) => new Date(s.lastActivity).getTime() - new Date(s.firstActivity).getTime());
    return { total, avg: sessions.length ? total / sessions.length : 0, medianSpan: median(spans) };
  }, [sessions]);

  // Look the open session up in all sessions, so a link still opens it when
  // it falls outside the current date range.
  const open = openId ? (sessionsQuery.data?.sessions.find((s) => s.id === openId) ?? null) : null;
  const projectColumn = useMemo(() => ({ header: t("columns.project"), nameOf: names.project }), [t, names]);

  return (
    <DashboardStates dash={dash}>
      {({ data, derived }) => (
        <Stack spacing={2}>
          <FilterBar data={data} filters={filters} range={derived.range} onChange={update} />

          {data.agents.some((a) => a !== "claude") && (
            <Alert severity="info" variant="outlined">
              {t("sessions.onlyClaude")}
            </Alert>
          )}

          {sessionsQuery.error ? (
            <LoadError error={sessionsQuery.error} onRetry={() => sessionsQuery.refetch()} />
          ) : (
            <>
              <Grid container spacing={2} sx={{ opacity: dimmed ? 0.55 : 1, transition: "opacity 150ms" }}>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat label={t("sessions.count")} value={formatInteger(sessions.length, locale)} />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat label={t("sessions.total")} value={formatCost(stats.total, locale)} />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat label={t("sessions.avgCost")} value={formatCost(stats.avg, locale)} />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <Stat
                    label={t("sessions.medianSpan")}
                    value={sessions.length ? formatSpan(stats.medianSpan, locale) : "—"}
                  />
                </Grid>
              </Grid>

              <ChartCard
                title={t("sessions.list.title")}
                subtitle={t("sessions.list.subtitle")}
                dimmed={dimmed}
                empty={!sessionsQuery.isPending && sessions.length === 0}
                chart={
                  <SessionTable
                    sessions={sessions}
                    label={t("sessions.list.title")}
                    projectColumn={projectColumn}
                    onOpen={setOpen}
                  />
                }
              />
            </>
          )}

          <SessionSheet
            session={open}
            missing={openId != null && !open && !sessionsQuery.isPending}
            projectName={names.project}
            filters={filters}
            onClose={() => setOpen(null)}
          />
        </Stack>
      )}
    </DashboardStates>
  );
}
