import { alpha, createTheme } from "@mui/material/styles";
import type {} from "@mui/x-data-grid/themeAugmentation";

import { m3 } from "./m3Tokens.generated";

const FONT_STACK = [
  "var(--font-roboto)",
  "Roboto",
  // CJK fallbacks: Roboto has no Han glyphs.
  '"Noto Sans TC"',
  '"Noto Sans CJK TC"',
  '"PingFang TC"',
  '"Microsoft JhengHei"',
  "system-ui",
  "sans-serif",
].join(",");

/** M3 corner sizes. */
export const shape = { xs: 4, sm: 8, md: 12, lg: 16, xl: 28, full: 999 } as const;

/**
 * Dark-only MUI theme mapped onto Material 3 color roles. MUI's components
 * follow Material 2, so the overrides below move the common ones to M3:
 * tonal surfaces instead of shadows, pill buttons, larger radii.
 */
export const theme = createTheme({
  palette: {
    mode: "dark",
    primary: { main: m3.primary, contrastText: m3.onPrimary },
    secondary: { main: m3.secondary, contrastText: m3.onSecondary },
    error: { main: m3.error, contrastText: m3.onError },
    background: { default: m3.surface, paper: m3.surfaceContainer },
    text: { primary: m3.onSurface, secondary: m3.onSurfaceVariant },
    divider: m3.outlineVariant,
    // Grids sit on cards: match the card surface instead of a lighter mix.
    DataGrid: {
      bg: m3.surfaceContainerLow,
      headerBg: m3.surfaceContainerLow,
      pinnedBg: m3.surfaceContainerLow,
    },
    action: {
      hover: alpha(m3.onSurface, 0.08),
      selected: alpha(m3.onSurface, 0.12),
      focus: alpha(m3.onSurface, 0.12),
    },
  },
  shape: { borderRadius: shape.md },
  typography: {
    fontFamily: FONT_STACK,
    // M3 type scale (subset).
    h4: { fontSize: "2rem", lineHeight: 1.25, fontWeight: 400 },
    h5: { fontSize: "1.5rem", lineHeight: 1.33, fontWeight: 400 },
    h6: { fontSize: "1.375rem", lineHeight: 1.27, fontWeight: 400 },
    subtitle1: { fontSize: "1rem", lineHeight: 1.5, fontWeight: 500, letterSpacing: "0.009em" },
    subtitle2: { fontSize: "0.875rem", lineHeight: 1.43, fontWeight: 500, letterSpacing: "0.007em" },
    button: { textTransform: "none", fontWeight: 500, letterSpacing: "0.007em" },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { fontVariantNumeric: "tabular-nums" },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { backgroundImage: "none" } },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: { backgroundColor: m3.surfaceContainerLow, borderRadius: shape.md },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { borderRadius: shape.full, paddingInline: 24 } },
    },
    MuiChip: {
      styleOverrides: { root: { borderRadius: shape.sm } },
    },
    MuiAppBar: {
      defaultProps: { elevation: 0, color: "transparent" },
      styleOverrides: { root: { backgroundColor: m3.surface } },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: { backgroundColor: m3.surfaceContainerLow, borderRight: "none" },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        // M3 navigation drawer item: pill-shaped active indicator.
        root: {
          borderRadius: shape.full,
          minHeight: 56,
          paddingInline: 16,
          color: m3.onSurfaceVariant,
          "&.Mui-selected": {
            backgroundColor: m3.secondaryContainer,
            color: m3.onSecondaryContainer,
            "& .MuiListItemIcon-root": { color: m3.onSecondaryContainer },
          },
          "&.Mui-selected:hover": { backgroundColor: alpha(m3.secondaryContainer, 0.85) },
        },
      },
    },
    MuiListItemIcon: {
      styleOverrides: { root: { color: m3.onSurfaceVariant, minWidth: 40 } },
    },
    MuiMenu: {
      styleOverrides: {
        paper: { backgroundColor: m3.surfaceContainer, borderRadius: shape.xs },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: m3.inverseSurface,
          color: m3.inverseOnSurface,
          borderRadius: shape.xs,
        },
      },
    },
    MuiAlert: {
      styleOverrides: { root: { borderRadius: shape.md } },
    },
  },
});
