"use client";

import { useLayoutEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import { useLocale, useTranslations } from "next-intl";

import { ChartCard } from "@/components/charts/ChartCard";
import { DataTable, type Column } from "@/components/charts/DataTable";
import { EChart } from "@/components/charts/EChart";
import { baseOption, tooltipBase } from "@/lib/chart/options";
import { chrome, SEQUENTIAL } from "@/lib/chart/palette";
import { tooltipElement } from "@/lib/chart/tooltip";
import type { ChartOption } from "@/lib/chart/echarts";
import { formatMetric, formatMetricAxis } from "@/lib/format";
import { addDays, daysBetween, formatLongDate, weekdayName } from "@/lib/usage/dates";
import type { DateRange, Metric } from "@/lib/usage/filters";

const LEFT = 40;
const RIGHT = 8;
const TOP = 24;
const LEGEND_BAND = 44;
/** One year at most; ECharts lays a calendar out as one strip of weeks. */
const MAX_DAYS = 371;

/**
 * Width of an element that may mount later (the card shows a table or an
 * empty state instead of the chart), hence a callback ref, not a ref object.
 */
function useWidth() {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  return [setEl, width] as const;
}

function localNames(locale: string) {
  const day = new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" });
  const month = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });
  return {
    // ECharts wants index 0 = Sunday / January. 2023-01-01 was a Sunday.
    days: Array.from({ length: 7 }, (_, i) => day.format(new Date(Date.UTC(2023, 0, 1 + i)))),
    months: Array.from({ length: 12 }, (_, i) => month.format(new Date(Date.UTC(2023, i, 1)))),
  };
}

/**
 * Days as cells, magnitude on a single-hue sequential ramp (dark: near-surface
 * = low, light = high). Days without usage keep the empty cell color, and a
 * scale legend reads the ramp.
 */
export function CalendarHeatmap({
  values,
  range,
  metric,
  dimmed,
}: {
  values: number[];
  range: DateRange;
  metric: Metric;
  dimmed: boolean;
}) {
  const t = useTranslations("charts");
  const locale = useLocale();
  const [ref, width] = useWidth();

  const shown = useMemo<DateRange>(() => {
    const length = daysBetween(range.from, range.to) + 1;
    return length > MAX_DAYS ? { from: addDays(range.to, -(MAX_DAYS - 1)), to: range.to } : range;
  }, [range]);
  const offset = daysBetween(range.from, shown.from);
  const days = useMemo(
    () =>
      values.slice(offset).map((v, i) => ({ date: addDays(shown.from, i), value: v })),
    [values, offset, shown.from],
  );

  // Columns = calendar weeks touched by the range (weeks start on Monday).
  const startDow = (new Date(`${shown.from}T00:00:00Z`).getUTCDay() + 6) % 7;
  const weeks = Math.ceil((startDow + days.length) / 7);
  const cell = width > 0 ? Math.max(10, Math.min(36, Math.floor((width - LEFT - RIGHT) / weeks))) : 16;
  const height = TOP + cell * 7 + LEGEND_BAND;
  const max = Math.max(0, ...days.map((d) => d.value));

  const option = useMemo<ChartOption>(() => {
    const names = localNames(locale);
    return {
      ...baseOption,
      calendar: {
        range: [shown.from, shown.to],
        top: TOP,
        left: LEFT,
        cellSize: [cell, cell],
        splitLine: { show: false },
        itemStyle: { color: chrome.empty, borderColor: chrome.surface, borderWidth: 2 },
        yearLabel: { show: false },
        monthLabel: { nameMap: names.months, color: chrome.textSecondary, fontSize: 11 },
        dayLabel: { firstDay: 1, nameMap: names.days, color: chrome.textSecondary, fontSize: 11 },
      },
      visualMap: {
        type: "continuous",
        min: 0,
        max: max || 1,
        orient: "horizontal",
        left: LEFT,
        bottom: 4,
        itemHeight: 160,
        itemWidth: 10,
        calculable: false,
        inRange: { color: SEQUENTIAL },
        text: [t("calendar.more"), t("calendar.less")],
        textGap: 8,
        textStyle: { color: chrome.textSecondary, fontSize: 11 },
        formatter: (v: number) => formatMetricAxis(v, metric, locale),
      },
      tooltip: {
        ...tooltipBase,
        trigger: "item",
        formatter: (raw: unknown) => {
          const [date, value] = (raw as { value: [string, number] }).value;
          return tooltipElement(formatLongDate(date, locale), [], {
            label: weekdayName(date, locale),
            value: formatMetric(value, metric, locale),
          });
        },
      },
      series: [
        {
          type: "heatmap",
          coordinateSystem: "calendar",
          // Empty days stay out of the series: they keep the empty cell color.
          data: days.filter((d) => d.value > 0).map((d) => [d.date, d.value]),
          itemStyle: { borderColor: chrome.surface, borderWidth: 2, borderRadius: 3 },
          emphasis: { itemStyle: { borderColor: chrome.textPrimary, borderWidth: 1 } },
        },
      ],
    };
  }, [shown, cell, max, days, metric, locale, t]);

  const table = () => {
    type Row = (typeof days)[number];
    const columns: Column<Row>[] = [
      { key: "date", label: t("date"), render: (r) => r.date },
      { key: "weekday", label: t("weekday"), render: (r) => weekdayName(r.date, locale) },
      { key: "value", label: t("value"), numeric: true, render: (r) => formatMetric(r.value, metric, locale) },
    ];
    const rows = days.filter((d) => d.value > 0).reverse();
    return <DataTable columns={columns} rows={rows} rowKey={(r) => r.date} />;
  };

  return (
    <ChartCard
      title={t("calendar.title")}
      subtitle={t("calendar.subtitle")}
      chart={
        <Box ref={ref}>
          {width > 0 && <EChart option={option} height={height} label={t("calendar.title")} />}
        </Box>
      }
      table={table}
      dimmed={dimmed}
      empty={max === 0}
    />
  );
}
