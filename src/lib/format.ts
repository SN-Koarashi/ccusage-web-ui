/** Locale-aware number formatting. Formatters are cached per locale. */

const cache = new Map<string, Intl.NumberFormat>();

function nf(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, options);
    cache.set(key, f);
  }
  return f;
}

export function formatCost(value: number, locale: string): string {
  const digits = Math.abs(value) < 1 && value !== 0 ? 4 : 2;
  return nf(locale, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: digits,
  }).format(value);
}

/** 45,200,000 → "45.2M" (en) / "4520萬" (zh-TW). */
export function formatTokens(value: number, locale: string): string {
  return nf(locale, { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function formatInteger(value: number, locale: string): string {
  return nf(locale, { maximumFractionDigits: 0 }).format(value);
}

export function formatDateTime(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

/** Axis ticks: "$0", "$25", "$1.2K". */
export function formatCostCompact(value: number, locale: string): string {
  return nf(locale, {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: value !== 0 && Math.abs(value) < 10 ? 1 : 0,
  }).format(value);
}

export function formatPercent(value: number, locale: string, digits = 0): string {
  return nf(locale, { style: "percent", maximumFractionDigits: digits }).format(value);
}

export function formatSignedPercent(value: number, locale: string): string {
  return nf(locale, { style: "percent", maximumFractionDigits: 0, signDisplay: "exceptZero" }).format(value);
}

/** Full value for the active metric (tooltips, tables). */
export function formatMetric(value: number, metric: "cost" | "tokens", locale: string): string {
  return metric === "cost" ? formatCost(value, locale) : formatTokens(value, locale);
}

/** Compact value for the active metric (axes). */
export function formatMetricAxis(value: number, metric: "cost" | "tokens", locale: string): string {
  return metric === "cost" ? formatCostCompact(value, locale) : formatTokens(value, locale);
}
