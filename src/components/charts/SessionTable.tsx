"use client";

import { useMemo } from "react";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { useLocale, useTranslations } from "next-intl";

import { gridLocaleText } from "@/lib/gridLocale";

import { formatCost, formatDateTimeShort, formatSpan, formatTokens } from "@/lib/format";
import type { SessionInfo } from "@/lib/usage/types";

type Row = SessionInfo & { span: number };


/** Sessions, newest first; sortable and exportable. */
export function SessionTable({
  sessions,
  label,
  projectColumn,
  onOpen,
}: {
  sessions: SessionInfo[];
  /** Row click / Enter opens the session. */
  onOpen?: (id: string) => void;
  label: string;
  /** Adds a project column (for lists spanning projects). */
  projectColumn?: { header: string; nameOf: (projectId: string) => string };
}) {
  const t = useTranslations("columns");
  const locale = useLocale();
  const rows = useMemo<Row[]>(
    () =>
      sessions.map((s) => ({
        ...s,
        span: new Date(s.lastActivity).getTime() - new Date(s.firstActivity).getTime(),
      })),
    [sessions],
  );

  const columns = useMemo<GridColDef<Row>[]>(() => {
    const cols: GridColDef<Row>[] = [
      {
        field: "firstActivity",
        headerName: t("started"),
        width: 150,
        valueFormatter: (v: string) => formatDateTimeShort(v, locale),
      },
      {
        field: "lastActivity",
        headerName: t("lastActivity"),
        width: 150,
        valueFormatter: (v: string) => formatDateTimeShort(v, locale),
      },
      { field: "span", headerName: t("span"), type: "number", width: 110, valueFormatter: (v: number) => formatSpan(v, locale) },
      {
        field: "models",
        headerName: t("models"),
        flex: 1,
        minWidth: 180,
        valueGetter: (v: string[]) => v.join(", "),
      },
      { field: "tokens", headerName: t("tokens"), type: "number", width: 110, valueFormatter: (v: number) => formatTokens(v, locale) },
      { field: "cost", headerName: t("cost"), type: "number", width: 110, valueFormatter: (v: number) => formatCost(v, locale) },
      { field: "id", headerName: t("session"), width: 120, valueFormatter: (v: string) => v.slice(0, 8) },
    ];
    if (sessions.some((s) => s.source)) {
      cols.splice(2, 0, {
        field: "source",
        headerName: t("source"),
        width: 130,
        valueGetter: (v: string | undefined) => v ?? t("thisMachine"),
      });
    }
    if (projectColumn) {
      cols.splice(2, 0, {
        field: "projectId",
        headerName: projectColumn.header,
        width: 180,
        valueGetter: (v: string) => projectColumn.nameOf(v),
      });
    }
    return cols;
  }, [t, locale, projectColumn, sessions]);

  return (
    <DataGrid
      rows={rows}
      columns={columns}
      density="compact"
      autoHeight
      showToolbar
      disableRowSelectionOnClick
      onRowClick={onOpen ? ({ row }) => onOpen(row.id) : undefined}
      onCellKeyDown={
        onOpen
          ? (params, event) => {
              if (event.key === "Enter") onOpen(params.row.id);
            }
          : undefined
      }
      initialState={{
        sorting: { sortModel: [{ field: "lastActivity", sort: "desc" }] },
        pagination: { paginationModel: { pageSize: 10 } },
      }}
      pageSizeOptions={[10, 25, 50]}
      localeText={gridLocaleText(locale)}
      aria-label={label}
      sx={{
        border: 0,
        "& .MuiDataGrid-cell": { fontVariantNumeric: "tabular-nums" },
        ...(onOpen && { "& .MuiDataGrid-row": { cursor: "pointer" } }),
      }}
    />
  );
}
