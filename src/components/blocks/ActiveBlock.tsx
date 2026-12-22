"use client";

import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import CheckCircleOutline from "@mui/icons-material/CheckCircleOutlined";
import ErrorOutline from "@mui/icons-material/ErrorOutlineOutlined";
import WarningAmberOutlined from "@mui/icons-material/WarningAmberOutlined";
import { alpha } from "@mui/material/styles";
import { useLocale, useTranslations } from "next-intl";

import { STATUS } from "@/lib/chart/palette";
import { formatCost, formatDateTimeShort, formatPercent, formatSpan, formatTokens } from "@/lib/format";
import type { BlockInfo } from "@/lib/usage/types";
import { m3 } from "@/theme/m3Tokens.generated";

/** Fill carries the meaning; the track is a light step of the same hue. */
function Meter({ ratio, color, label }: { ratio: number; color: string; label: string }) {
  return (
    <Box
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ratio * 100)}
      sx={{ height: 8, borderRadius: 4, bgcolor: alpha(color, 0.22), overflow: "hidden" }}
    >
      <Box sx={{ width: `${Math.min(1, Math.max(0, ratio)) * 100}%`, height: "100%", bgcolor: color, borderRadius: 4 }} />
    </Box>
  );
}

function Figure({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <Typography variant="body2" color="text.secondary" component="div">
        {label}
      </Typography>
      <Typography sx={{ fontSize: 24, lineHeight: 1.25, fontWeight: 500 }}>{value}</Typography>
      {sub && (
        <Typography variant="body2" color="text.secondary">
          {sub}
        </Typography>
      )}
    </div>
  );
}

export function ActiveBlock({ block, largestTokens, now }: { block: BlockInfo; largestTokens: number; now: number }) {
  const t = useTranslations("blocks.active");
  const locale = useLocale();
  const start = new Date(block.start).getTime();
  const end = new Date(block.end).getTime();
  const elapsed = Math.max(0, Math.min(now, end) - start);
  const remaining = Math.max(0, end - now);

  const projectedTokens = block.projection?.totalTokens ?? block.tokens;
  const ratio = largestTokens > 0 ? projectedTokens / largestTokens : 0;
  const status =
    ratio > 1
      ? { color: STATUS.critical, Icon: ErrorOutline, label: t("statusOver") }
      : ratio >= 0.8
        ? { color: STATUS.warning, Icon: WarningAmberOutlined, label: t("statusHigh") }
        : { color: m3.primary, Icon: CheckCircleOutline, label: t("statusOk") };

  return (
    <Card>
      <CardContent sx={{ p: { xs: 2, md: 3 } }}>
        <Stack direction={{ xs: "column", sm: "row" }} sx={{ justifyContent: "space-between", gap: 1, mb: 2 }}>
          <div>
            <Typography variant="subtitle1" component="h2">
              {t("title")}
              {block.source && ` · ${block.source}`}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t("window", {
                start: formatDateTimeShort(block.start, locale),
                end: formatDateTimeShort(block.end, locale),
              })}
            </Typography>
          </div>
          <Typography variant="body2" color="text.secondary" sx={{ alignSelf: { sm: "flex-end" } }}>
            {t("elapsed", { elapsed: formatSpan(elapsed, locale), remaining: formatSpan(remaining, locale) })}
          </Typography>
        </Stack>

        <Meter ratio={end > start ? elapsed / (end - start) : 0} color={m3.primary} label={t("title")} />

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" },
            gap: 3,
            mt: 3,
          }}
        >
          <Figure label={t("costSoFar")} value={formatCost(block.cost, locale)} sub={`${formatTokens(block.tokens, locale)} token`} />
          <Figure
            label={t("burnRate")}
            value={block.burnRate ? t("perHour", { value: formatCost(block.burnRate.costPerHour, locale) }) : "—"}
            sub={block.burnRate ? t("tokensPerMinute", { value: formatTokens(block.burnRate.tokensPerMinute, locale) }) : undefined}
          />
          <Figure label={t("projected")} value={block.projection ? formatCost(block.projection.totalCost, locale) : "—"} />
          <Figure label={t("projectedTokens")} value={formatTokens(projectedTokens, locale)} />
        </Box>

        {largestTokens > 0 && (
          <Box sx={{ mt: 3 }}>
            <Stack direction="row" sx={{ justifyContent: "space-between", mb: 0.75, gap: 1, flexWrap: "wrap" }}>
              <Typography variant="body2" color="text.secondary">
                {t("vsLargest")}
              </Typography>
              <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                <status.Icon sx={{ fontSize: 18, color: status.color }} aria-hidden />
                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                  {formatPercent(ratio, locale)} · {status.label}
                </Typography>
              </Stack>
            </Stack>
            <Meter ratio={ratio} color={status.color} label={t("vsLargest")} />
            <Typography variant="caption" color="text.secondary">
              {t("largest", { value: formatTokens(largestTokens, locale) })}
            </Typography>
          </Box>
        )}
      </CardContent>
    </Card>
  );
}
