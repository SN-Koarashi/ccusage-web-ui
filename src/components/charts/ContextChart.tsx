"use client";

import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";

import { EChart } from "./EChart";
import { axisLabel, axisLine, baseOption, splitLine, tooltipBase } from "@/lib/chart/options";
import { SERIES } from "@/lib/chart/palette";
import { tooltipElement } from "@/lib/chart/tooltip";
import type { ChartOption } from "@/lib/chart/echarts";
import { formatDateTimeShort, formatTokens } from "@/lib/format";
import type { SessionRequest } from "@/lib/usage/types";

export function contextSize(r: SessionRequest): number {
  return r.input + r.cacheCreate + r.cacheRead;
}

/**
 * One line: the prompt size of each request over time. A single series, so
 * no legend; the crosshair snaps to the nearest request.
 */
export function ContextChart({ requests, label }: { requests: SessionRequest[]; label: string }) {
  const t = useTranslations("columns");
  const locale = useLocale();

  const option = useMemo<ChartOption>(() => {
    const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    return {
      ...baseOption,
      grid: { top: 16, left: 8, right: 16, bottom: 8 },
      xAxis: {
        type: "time",
        axisLine,
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { ...axisLabel, hideOverlap: true, formatter: (v: number) => time.format(new Date(v)) },
      },
      yAxis: {
        type: "value",
        splitLine,
        axisLabel: { ...axisLabel, formatter: (v: number) => formatTokens(v, locale) },
      },
      tooltip: {
        ...tooltipBase,
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: "rgba(255,255,255,0.3)", width: 1 } },
        formatter: (raw: unknown) => {
          const r = requests[(raw as { dataIndex: number }[])[0]?.dataIndex ?? 0];
          return tooltipElement(
            formatDateTimeShort(r.timestamp, locale),
            [
              { label: t("output"), value: formatTokens(r.output, locale) },
              { label: t("model"), value: r.model },
            ],
            { color: SERIES[0], label: t("context"), value: formatTokens(contextSize(r), locale) },
          );
        },
      },
      series: [
        {
          type: "line",
          data: requests.map((r) => [r.timestamp, contextSize(r)]),
          showSymbol: false,
          symbolSize: 8,
          lineStyle: { width: 2, color: SERIES[0], cap: "round", join: "round" },
          itemStyle: { color: SERIES[0] },
          areaStyle: { color: SERIES[0], opacity: 0.1 },
          emphasis: { disabled: true },
        },
      ],
    };
  }, [requests, locale, t]);

  return <EChart option={option} height={240} label={label} />;
}
