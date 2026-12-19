"use client";

import { useState, type ReactNode } from "react";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import InsertChartOutlined from "@mui/icons-material/InsertChartOutlined";
import TableChartOutlined from "@mui/icons-material/TableChartOutlined";
import { useTranslations } from "next-intl";

/**
 * A chart and its table-view twin: every value stays reachable without
 * hovering. While data refetches, the last render stays at reduced opacity
 * instead of flashing a skeleton.
 */
export function ChartCard({
  title,
  subtitle,
  chart,
  table,
  dimmed = false,
  empty = false,
  fill = true,
}: {
  title: string;
  subtitle?: string;
  chart: ReactNode;
  table?: () => ReactNode;
  dimmed?: boolean;
  empty?: boolean;
  /** Stretch to the grid row's height; off for cards stacked in one cell. */
  fill?: boolean;
}) {
  const t = useTranslations("charts");
  const [view, setView] = useState<"chart" | "table">("chart");
  const showTable = view === "table" && table != null;

  return (
    <Card sx={{ height: fill ? "100%" : "auto" }}>
      <CardContent sx={{ p: { xs: 2, md: 2.5 }, "&:last-child": { pb: { xs: 2, md: 2.5 } } }}>
        <Stack direction="row" sx={{ alignItems: "flex-start", mb: 1.5, gap: 1 }}>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="subtitle1" component="h2">
              {title}
            </Typography>
            {subtitle && (
              <Typography variant="body2" color="text.secondary">
                {subtitle}
              </Typography>
            )}
          </Box>
          {table && !empty && (
            <Tooltip title={showTable ? t("showChart") : t("showTable")}>
              <IconButton
                size="small"
                aria-label={showTable ? t("showChart") : t("showTable")}
                aria-pressed={showTable}
                onClick={() => setView(showTable ? "chart" : "table")}
              >
                {showTable ? <InsertChartOutlined /> : <TableChartOutlined />}
              </IconButton>
            </Tooltip>
          )}
        </Stack>
        <Box sx={{ opacity: dimmed ? 0.55 : 1, transition: "opacity 150ms" }}>
          {empty ? (
            <Typography color="text.secondary" sx={{ py: 6, textAlign: "center" }}>
              {t("empty")}
            </Typography>
          ) : showTable ? (
            table()
          ) : (
            chart
          )}
        </Box>
      </CardContent>
    </Card>
  );
}
