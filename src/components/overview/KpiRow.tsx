"use client";

import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import ArrowDownward from "@mui/icons-material/ArrowDownward";
import ArrowUpward from "@mui/icons-material/ArrowUpward";
import { useLocale, useTranslations } from "next-intl";

import { Sparkline } from "@/components/charts/Sparkline";
import {
  formatCost,
  formatInteger,
  formatPercent,
  formatSignedPercent,
  formatTokens,
} from "@/lib/format";
import { cacheHitRate, dailyTotals, delta, summarize } from "@/lib/usage/aggregate";
import { daysBetween } from "@/lib/usage/dates";
import type { DateRange } from "@/lib/usage/filters";
import type { Fact } from "@/lib/usage/types";

/**
 * Change vs the previous period. Spending more is not good or bad by itself,
 * so the delta stays in neutral ink; the arrow and sign carry the direction.
 */
function Delta({ value }: { value: number | null | undefined }) {
  const t = useTranslations("kpi");
  const locale = useLocale();
  if (value === undefined) return null;
  if (value === null) {
    return (
      <Typography variant="body2" color="text.secondary">
        {t("noPrevious")}
      </Typography>
    );
  }
  const Icon = value >= 0 ? ArrowUpward : ArrowDownward;
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", color: "text.secondary" }}>
      <Icon sx={{ fontSize: 16 }} aria-hidden />
      <Typography variant="body2" component="span" sx={{ color: "text.primary", fontWeight: 500 }}>
        {formatSignedPercent(value, locale)}
      </Typography>
      <Typography variant="body2" component="span">
        {t("vsPrevious")}
      </Typography>
    </Stack>
  );
}

function Tile({
  label,
  hint,
  value,
  hero = false,
  delta: d,
  trend,
}: {
  label: string;
  hint?: string;
  value: string;
  hero?: boolean;
  delta?: number | null;
  trend?: number[];
}) {
  const labelNode = (
    <Typography variant="body2" color="text.secondary" component="h3">
      {label}
    </Typography>
  );
  return (
    <Card sx={{ height: "100%" }}>
      <CardContent sx={{ height: "100%", display: "flex", flexDirection: "column", gap: 0.5 }}>
        {hint ? (
          <Tooltip title={hint} placement="top-start">
            <Box sx={{ width: "fit-content", cursor: "help" }} tabIndex={0}>
              {labelNode}
            </Box>
          </Tooltip>
        ) : (
          labelNode
        )}
        <Stack direction="row" sx={{ alignItems: "flex-end", justifyContent: "space-between", gap: 1 }}>
          <Typography
            sx={{
              fontSize: hero ? { xs: 44, md: 56 } : { xs: 24, md: 28 },
              lineHeight: 1.1,
              fontWeight: hero ? 400 : 500,
              // Large standalone numbers use proportional figures.
              fontVariantNumeric: "proportional-nums",
              letterSpacing: hero ? "-0.01em" : 0,
            }}
          >
            {value}
          </Typography>
          {trend && !hero && (
            <Box sx={{ display: { xs: "none", sm: "block" }, flexShrink: 0 }}>
              <Sparkline values={trend} width={96} height={28} />
            </Box>
          )}
        </Stack>
        {trend && hero && (
          <Box sx={{ mt: 1 }}>
            <Sparkline values={trend} width={320} height={56} fluid />
          </Box>
        )}
        <Box sx={{ mt: "auto", pt: 0.5 }}>
          <Delta value={d} />
        </Box>
      </CardContent>
    </Card>
  );
}

export function KpiRow({
  current,
  previous,
  range,
}: {
  current: Fact[];
  previous: Fact[] | null;
  range: DateRange;
}) {
  const t = useTranslations("kpi");
  const locale = useLocale();
  const now = summarize(current);
  const before = previous ? summarize(previous) : null;
  const days = daysBetween(range.from, range.to) + 1;
  const hit = cacheHitRate(now);
  // No previous period (range "all") → hide the delta line entirely.
  const compare = (a: number, b: number | undefined) => (before ? delta(a, b) : undefined);

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, lg: 4 }}>
        <Tile
          hero
          label={t("totalCost")}
          value={formatCost(now.cost, locale)}
          delta={compare(now.cost, before?.cost)}
          trend={dailyTotals(current, range, "cost")}
        />
      </Grid>
      <Grid size={{ xs: 12, lg: 8 }}>
        <Grid container spacing={2} sx={{ height: "100%" }}>
          <Grid size={{ xs: 6, md: 3, lg: 6 }}>
            <Tile
              label={t("totalTokens")}
              value={formatTokens(now.tokens, locale)}
              delta={compare(now.tokens, before?.tokens)}
              trend={dailyTotals(current, range, "tokens")}
            />
          </Grid>
          <Grid size={{ xs: 6, md: 3, lg: 6 }}>
            <Tile
              label={t("activeDays")}
              value={t("activeDaysValue", {
                active: formatInteger(now.activeDays, locale),
                total: formatInteger(days, locale),
              })}
            />
          </Grid>
          <Grid size={{ xs: 6, md: 3, lg: 6 }}>
            <Tile
              label={t("avgPerDay")}
              hint={t("avgPerDayHint")}
              value={formatCost(now.activeDays ? now.cost / now.activeDays : 0, locale)}
              delta={compare(
                now.activeDays ? now.cost / now.activeDays : 0,
                before && before.activeDays ? before.cost / before.activeDays : undefined,
              )}
            />
          </Grid>
          <Grid size={{ xs: 6, md: 3, lg: 6 }}>
            <Tile
              label={t("cacheHit")}
              hint={t("cacheHitHint")}
              value={hit == null ? "—" : formatPercent(hit, locale, 1)}
            />
          </Grid>
        </Grid>
      </Grid>
    </Grid>
  );
}
