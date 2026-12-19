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

/** Elapsed time in the largest sensible unit: "45 分鐘", "3.5 hr", "2.1 days". */
export function formatSpan(ms: number, locale: string): string {
  const minutes = ms / 60_000;
  const [value, unit] =
    minutes < 60 ? [Math.max(1, Math.round(minutes)), "minute"] : minutes < 48 * 60 ? [minutes / 60, "hour"] : [minutes / 1440, "day"];
  return nf(locale, { style: "unit", unit, unitDisplay: "short", maximumFractionDigits: 1 }).format(value);
}

/** Table timestamps: "2026/11/30 15:12" (zh-TW), "11/30/2026, 15:12" (en). */
export function formatDateTimeShort(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
}

