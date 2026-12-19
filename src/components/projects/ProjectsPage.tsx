"use client";

import { useMemo, useState } from "react";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import GridViewOutlined from "@mui/icons-material/GridViewOutlined";
import TableRowsOutlined from "@mui/icons-material/TableRowsOutlined";
import { useTranslations } from "next-intl";

import { DashboardStates } from "@/components/dashboard/DataStates";
import { FilterBar } from "@/components/filters/FilterBar";
import { ProjectTable } from "@/components/charts/ProjectTable";
import { DAILY_TOP_N } from "@/components/charts/StackedDailyChart";
import { SERIES, slotColor } from "@/lib/chart/palette";
import { agentLabel } from "@/lib/usage/agents";
import { assignSlots, groupBy, metricValue, topKeys } from "@/lib/usage/aggregate";
import { eachDay } from "@/lib/usage/dates";
import { projectHref } from "@/lib/usage/links";
import { useDashboard } from "@/lib/usage/useDashboard";
import { ProjectCard } from "./ProjectCard";

export function ProjectsPage() {
  const t = useTranslations();
  const dash = useDashboard();
  const { filters, update, derived, names, dimmed } = dash;
  const metric = filters.metric;
  const [view, setView] = useState<"cards" | "table">("cards");

  const model = useMemo(() => {
    if (!derived) return null;
    const { current, range, stable } = derived;
    // Same slots as the overview's daily chart for the same filters.
    const slots = assignSlots(stable.projects, topKeys(current, (f) => f.projectId, metric, DAILY_TOP_N), SERIES.length);
    const rows = groupBy(current, (f) => f.projectId, metric);
    const totalCost = rows.reduce((s, r) => s + r.cost, 0);

    const dates = eachDay(range.from, range.to);
    const index = new Map(dates.map((d, i) => [d, i]));
    const trends = new Map<string, number[]>();
    for (const f of current) {
      let values = trends.get(f.projectId);
      if (!values) trends.set(f.projectId, (values = new Array<number>(dates.length).fill(0)));
      const i = index.get(f.date);
      if (i != null) values[i] += metricValue(f, metric);
    }
    return { slots, rows, totalCost, trends };
  }, [derived, metric]);

  return (
    <DashboardStates dash={dash}>
      {({ data, derived }) =>
        model && (
          <Stack spacing={2}>
            <FilterBar data={data} filters={filters} range={derived.range} onChange={update} />

            <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
              <Typography color="text.secondary">{t("projects.count", { count: model.rows.length })}</Typography>
              <ToggleButtonGroup
                exclusive
                size="small"
                value={view}
                onChange={(_, v: "cards" | "table" | null) => v && setView(v)}
                aria-label={t("projects.view")}
              >
                <ToggleButton value="cards" aria-label={t("projects.viewCards")}>
                  <GridViewOutlined fontSize="small" />
                </ToggleButton>
                <ToggleButton value="table" aria-label={t("projects.viewTable")}>
                  <TableRowsOutlined fontSize="small" />
                </ToggleButton>
              </ToggleButtonGroup>
            </Stack>

            {view === "cards" ? (
              <Grid container spacing={2} sx={{ opacity: dimmed ? 0.55 : 1, transition: "opacity 150ms" }}>
                {model.rows.map((row) => (
                  <Grid key={row.key} size={{ xs: 12, sm: 6, lg: 4, xl: 3 }}>
                    <ProjectCard
                      row={row}
                      name={names.project(row.key)}
                      agent={agentLabel(names.agentOfProject(row.key))}
                      swatch={model.slots.has(row.key) ? slotColor(model.slots, row.key) : null}
                      share={model.totalCost > 0 ? row.cost / model.totalCost : 0}
                      trend={model.trends.get(row.key) ?? []}
                      metric={metric}
                      href={projectHref(row.key, filters)}
                    />
                  </Grid>
                ))}
              </Grid>
            ) : (
              <ProjectTable
                rows={model.rows}
                agentOf={names.agentOfProject}
                labelOf={names.project}
                swatchOf={(key) => (model.slots.has(key) ? slotColor(model.slots, key) : null)}
                hrefOf={(id) => projectHref(id, filters)}
                dimmed={dimmed}
              />
            )}
          </Stack>
        )
      }
    </DashboardStates>
  );
}
