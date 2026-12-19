"use client";

import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useLocale, useTranslations } from "next-intl";

import { formatMetric, formatPercent } from "@/lib/format";
import { OTHER } from "@/lib/chart/palette";
import { OTHER_KEY, type RankedPart } from "@/lib/usage/aggregate";
import type { Metric } from "@/lib/usage/filters";
import { m3 } from "@/theme/m3Tokens.generated";

const VALUE_ROOM = 80;

/**
 * Parts of a whole as ranked horizontal bars on one baseline, one hue.
 * Each bar ends in its value; the share is in the tooltip and table view.
 * "Other" stays last and neutral.
 */
export function RankedBars({
  parts,
  metric,
  labelOf,
}: {
  parts: RankedPart[];
  metric: Metric;
  labelOf: (key: string) => string;
}) {
  const t = useTranslations("charts");
  const locale = useLocale();
  const total = parts.reduce((s, p) => s + p.value, 0);
  const max = Math.max(0, ...parts.map((p) => p.value));

  return (
    <Box
      component="ul"
      sx={{ listStyle: "none", m: 0, p: 0, display: "grid", rowGap: 0.5 }}
    >
      {parts.map((p) => {
        const label = labelOf(p.key);
        const share = total > 0 ? p.value / total : 0;
        const value = formatMetric(p.value, metric, locale);
        const ratio = max > 0 ? p.value / max : 0;
        return (
          <Tooltip
            key={p.key}
            placement="top"
            title={`${label} · ${value} · ${t("share")} ${formatPercent(share, locale, 1)}`}
          >
            {/* Each row is a real box (not display: contents): the tooltip
                anchors to its rect, and focus can draw an outline around it.
                Every row uses the same columns, so names and bars line up. */}
            <Box
              component="li"
              tabIndex={0}
              aria-label={`${label}: ${value} (${formatPercent(share, locale, 1)})`}
              sx={{
                display: "grid",
                gridTemplateColumns: "minmax(80px, 38%) 1fr",
                columnGap: 1.5,
                alignItems: "center",
                py: 0.375,
                borderRadius: 1,
                "&:hover .bar, &:focus-visible .bar": { filter: "brightness(1.15)" },
                "&:focus-visible": { outline: `2px solid ${m3.primary}`, outlineOffset: 2 },
              }}
            >
              <Typography variant="body2" noWrap sx={{ color: "text.secondary" }}>
                {label}
              </Typography>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                <Box
                  className="bar"
                  sx={{
                    // Lengths share one scale: the track minus room for the value label.
                    width: `calc((100% - ${VALUE_ROOM}px) * ${ratio.toFixed(4)})`,
                    minWidth: 2,
                    height: 12,
                    // Square at the baseline, 4px rounded at the data end.
                    borderRadius: "0 4px 4px 0",
                    bgcolor: p.key === OTHER_KEY ? OTHER : m3.primary,
                    flexShrink: 0,
                  }}
                />
                <Typography variant="body2" sx={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                  {value}
                </Typography>
              </Box>
            </Box>
          </Tooltip>
        );
      })}
    </Box>
  );
}
