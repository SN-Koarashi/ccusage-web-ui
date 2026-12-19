"use client";

import { useMemo } from "react";
import Box from "@mui/material/Box";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { useLocale, useTranslations } from "next-intl";

import { gridLocaleText } from "@/lib/gridLocale";

import { Link, useRouter } from "@/i18n/navigation";

import { ChartCard } from "@/components/charts/ChartCard";
import { formatCost, formatInteger, formatPercent, formatTokens } from "@/lib/format";
import { agentLabel } from "@/lib/usage/agents";
import type { GroupRow } from "@/lib/usage/aggregate";

type Row = GroupRow & { name: string; agent: string; share: number; swatch: string | null };


/**
 * Every project in the slice, sortable and exportable. Projects drawn in the
 * daily chart carry the same color swatch, linking the two views.
 */
export function ProjectTable({
  rows,
  agentOf,
  labelOf,
  swatchOf,
  hrefOf,
  dimmed,
  title,
  subtitle,
}: {
  rows: GroupRow[];
  agentOf: (projectId: string) => string;
  labelOf: (projectId: string) => string;
  swatchOf: (projectId: string) => string | null;
  /** Detail page of a project; rows link there. */
  hrefOf: (projectId: string) => string;
  dimmed: boolean;
  title?: string;
  subtitle?: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();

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
            {/* A real link: keyboard and middle-click reach the detail page too. */}
            <Box
              component={Link}
              href={hrefOf(row.key)}
              onClick={(e: React.MouseEvent) => e.stopPropagation()}
              title={row.name}
              sx={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                color: "inherit",
                textDecoration: "none",
                "&:hover, &:focus-visible": { textDecoration: "underline" },
              }}
            >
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
  }, [t, locale, hrefOf]);

  return (
    <ChartCard
      title={title ?? t("charts.projects.title")}
      subtitle={subtitle ?? t("charts.projects.subtitle")}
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
          onRowClick={({ row }) => router.push(hrefOf(row.key))}
          initialState={{
            sorting: { sortModel: [{ field: "cost", sort: "desc" }] },
            pagination: { paginationModel: { pageSize: 10 } },
          }}
          pageSizeOptions={[10, 25, 50]}
          localeText={gridLocaleText(locale)}
          aria-label={t("charts.projects.title")}
          sx={{
            border: 0,
            "& .MuiDataGrid-row": { cursor: "pointer" },
            "& .MuiDataGrid-cell, & .MuiDataGrid-columnHeader": { fontVariantNumeric: "tabular-nums" },
          }}
        />
      }
    />
  );
}
