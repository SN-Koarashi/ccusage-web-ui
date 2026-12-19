"use client";

import { useMemo } from "react";
import Stack from "@mui/material/Stack";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { useLocale, useTranslations } from "next-intl";

import { gridLocaleText } from "@/lib/gridLocale";

import { ChartCard } from "@/components/charts/ChartCard";
import { MatrixHeatmap } from "@/components/charts/MatrixHeatmap";
import { DashboardStates } from "@/components/dashboard/DataStates";
import { FilterBar } from "@/components/filters/FilterBar";
import { formatCost, formatTokens } from "@/lib/format";
import { agentLabel } from "@/lib/usage/agents";
import { groupBy, stackedDaily, type GroupRow } from "@/lib/usage/aggregate";
import { useDashboard } from "@/lib/usage/useDashboard";

const MATRIX_TOP_N = 20;
const SEP = "\u0000";

type Row = GroupRow & { date: string; projectId: string; project: string; agent: string };


export function MatrixPage() {
  const t = useTranslations();
  const locale = useLocale();
  const dash = useDashboard();
  const { filters, update, derived, names, dimmed } = dash;
  const metric = filters.metric;

  const view = useMemo(() => {
    if (!derived) return null;
    const { current, range } = derived;
    const stacked = stackedDaily(current, range, metric, (f) => f.projectId, MATRIX_TOP_N);
    const rows: Row[] = groupBy(current, (f) => `${f.date}${SEP}${f.projectId}`).map((r) => {
      const [date, projectId] = r.key.split(SEP);
      return {
        ...r,
        date,
        projectId,
        project: names.project(projectId),
        agent: agentLabel(names.agentOfProject(projectId)),
      };
    });
    return { stacked, rows };
  }, [derived, metric, names]);

  const columns = useMemo<GridColDef<Row>[]>(() => {
    const tokens = (field: keyof Row, header: string, width = 110): GridColDef<Row> => ({
      field,
      headerName: header,
      type: "number",
      width,
      valueFormatter: (v: number) => formatTokens(v, locale),
    });
    return [
      { field: "date", headerName: t("columns.date"), width: 120 },
      { field: "project", headerName: t("columns.project"), flex: 1, minWidth: 180 },
      { field: "agent", headerName: t("columns.agent"), width: 130 },
      {
        field: "cost",
        headerName: t("columns.cost"),
        type: "number",
        width: 110,
        valueFormatter: (v: number) => formatCost(v, locale),
      },
      tokens("tokens", t("columns.tokens"), 120),
      tokens("input", t("columns.input")),
      tokens("output", t("columns.output")),
      tokens("cacheCreate", t("columns.cacheCreate"), 120),
      tokens("cacheRead", t("columns.cacheRead"), 120),
    ];
  }, [t, locale]);

  return (
    <DashboardStates dash={dash}>
      {({ data, derived }) =>
        view && (
          <Stack spacing={2}>
            <FilterBar data={data} filters={filters} range={derived.range} onChange={update} />

            <ChartCard
              title={t("matrix.heatmap.title")}
              subtitle={t("matrix.heatmap.subtitle", { count: MATRIX_TOP_N })}
              dimmed={dimmed}
              empty={view.stacked.series.length === 0}
              chart={
                <MatrixHeatmap
                  stacked={view.stacked}
                  metric={metric}
                  labelOf={names.project}
                  label={t("matrix.heatmap.title")}
                />
              }
            />

            <ChartCard
              title={t("matrix.table.title")}
              subtitle={t("matrix.table.subtitle")}
              dimmed={dimmed}
              empty={view.rows.length === 0}
              chart={
                <DataGrid
                  rows={view.rows}
                  columns={columns}
                  getRowId={(r) => r.key}
                  density="compact"
                  autoHeight
                  showToolbar
                  disableRowSelectionOnClick
                  initialState={{
                    sorting: { sortModel: [{ field: "date", sort: "desc" }] },
                    pagination: { paginationModel: { pageSize: 25 } },
                  }}
                  pageSizeOptions={[25, 50, 100]}
                  localeText={gridLocaleText(locale)}
                  aria-label={t("matrix.table.title")}
                  sx={{ border: 0, "& .MuiDataGrid-cell": { fontVariantNumeric: "tabular-nums" } }}
                />
              }
            />
          </Stack>
        )
      }
    </DashboardStates>
  );
}
