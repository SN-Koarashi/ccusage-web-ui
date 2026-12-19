import { chrome } from "./palette";

export const CHART_FONT = 'Roboto, "Noto Sans TC", "Noto Sans CJK TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif';

/** Option fragments shared by every chart: recessive chrome, one font. */
export const baseOption = {
  backgroundColor: "transparent",
  textStyle: { fontFamily: CHART_FONT, color: chrome.textSecondary, fontSize: 12 },
  animationDuration: 300,
  animationDurationUpdate: 200,
  aria: { enabled: true },
};

export const tooltipBase = {
  backgroundColor: chrome.tooltipBg,
  borderWidth: 0,
  padding: [8, 12],
  textStyle: { fontFamily: CHART_FONT, color: chrome.textPrimary, fontSize: 12 },
  extraCssText: "border-radius:8px;box-shadow:0 2px 6px rgba(0,0,0,.35);",
  confine: true,
};

/** Hairline, solid, one step off the surface. */
export const splitLine = { show: true, lineStyle: { color: chrome.grid, width: 1, type: "solid" as const } };

export const axisLine = { show: true, lineStyle: { color: chrome.axis, width: 1 } };

export const axisLabel = { color: chrome.textSecondary, fontSize: 11 };
