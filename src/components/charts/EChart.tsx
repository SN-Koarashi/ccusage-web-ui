"use client";

import { useEffect, useRef } from "react";
import Box from "@mui/material/Box";
import { useLocale } from "next-intl";

import { echarts, type ChartOption } from "@/lib/chart/echarts";

export interface EChartProps {
  option: ChartOption;
  /** Total height, axis labels included. */
  height: number;
  /** Accessible name of the chart image. */
  label: string;
}

/**
 * Thin ECharts wrapper: one instance per mount, resized with its container,
 * disposed on unmount (Next keeps hidden routes mounted with <Activity>, which
 * still runs effect cleanup, so instances never leak).
 */
export function EChart({ option, height, label }: EChartProps) {
  const ref = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const latest = useRef(option);
  const locale = useLocale();

  useEffect(() => {
    latest.current = option;
    chart.current?.setOption(option, { notMerge: true });
  }, [option]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const instance = echarts.init(el, undefined, {
      renderer: "canvas",
      locale: locale.startsWith("zh") ? "ZH" : "EN",
    });
    instance.setOption(latest.current, { notMerge: true });
    chart.current = instance;
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(el);
    return () => {
      observer.disconnect();
      // ECharts 6.1 heatmaps always draw on an incremental layer, whose paint
      // may continue in a later animation frame; if that frame runs after
      // dispose() it crashes on the nulled painter ("reading 'layerStack'").
      // An empty synchronous repaint gives the painter a new redraw id, so the
      // pending frame sees a stale id and bails out.
      instance.clear();
      instance.getZr().refreshImmediately();
      instance.dispose();
      chart.current = null;
    };
  }, [locale]);

  return <Box ref={ref} role="img" aria-label={label} sx={{ width: "100%", height }} />;
}
