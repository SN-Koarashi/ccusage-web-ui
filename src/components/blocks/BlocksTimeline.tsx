"use client";

import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";

import { EChart } from "@/components/charts/EChart";
import { axisLabel, axisLine, baseOption, splitLine, tooltipBase } from "@/lib/chart/options";
import { chrome, SERIES } from "@/lib/chart/palette";
import { tooltipElement } from "@/lib/chart/tooltip";
import type { ChartOption } from "@/lib/chart/echarts";
import { formatCost, formatDateTimeShort, formatMetric, formatMetricAxis, formatSpan, formatTokens } from "@/lib/format";
import type { DateRange, Metric } from "@/lib/usage/filters";
import type { BlockInfo } from "@/lib/usage/types";

const ZOOM_AFTER_BLOCKS = 40;

function activeMs(b: BlockInfo): number {
  return new Date(b.actualEnd ?? b.end).getTime() - new Date(b.start).getTime();
}

/**
 * One column per block at its start time, on a time axis that spans the
 * selected range (so idle days read as empty space). The active block's
 * projected total sits behind it as a dashed outline.
 */
export function BlocksTimeline({
  blocks,
  range,
  metric,
  label,
}: {
  blocks: BlockInfo[];
  range: DateRange;
  metric: Metric;
  label: string;
}) {
  const t = useTranslations();
  const locale = useLocale();

  const option = useMemo<ChartOption>(() => {
    const value = (b: BlockInfo) => (metric === "cost" ? b.cost : b.tokens);
    const active = blocks.find((b) => b.isActive && b.projection);
    const projected = active?.projection
      ? metric === "cost"
        ? active.projection.totalCost
        : active.projection.totalTokens
      : 0;
    const day = new Intl.DateTimeFormat(locale, { month: "numeric", day: "numeric" });
    const zoom = blocks.length > ZOOM_AFTER_BLOCKS;
    const projectionName = t("blocks.timeline.projection");

    return {
      ...baseOption,
      legend: active
        ? {
            top: 0,
            left: 0,
            itemWidth: 12,
            itemHeight: 12,
            data: [{ name: projectionName, icon: "roundRect" }],
            textStyle: { color: chrome.textSecondary },
          }
        : undefined,
      grid: { top: active ? 36 : 12, left: 8, right: 16, bottom: zoom ? 48 : 8 },
      xAxis: {
        type: "time",
        // Midnight boundaries of the range in local time.
        min: new Date(`${range.from}T00:00:00`).getTime(),
        max: new Date(`${range.to}T23:59:59`).getTime(),
        axisLine,
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { ...axisLabel, hideOverlap: true, formatter: (v: number) => day.format(new Date(v)) },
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
              showDataShadow: false,
              handleStyle: { color: chrome.textSecondary, borderColor: chrome.surface },
              textStyle: { color: chrome.textSecondary },
              labelFormatter: (v: number) => day.format(new Date(v)),
            },
          ]
        : [],
      tooltip: {
        ...tooltipBase,
        trigger: "item",
        formatter: (raw: unknown) => {
          const p = raw as { seriesIndex: number; dataIndex: number };
          if (p.seriesIndex === 0 && active?.projection) {
            return tooltipElement(projectionName, [
              { label: t("columns.cost"), value: formatCost(active.projection.totalCost, locale) },
              { label: t("columns.tokens"), value: formatTokens(active.projection.totalTokens, locale) },
            ]);
          }
          const b = blocks[p.dataIndex];
          return tooltipElement(
            `${formatDateTimeShort(b.start, locale)} – ${formatDateTimeShort(b.actualEnd ?? b.end, locale)}`,
            [
              { label: t("columns.tokens"), value: formatTokens(b.tokens, locale) },
              { label: t("columns.requests"), value: String(b.entries) },
              { label: t("columns.activeDuration"), value: formatSpan(activeMs(b), locale) },
              { label: t("columns.models"), value: b.models.join(", ") || "—" },
            ],
            { color: SERIES[0], label: t("columns.cost"), value: formatMetric(value(b), metric, locale) },
          );
        },
      },
      series: [
        // Drawn first so the actual column covers its lower part.
        {
          type: "bar",
          name: projectionName,
          data: active ? [[active.start, projected]] : [],
          barMaxWidth: 24,
          barMinWidth: 4,
          itemStyle: {
            color: "rgba(51,140,237,0.12)",
            borderColor: SERIES[0],
            borderWidth: 1.5,
            borderType: [6, 4],
            borderRadius: [4, 4, 0, 0],
          },
        },
        {
          type: "bar",
          name: label,
          barGap: "-100%",
          barMaxWidth: 24,
          barMinWidth: 4,
          data: blocks.map((b) => [b.start, value(b)]),
          itemStyle: { color: SERIES[0], borderRadius: [4, 4, 0, 0] },
        },
      ],
    };
  }, [blocks, range, metric, locale, label, t]);

  return <EChart option={option} height={300} label={label} />;
}
