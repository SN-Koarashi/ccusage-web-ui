"use client";

import { useMemo } from "react";
import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { useLocale, useTranslations } from "next-intl";

import { ChartCard } from "@/components/charts/ChartCard";
import { DashboardStates, LoadError } from "@/components/dashboard/DataStates";
import { FilterBar } from "@/components/filters/FilterBar";
import { gridLocaleText } from "@/lib/gridLocale";
import { formatCost, formatDateTimeShort, formatSpan, formatTokens } from "@/lib/format";
import type { BlockInfo } from "@/lib/usage/types";
import { useDashboard } from "@/lib/usage/useDashboard";
import { useBlocks } from "@/lib/usage/useUsage";
import { useNow } from "@/lib/useNow";
import { ActiveBlock } from "./ActiveBlock";
import { BlocksTimeline } from "./BlocksTimeline";

type Row = BlockInfo & { activeMs: number; costPerHour: number };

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

export function BlocksPage() {
  const t = useTranslations();
  const locale = useLocale();
  const dash = useDashboard();
  const { filters, update, derived, dimmed } = dash;
  const blocksQuery = useBlocks();
  const now = useNow();

  const view = useMemo(() => {
    const all = blocksQuery.data?.blocks;
    if (!all || !derived) return null;
    const { from, to } = derived.range;
    const rows: Row[] = all
      .filter((b) => b.startDate >= from && b.startDate <= to)
      .map((b) => {
        const activeMs = new Date(b.actualEnd ?? b.end).getTime() - new Date(b.start).getTime();
        return { ...b, activeMs, costPerHour: activeMs > 60_000 ? b.cost / (activeMs / 3_600_000) : 0 };
      });
    // With peers merged in, several machines can have an active block: show this one's first.
    const active = all.find((b) => b.isActive && !b.source) ?? all.find((b) => b.isActive) ?? null;
    const finished = all.filter((b) => !b.isActive);
    const totalCost = rows.reduce((s, b) => s + b.cost, 0);
    return {
      rows,
      active,
      last: finished.at(-1) ?? null,
      largestTokens: Math.max(0, ...finished.map((b) => b.tokens)),
      avgCost: rows.length ? totalCost / rows.length : 0,
      maxCost: Math.max(0, ...rows.map((b) => b.cost)),
      avgActive: rows.length ? rows.reduce((s, b) => s + b.activeMs, 0) / rows.length : 0,
    };
  }, [blocksQuery.data, derived]);

  const hasPeers = !!blocksQuery.data?.blocks.some((b) => b.source);
  const columns = useMemo<GridColDef<Row>[]>(
    () => [
      ...(hasPeers
        ? [
            {
              field: "source",
              headerName: t("columns.source"),
              width: 130,
              valueGetter: (v: string | undefined) => v ?? t("columns.thisMachine"),
            } satisfies GridColDef<Row>,
          ]
        : []),
      {
        field: "start",
        headerName: t("columns.started"),
        width: 200,
        renderCell: ({ row }) => (
          <Stack direction="row" spacing={1} sx={{ alignItems: "center", height: "100%" }}>
            <span>{formatDateTimeShort(row.start, locale)}</span>
            {row.isActive && <Chip size="small" color="primary" label={t("blocks.activeChip")} />}
          </Stack>
        ),
      },
      {
        field: "actualEnd",
        headerName: t("columns.ended"),
        width: 150,
        valueFormatter: (v: string | null) => (v ? formatDateTimeShort(v, locale) : "—"),
      },
      {
        field: "activeMs",
        headerName: t("columns.activeDuration"),
        type: "number",
        width: 110,
        valueFormatter: (v: number) => formatSpan(v, locale),
      },
      { field: "entries", headerName: t("columns.requests"), type: "number", width: 100 },
      { field: "tokens", headerName: t("columns.tokens"), type: "number", width: 110, valueFormatter: (v: number) => formatTokens(v, locale) },
      { field: "cost", headerName: t("columns.cost"), type: "number", width: 110, valueFormatter: (v: number) => formatCost(v, locale) },
      {
        field: "costPerHour",
        headerName: t("columns.costPerHour"),
        type: "number",
        width: 120,
        valueFormatter: (v: number) => (v ? formatCost(v, locale) : "—"),
      },
      { field: "models", headerName: t("columns.models"), flex: 1, minWidth: 160, valueGetter: (v: string[]) => v.join(", ") },
    ],
    [t, locale, hasPeers],
  );

  return (
    <DashboardStates dash={dash}>
      {({ data, derived }) => (
        <Stack spacing={2}>
          <FilterBar data={data} filters={filters} range={derived.range} onChange={update} dimensions={[]} />

          {blocksQuery.error ? (
            <LoadError error={blocksQuery.error} onRetry={() => blocksQuery.refetch()} />
          ) : (
            view && (
              <>
                {view.active && now > 0 ? (
                  <ActiveBlock block={view.active} largestTokens={view.largestTokens} now={now} />
                ) : (
                  <Alert severity="info" variant="outlined">
                    {t("blocks.active.none")}{" "}
                    {view.last &&
                      t("blocks.active.lastEnded", {
                        time: formatDateTimeShort(view.last.actualEnd ?? view.last.end, locale),
                      })}
                  </Alert>
                )}

                <Grid container spacing={2} sx={{ opacity: dimmed ? 0.55 : 1, transition: "opacity 150ms" }}>
                  <Grid size={{ xs: 6, md: 3 }}>
                    <Stat label={t("blocks.count")} value={String(view.rows.length)} />
                  </Grid>
                  <Grid size={{ xs: 6, md: 3 }}>
                    <Stat label={t("blocks.avgCost")} value={formatCost(view.avgCost, locale)} />
                  </Grid>
                  <Grid size={{ xs: 6, md: 3 }}>
                    <Stat label={t("blocks.maxCost")} value={formatCost(view.maxCost, locale)} />
                  </Grid>
                  <Grid size={{ xs: 6, md: 3 }}>
                    <Stat label={t("blocks.avgActive")} value={view.rows.length ? formatSpan(view.avgActive, locale) : "—"} />
                  </Grid>
                </Grid>

                <ChartCard
                  title={t("blocks.timeline.title")}
                  subtitle={t("blocks.timeline.subtitle")}
                  dimmed={dimmed}
                  empty={view.rows.length === 0}
                  chart={
                    <BlocksTimeline
                      blocks={view.rows}
                      range={derived.range}
                      metric={filters.metric}
                      label={t("blocks.timeline.title")}
                    />
                  }
                />

                <ChartCard
                  title={t("blocks.table.title")}
                  subtitle={t("blocks.table.subtitle")}
                  dimmed={dimmed}
                  empty={view.rows.length === 0}
                  chart={
                    <DataGrid
                      rows={view.rows}
                      columns={columns}
                      density="compact"
                      autoHeight
                      showToolbar
                      disableRowSelectionOnClick
                      initialState={{
                        sorting: { sortModel: [{ field: "start", sort: "desc" }] },
                        pagination: { paginationModel: { pageSize: 10 } },
                      }}
                      pageSizeOptions={[10, 25, 50]}
                      localeText={gridLocaleText(locale)}
                      aria-label={t("blocks.table.title")}
                      sx={{ border: 0, "& .MuiDataGrid-cell": { fontVariantNumeric: "tabular-nums" } }}
                    />
                  }
                />
              </>
            )
          )}
        </Stack>
      )}
    </DashboardStates>
  );
}
