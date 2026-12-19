import type { GridLocaleText } from "@mui/x-data-grid";
import { zhTW } from "@mui/x-data-grid/locales";

const LOCALES: Record<string, Partial<GridLocaleText>> = {
  "zh-TW": zhTW.components.MuiDataGrid.defaultProps.localeText,
};

/** DataGrid strings for a UI locale; undefined falls back to English. */
export function gridLocaleText(locale: string): Partial<GridLocaleText> | undefined {
  return LOCALES[locale];
}
