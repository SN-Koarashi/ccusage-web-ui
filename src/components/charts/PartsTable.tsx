"use client";

import { useLocale, useTranslations } from "next-intl";

import { formatMetric, formatPercent } from "@/lib/format";
import type { RankedPart } from "@/lib/usage/aggregate";
import type { Metric } from "@/lib/usage/filters";
import { DataTable } from "./DataTable";

/** Table view of ranked parts: name, value, share. */
export function PartsTable({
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
  return (
    <DataTable
      rows={parts}
      rowKey={(p) => p.key}
      columns={[
        { key: "name", label: t("name"), render: (p) => labelOf(p.key) },
        { key: "value", label: t("value"), numeric: true, render: (p) => formatMetric(p.value, metric, locale) },
        {
          key: "share",
          label: t("share"),
          numeric: true,
          render: (p) => formatPercent(total > 0 ? p.value / total : 0, locale, 1),
        },
      ]}
    />
  );
}
