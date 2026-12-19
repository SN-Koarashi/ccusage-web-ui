"use client";

import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";

import { EChart } from "./EChart";
import { axisLabel, baseOption, tooltipBase } from "@/lib/chart/options";
import { chrome, SEQUENTIAL } from "@/lib/chart/palette";
import { tooltipElement } from "@/lib/chart/tooltip";
import type { ChartOption } from "@/lib/chart/echarts";
import { formatMetric, formatMetricAxis } from "@/lib/format";
import type { Stacked } from "@/lib/usage/aggregate";
import { formatLongDate, formatShortDate } from "@/lib/usage/dates";
import type { Metric } from "@/lib/usage/filters";

const ROW_HEIGHT = 28;
const ZOOM_AFTER_DAYS = 60;
/** Bottom bands, from the plot down: axis labels, scale legend, zoom slider. */
const AXIS_BAND = 28;
const LEGEND_BAND = 40;
const SLIDER_BAND = 32;

/**
 * Rows = series (projects), columns = days, one sequential hue for magnitude.
 * Empty cells stay out of the color scale (they keep the empty-cell gray), and
 * the scale legend reads the ramp.
 */
export function MatrixHeatmap({
  stacked,
  metric,
  labelOf,
  label,
}: {
  stacked: Stacked;
  metric: Metric;
  labelOf: (key: string) => string;
  label: string;
}) {
  const t = useTranslations("charts.calendar");
  const locale = useLocale();
  const { dates, series } = stacked;
  const zoom = dates.length > ZOOM_AFTER_DAYS;
  const sliderBand = zoom ? SLIDER_BAND : 0;
  const height = 8 + series.length * ROW_HEIGHT + AXIS_BAND + LEGEND_BAND + sliderBand;

  const option = useMemo<ChartOption>(() => {
    const max = Math.max(0, ...series.flatMap((s) => s.values));
    // Top row = largest series.
    const rows = [...series].reverse();
    const data: [number, number, number][] = [];
    rows.forEach((s, y) => s.values.forEach((v, x) => data.push([x, y, v])));

    return {
      ...baseOption,
      grid: { top: 8, left: 8, right: 16, bottom: AXIS_BAND + LEGEND_BAND + sliderBand },
      xAxis: {
        type: "category",
        data: dates,
        splitArea: { show: false },
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { ...axisLabel, formatter: (d: string) => formatShortDate(d, locale) },
      },
      yAxis: {
        type: "category",
        data: rows.map((s) => labelOf(s.key)),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { ...axisLabel, width: 160, overflow: "truncate" },
      },
      visualMap: {
        type: "continuous",
        min: 0,
        max: max || 1,
        // Zero is outside the selected range, so it takes the empty color.
        range: [max ? max * 1e-9 : 0, max || 1],
        calculable: false,
        orient: "horizontal",
        left: 8,
        bottom: sliderBand + 8,
        itemHeight: 160,
        itemWidth: 10,
        inRange: { color: SEQUENTIAL },
        outOfRange: { color: chrome.empty },
        text: [t("more"), t("less")],
        textGap: 8,
        textStyle: { color: chrome.textSecondary, fontSize: 11 },
        formatter: (v: number) => formatMetricAxis(v, metric, locale),
      },
      dataZoom: zoom
        ? [
            { type: "inside", xAxisIndex: 0, zoomOnMouseWheel: "ctrl" },
            {
              type: "slider",
              xAxisIndex: 0,
              height: 20,
              bottom: 4,
              borderColor: "transparent",
              backgroundColor: chrome.empty,
              fillerColor: "rgba(207,189,254,0.16)",
              showDataShadow: false,
              handleStyle: { color: chrome.textSecondary, borderColor: chrome.surface },
              textStyle: { color: chrome.textSecondary },
              labelFormatter: (_: number, value: string) => formatShortDate(value, locale),
            },
          ]
        : [],
      tooltip: {
        ...tooltipBase,
        trigger: "item",
        formatter: (raw: unknown) => {
          const [x, y, v] = (raw as { value: [number, number, number] }).value;
          return tooltipElement(formatLongDate(dates[x], locale), [], {
            label: labelOf(rows[y].key),
            value: formatMetric(v, metric, locale),
          });
        },
      },
      series: [
        {
          type: "heatmap",
          data,
          itemStyle: { borderColor: chrome.surface, borderWidth: 2, borderRadius: 3 },
          emphasis: { itemStyle: { borderColor: chrome.textPrimary, borderWidth: 1 } },
        },
      ],
    };
  }, [dates, series, metric, locale, labelOf, zoom, sliderBand, t]);

  return <EChart option={option} height={height} label={label} />;
}
