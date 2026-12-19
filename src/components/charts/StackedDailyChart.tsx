"use client";

import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";

import { ChartCard } from "@/components/charts/ChartCard";
import { DataTable, type Column } from "@/components/charts/DataTable";
import { EChart } from "@/components/charts/EChart";
import { axisLabel, axisLine, baseOption, splitLine, tooltipBase } from "@/lib/chart/options";
import { chrome } from "@/lib/chart/palette";
import { tooltipElement } from "@/lib/chart/tooltip";
import type { ChartOption } from "@/lib/chart/echarts";
import { formatMetric, formatMetricAxis } from "@/lib/format";
import type { Stacked } from "@/lib/usage/aggregate";
import { formatLongDate, formatShortDate } from "@/lib/usage/dates";
import type { Metric } from "@/lib/usage/filters";

/** Series shown before the rest fold into "Other": one per categorical slot. */
export const DAILY_TOP_N = 7;
const ZOOM_AFTER_DAYS = 45;

interface AxisParam {
  dataIndex: number;
  seriesIndex: number;
}

/**
 * Stacked columns, one per day, one segment per series (project, model or
 * agent). Segments are
 * separated by a 2px surface gap; only the top segment of each column gets
 * the 4px rounded data-end, the baseline stays square.
 */
function buildOption(
  stacked: Stacked,
  metric: Metric,
  locale: string,
  labelOf: (key: string) => string,
  colorOf: (key: string) => string,
  totalLabel: string,
): ChartOption {
  const { dates, series } = stacked;
  // Topmost non-empty segment per day, to round only that one.
  const topIndex = dates.map((_, di) => {
    for (let si = series.length - 1; si >= 0; si--) if (series[si].values[di] > 0) return si;
    return -1;
  });
  const zoom = dates.length > ZOOM_AFTER_DAYS;

  return {
    ...baseOption,
    color: series.map((s) => colorOf(s.key)),
    legend: {
      type: "scroll",
      top: 0,
      left: 0,
      icon: "roundRect",
      itemWidth: 12,
      itemHeight: 12,
      itemGap: 16,
      textStyle: { color: chrome.textSecondary },
      pageTextStyle: { color: chrome.textSecondary },
      pageIconColor: chrome.textSecondary,
    },
    grid: { top: 40, left: 8, right: 8, bottom: zoom ? 48 : 8 },
    xAxis: {
      type: "category",
      data: dates,
      axisLine,
      axisTick: { show: false },
      axisLabel: { ...axisLabel, formatter: (d: string) => formatShortDate(d, locale) },
    },
    yAxis: {
      type: "value",
      splitLine,
      axisLabel: { ...axisLabel, formatter: (v: number) => formatMetricAxis(v, metric, locale) },
    },
    dataZoom: zoom
      ? [
          { type: "inside", zoomOnMouseWheel: "ctrl" },
          {
            type: "slider",
            height: 20,
            bottom: 8,
            borderColor: "transparent",
            backgroundColor: chrome.empty,
            fillerColor: "rgba(207,189,254,0.16)",
            dataBackground: { lineStyle: { color: chrome.axis }, areaStyle: { color: chrome.grid } },
            handleStyle: { color: chrome.textSecondary, borderColor: chrome.surface },
            moveHandleStyle: { color: chrome.axis },
            textStyle: { color: chrome.textSecondary },
            labelFormatter: (_: number, value: string) => formatShortDate(value, locale),
          },
        ]
      : [],
    tooltip: {
      ...tooltipBase,
      trigger: "axis",
      axisPointer: { type: "shadow", shadowStyle: { color: "rgba(255,255,255,0.05)" } },
      formatter: (raw: unknown) => {
        const params = raw as AxisParam[];
        const di = params[0]?.dataIndex ?? 0;
        const rows = series
          .map((s) => ({ s, v: s.values[di] }))
          .filter(({ v }) => v > 0)
          .sort((a, b) => b.v - a.v)
          .map(({ s, v }) => ({ color: colorOf(s.key), label: labelOf(s.key), value: formatMetric(v, metric, locale) }));
        const total = series.reduce((sum, s) => sum + s.values[di], 0);
        return tooltipElement(formatLongDate(dates[di], locale), rows, {
          label: totalLabel,
          value: formatMetric(total, metric, locale),
        });
      },
    },
    series: series.map((s, si) => ({
      type: "bar",
      id: s.key,
      name: labelOf(s.key),
      stack: "total",
      barMaxWidth: 24,
      barCategoryGap: "30%",
      itemStyle: { color: colorOf(s.key), borderColor: chrome.surface, borderWidth: 1 },
      emphasis: { focus: "series" },
      blur: { itemStyle: { opacity: 0.35 } },
      // "-" leaves an empty day out instead of drawing a zero-height rect.
      data: s.values.map((v, di) =>
        v > 0
          ? { value: v, itemStyle: topIndex[di] === si ? { borderRadius: [4, 4, 0, 0] } : undefined }
          : "-",
      ),
    })),
  };
}

export function StackedDailyChart({
  title,
  subtitle,
  stacked,
  metric,
  labelOf,
  colorOf,
  dimmed,
}: {
  title: string;
  subtitle?: string;
  stacked: Stacked;
  metric: Metric;
  labelOf: (key: string) => string;
  colorOf: (key: string) => string;
  dimmed: boolean;
}) {
  const t = useTranslations("charts");
  const locale = useLocale();
  const totalLabel = t("total");
  const option = useMemo(
    () => buildOption(stacked, metric, locale, labelOf, colorOf, totalLabel),
    [stacked, metric, locale, labelOf, colorOf, totalLabel],
  );
  const empty = stacked.series.length === 0;

  const table = () => {
    type Row = { date: string; di: number };
    const rows: Row[] = stacked.dates.map((date, di) => ({ date, di })).reverse();
    const columns: Column<Row>[] = [
      { key: "date", label: t("date"), render: (r) => r.date },
      {
        key: "total",
        label: t("total"),
        numeric: true,
        render: (r) => formatMetric(stacked.series.reduce((sum, s) => sum + s.values[r.di], 0), metric, locale),
      },
      ...stacked.series.map((s) => ({
        key: s.key,
        label: labelOf(s.key),
        numeric: true,
        render: (r: Row) => (s.values[r.di] > 0 ? formatMetric(s.values[r.di], metric, locale) : "—"),
      })),
    ];
    return <DataTable columns={columns} rows={rows} rowKey={(r) => r.date} />;
  };

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      chart={<EChart option={option} height={360} label={title} />}
      table={table}
      dimmed={dimmed}
      empty={empty}
    />
  );
}
