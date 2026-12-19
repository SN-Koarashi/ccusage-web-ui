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
