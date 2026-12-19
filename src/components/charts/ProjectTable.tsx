"use client";

import { useMemo } from "react";
import Box from "@mui/material/Box";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { zhTW } from "@mui/x-data-grid/locales";
import { useLocale, useTranslations } from "next-intl";

import { ChartCard } from "@/components/charts/ChartCard";
import { formatCost, formatInteger, formatPercent, formatTokens } from "@/lib/format";
import { agentLabel } from "@/lib/usage/agents";
import type { GroupRow } from "@/lib/usage/aggregate";

type Row = GroupRow & { name: string; agent: string; share: number; swatch: string | null };

const gridLocale = {
  "zh-TW": zhTW.components.MuiDataGrid.defaultProps.localeText,
} as Record<string, typeof zhTW.components.MuiDataGrid.defaultProps.localeText | undefined>;

/**
 * Every project in the slice, sortable and exportable. Projects drawn in the
 * daily chart carry the same color swatch, linking the two views.
 */
export function ProjectTable({
  rows,
  agentOf,
  labelOf,
  swatchOf,
  dimmed,
}: {
  rows: GroupRow[];
  agentOf: (projectId: string) => string;
  labelOf: (projectId: string) => string;
  swatchOf: (projectId: string) => string | null;
  dimmed: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();

  const data = useMemo<Row[]>(() => {
    const total = rows.reduce((s, r) => s + r.cost, 0);
    return rows.map((r) => ({
      ...r,
      name: labelOf(r.key),
      agent: agentLabel(agentOf(r.key)),
      share: total > 0 ? r.cost / total : 0,
      swatch: swatchOf(r.key),
    }));
  }, [rows, labelOf, agentOf, swatchOf]);

  const columns = useMemo<GridColDef<Row>[]>(() => {
    const num = (
      field: keyof Row,
      header: string,
      format: (v: number) => string,
      width = 120,
    ): GridColDef<Row> => ({
      field,
      headerName: header,
      type: "number",
      width,
      valueFormatter: (v: number) => format(v),
    });
    return [
      {
        field: "name",
        headerName: t("columns.project"),
        flex: 1,
        minWidth: 200,
        renderCell: ({ row }) => (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0, height: "100%" }}>
            <Box
              aria-hidden
              sx={{
                width: 10,
                height: 10,
                borderRadius: "2px",
                flexShrink: 0,
                bgcolor: row.swatch ?? "transparent",
              }}
            />
            <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }} title={row.name}>
              {row.name}
            </Box>
          </Box>
        ),
      },
      { field: "agent", headerName: t("columns.agent"), width: 130 },
      num("cost", t("columns.cost"), (v) => formatCost(v, locale)),
      num("share", t("columns.share"), (v) => formatPercent(v, locale, 1), 110),
      num("tokens", t("columns.tokens"), (v) => formatTokens(v, locale)),
      num("input", t("columns.input"), (v) => formatTokens(v, locale), 100),
      num("output", t("columns.output"), (v) => formatTokens(v, locale), 100),
      num("cacheCreate", t("columns.cacheCreate"), (v) => formatTokens(v, locale)),
      num("cacheRead", t("columns.cacheRead"), (v) => formatTokens(v, locale)),
      num("activeDays", t("columns.activeDays"), (v) => formatInteger(v, locale), 110),
      { field: "lastDate", headerName: t("columns.lastActive"), width: 120 },
    ];
  }, [t, locale]);

  return (
    <ChartCard
      title={t("charts.projects.title")}
      subtitle={t("charts.projects.subtitle")}
      dimmed={dimmed}
      empty={rows.length === 0}
      chart={
        <DataGrid
          rows={data}
          columns={columns}
          getRowId={(r) => r.key}
          density="compact"
          autoHeight
          showToolbar
          disableRowSelectionOnClick
          initialState={{
            sorting: { sortModel: [{ field: "cost", sort: "desc" }] },
            pagination: { paginationModel: { pageSize: 10 } },
          }}
          pageSizeOptions={[10, 25, 50]}
          localeText={gridLocale[locale]}
          aria-label={t("charts.projects.title")}
          sx={{
            border: 0,
            "& .MuiDataGrid-cell, & .MuiDataGrid-columnHeader": { fontVariantNumeric: "tabular-nums" },
          }}
        />
      }
    />
  );
}
