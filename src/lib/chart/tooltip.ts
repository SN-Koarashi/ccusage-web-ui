import { chrome } from "./palette";

export interface TooltipRow {
  /** Series color for the line key; omit for totals. */
  color?: string;
  label: string;
  value: string;
}

/**
 * Tooltip body built with DOM nodes and textContent: project and model names
 * come from local folder names and must never be parsed as HTML.
 * Values lead (strong), labels follow (secondary), keys are short lines.
 */
export function tooltipElement(title: string, rows: TooltipRow[], total?: TooltipRow): HTMLElement {
  const root = document.createElement("div");
  root.style.cssText = "display:grid;gap:4px;min-width:160px;";

  const head = document.createElement("div");
  head.textContent = title;
  head.style.cssText = `color:${chrome.textSecondary};font-size:12px;margin-bottom:2px;`;
  root.appendChild(head);

  const addRow = (row: TooltipRow, strong: boolean) => {
    const line = document.createElement("div");
    line.style.cssText = "display:grid;grid-template-columns:14px auto 1fr;align-items:center;column-gap:8px;";

    const key = document.createElement("span");
    key.style.cssText = row.color
      ? `display:block;width:12px;height:2px;border-radius:1px;background:${row.color};`
      : "display:block;width:12px;";
    const value = document.createElement("span");
    value.textContent = row.value;
    value.style.cssText = `color:${chrome.textPrimary};font-weight:${strong ? 700 : 500};font-variant-numeric:tabular-nums;`;
    const label = document.createElement("span");
    label.textContent = row.label;
    label.style.cssText = `color:${chrome.textSecondary};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:220px;`;

    line.append(key, value, label);
    root.appendChild(line);
  };

  if (total) addRow(total, true);
  for (const row of rows) addRow(row, false);
  return root;
}
