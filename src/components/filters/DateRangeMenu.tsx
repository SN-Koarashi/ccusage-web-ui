"use client";

import { useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Check from "@mui/icons-material/Check";
import CalendarMonthOutlined from "@mui/icons-material/CalendarMonthOutlined";
import { useLocale, useTranslations } from "next-intl";

import { formatShortDate } from "@/lib/usage/dates";
import { RANGE_PRESETS, type DateRange, type Filters } from "@/lib/usage/filters";
import { FilterButton } from "./FilterButton";

/** Presets as rows, the selection checked; custom dates behind a divider. */
export function DateRangeMenu({
  filters,
  range,
  onChange,
}: {
  filters: Filters;
  range: DateRange;
  onChange: (patch: Partial<Filters>) => void;
}) {
  const t = useTranslations("filters");
  const locale = useLocale();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to);

  const open = (el: HTMLElement) => {
    setFrom(range.from);
    setTo(range.to);
    setAnchor(el);
  };
  const close = () => setAnchor(null);
  const span = `${formatShortDate(range.from, locale)} – ${formatShortDate(range.to, locale)}`;

  return (
    <>
      <FilterButton
        active
        startIcon={<CalendarMonthOutlined />}
        onClick={(e) => open(e.currentTarget)}
        aria-label={`${t("dateRange")}: ${t(`range.${filters.range}`)} (${span})`}
      >
        {t(`range.${filters.range}`)}
        <Typography component="span" variant="body2" sx={{ ml: 1, opacity: 0.8 }}>
          {span}
        </Typography>
      </FilterButton>
      <Menu anchorEl={anchor} open={anchor != null} onClose={close}>
        {RANGE_PRESETS.map((preset) => {
          const selected = filters.range === preset;
          return (
            <MenuItem
              key={preset}
              selected={selected}
              onClick={() => {
                onChange({ range: preset });
                close();
              }}
            >
              <ListItemIcon>{selected && <Check fontSize="small" />}</ListItemIcon>
              <ListItemText>{t(`range.${preset}`)}</ListItemText>
            </MenuItem>
          );
        })}
        <Divider />
        <Box sx={{ px: 2, py: 1 }} onKeyDown={(e) => e.stopPropagation()}>
          <Typography variant="caption" color="text.secondary">
            {t("range.custom")}
          </Typography>
          <Stack direction="row" spacing={1} sx={{ mt: 1, alignItems: "center" }}>
            <TextField
              type="date"
              size="small"
              label={t("from")}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <TextField
              type="date"
              size="small"
              label={t("to")}
              value={to}
              onChange={(e) => setTo(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <Button
              variant="contained"
              size="small"
              disabled={!from || !to}
              onClick={() => {
                const [a, b] = from <= to ? [from, to] : [to, from];
                onChange({ range: "custom", from: a, to: b });
                close();
              }}
            >
              {t("apply")}
            </Button>
          </Stack>
        </Box>
      </Menu>
    </>
  );
}
