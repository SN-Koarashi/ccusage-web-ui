"use client";

import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useLocale, useTranslations } from "next-intl";

import { Sparkline } from "@/components/charts/Sparkline";
import { RemountOnHide } from "@/components/layout/RemountOnHide";
import { Link } from "@/i18n/navigation";
import { formatCost, formatPercent, formatTokens } from "@/lib/format";
import type { GroupRow } from "@/lib/usage/aggregate";
import { formatShortDate } from "@/lib/usage/dates";
import type { Metric } from "@/lib/usage/filters";

/** One project: the active metric leads, the other follows; whole card links to the detail page. */
export function ProjectCard({
  row,
  name,
  agent,
  swatch,
  share,
  trend,
  metric,
  href,
}: {
  row: GroupRow;
  name: string;
  agent: string;
  swatch: string | null;
  share: number;
  trend: number[];
  metric: Metric;
  href: string;
}) {
  const t = useTranslations("projects");
  const locale = useLocale();
  const lead = metric === "cost" ? formatCost(row.cost, locale) : formatTokens(row.tokens, locale);
  const follow =
    metric === "cost"
      ? t("tokensValue", { value: formatTokens(row.tokens, locale) })
      : t("costValue", { value: formatCost(row.cost, locale) });

  return (
    <Card sx={{ height: "100%" }}>
      <RemountOnHide>
        <CardActionArea component={Link} href={href} sx={{ height: "100%", alignItems: "stretch" }}>
          <CardContent sx={{ display: "flex", flexDirection: "column", gap: 1, height: "100%" }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
              <Box
                aria-hidden
                sx={{ width: 10, height: 10, borderRadius: "2px", flexShrink: 0, bgcolor: swatch ?? "transparent" }}
              />
              <Typography variant="subtitle1" noWrap title={name} sx={{ flexGrow: 1, minWidth: 0 }}>
                {name}
              </Typography>
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mt: -0.75 }}>
              {agent}
            </Typography>

            <Stack direction="row" sx={{ alignItems: "flex-end", justifyContent: "space-between", gap: 1 }}>
              <div>
                <Typography sx={{ fontSize: 28, lineHeight: 1.15, fontWeight: 500 }}>{lead}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {follow}
                </Typography>
              </div>
              <Box sx={{ flexShrink: 0 }}>
                <Sparkline values={trend} width={96} height={32} />
              </Box>
            </Stack>

            <Typography variant="caption" color="text.secondary" sx={{ mt: "auto" }}>
              {t("share", { value: formatPercent(share, locale, 1) })} ·{" "}
              {t("activeDays", { count: row.activeDays })} ·{" "}
              {t("lastActive", { date: formatShortDate(row.lastDate, locale) })}
            </Typography>
          </CardContent>
        </CardActionArea>
      </RemountOnHide>
    </Card>
  );
}
