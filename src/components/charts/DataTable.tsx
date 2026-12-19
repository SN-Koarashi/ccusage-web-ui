"use client";

import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";

import { m3 } from "@/theme/m3Tokens.generated";

export interface Column<Row> {
  key: string;
  label: string;
  numeric?: boolean;
  render: (row: Row) => ReactNode;
}

/** Plain table used as the table view of a chart. */
export function DataTable<Row>({
  columns,
  rows,
  rowKey,
  maxHeight = 360,
}: {
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row, index: number) => string;
  maxHeight?: number;
}) {
  return (
    <Box sx={{ maxHeight, overflow: "auto" }}>
      <Table size="small" stickyHeader sx={{ "& td, & th": { fontVariantNumeric: "tabular-nums" } }}>
        <TableHead>
          <TableRow>
            {columns.map((c) => (
              <TableCell
                key={c.key}
                align={c.numeric ? "right" : "left"}
                sx={{ bgcolor: m3.surfaceContainerLow, color: "text.secondary", whiteSpace: "nowrap" }}
              >
                {c.label}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row, i) => (
            <TableRow key={rowKey(row, i)} hover>
              {columns.map((c) => (
                <TableCell key={c.key} align={c.numeric ? "right" : "left"} sx={{ whiteSpace: "nowrap" }}>
                  {c.render(row)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
}
