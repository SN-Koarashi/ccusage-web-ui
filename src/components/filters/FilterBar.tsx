"use client";

import { useMemo } from "react";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { useTranslations } from "next-intl";

import { agentLabel } from "@/lib/usage/agents";
import { DEFAULT_RANGE, type DateRange, type Filters, type Metric } from "@/lib/usage/filters";
import { projectLabels } from "@/lib/usage/labels";
import type { UsagePayload } from "@/lib/usage/types";
import { m3 } from "@/theme/m3Tokens.generated";
import { DateRangeMenu } from "./DateRangeMenu";
import { MultiSelectMenu } from "./MultiSelectMenu";

type Dimension = "agents" | "projects" | "models";

/** One row above everything it scopes: date range first, then dimensions. */
export function FilterBar({
  data,
  filters,
  range,
  onChange,
  dimensions = ["agents", "projects", "models"],
}: {
  data: UsagePayload;
  filters: Filters;
  range: DateRange;
  onChange: (patch: Partial<Filters>) => void;
  /** Dimension filters to offer; a page fixed to one project hides some. */
  dimensions?: Dimension[];
}) {
  const show = new Set(dimensions);
  const t = useTranslations();

  const options = useMemo(() => {
    const labels = projectLabels(data.projects, t);
    return {
      agents: data.agents.map((a) => ({ value: a, label: agentLabel(a) })),
      projects: data.projects.map((p) => ({
        value: p.id,
        label: labels.get(p.id) ?? p.id,
        group: p.unattributed ? t("filters.unattributedGroup") : undefined,
      })),
      models: data.models.map((m) => ({ value: m, label: m })),
    };
  }, [data, t]);

  const dirty =
    filters.range !== DEFAULT_RANGE || dimensions.some((d) => filters[d].length > 0);
  const reset: Partial<Filters> = { range: DEFAULT_RANGE };
  for (const d of dimensions) reset[d] = [];

  return (
    <Stack
      direction="row"
      spacing={1}
      useFlexGap
      sx={{ flexWrap: "wrap", alignItems: "center" }}
      role="toolbar"
      aria-label={t("filters.dateRange")}
    >
      <DateRangeMenu filters={filters} range={range} onChange={onChange} />
      {show.has("agents") && (
        <MultiSelectMenu
          label={t("filters.agents")}
          options={options.agents}
          selected={filters.agents}
          onChange={(agents) => onChange({ agents })}
        />
      )}
      {show.has("projects") && (
        <MultiSelectMenu
          label={t("filters.projects")}
          options={options.projects}
          selected={filters.projects}
          onChange={(projects) => onChange({ projects })}
        />
      )}
      {show.has("models") && (
        <MultiSelectMenu
          label={t("filters.models")}
          options={options.models}
          selected={filters.models}
          onChange={(models) => onChange({ models })}
        />
      )}
      {dirty && (
        <Button
          size="small"
          onClick={() => onChange(reset)}
        >
          {t("filters.reset")}
        </Button>
      )}
      <ToggleButtonGroup
        exclusive
        size="small"
        value={filters.metric}
        onChange={(_, metric: Metric | null) => metric && onChange({ metric })}
        aria-label={t("filters.metric")}
        sx={{
          ml: { sm: "auto" },
          "& .MuiToggleButton-root": {
            height: 32,
            px: 2,
            textTransform: "none",
            borderColor: m3.outline,
            color: m3.onSurfaceVariant,
          },
          "& .MuiToggleButton-root.Mui-selected": {
            bgcolor: m3.secondaryContainer,
            color: m3.onSecondaryContainer,
          },
          "& .MuiToggleButton-root:first-of-type": { borderRadius: "16px 0 0 16px" },
          "& .MuiToggleButton-root:last-of-type": { borderRadius: "0 16px 16px 0" },
        }}
      >
        <ToggleButton value="cost">{t("filters.metricCost")}</ToggleButton>
        <ToggleButton value="tokens">{t("filters.metricTokens")}</ToggleButton>
      </ToggleButtonGroup>
    </Stack>
  );
}
