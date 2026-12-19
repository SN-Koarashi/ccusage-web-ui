"use client";

import { Fragment, useState } from "react";
import Checkbox from "@mui/material/Checkbox";
import Divider from "@mui/material/Divider";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { useTranslations } from "next-intl";

import { FilterButton } from "./FilterButton";

export interface Option {
  value: string;
  label: string;
  group?: string;
}

/** A filter chip opening a checklist. No selection means "all". */
export function MultiSelectMenu({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: Option[];
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  const t = useTranslations("filters");
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const chosen = new Set(selected);
  const toggle = (value: string) => {
    const next = new Set(chosen);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    // Keep the option order so URLs stay stable.
    onChange(options.map((o) => o.value).filter((v) => next.has(v)));
  };

  const groups = new Map<string, Option[]>();
  for (const o of options) {
    const key = o.group ?? "";
    groups.set(key, [...(groups.get(key) ?? []), o]);
  }

  return (
    <>
      <FilterButton active={selected.length > 0} onClick={(e) => setAnchor(e.currentTarget)}>
        {selected.length === 0
          ? label
          : selected.length === 1
            ? (options.find((o) => o.value === selected[0])?.label ?? label)
            : t("countOf", { label, count: selected.length })}
      </FilterButton>
      <Menu
        anchorEl={anchor}
        open={anchor != null}
        onClose={() => setAnchor(null)}
        slotProps={{ paper: { sx: { maxHeight: 420, minWidth: 240 } } }}
      >
        {[...groups.entries()].map(([group, items]) => (
          <Fragment key={group || "_"}>
            {group && <ListSubheader sx={{ bgcolor: "inherit", lineHeight: "36px" }}>{group}</ListSubheader>}
            {items.map((o) => (
              <MenuItem key={o.value} dense onClick={() => toggle(o.value)}>
                <Checkbox size="small" checked={chosen.has(o.value)} sx={{ p: 0.5, mr: 1 }} tabIndex={-1} />
                <ListItemText primary={o.label} />
              </MenuItem>
            ))}
          </Fragment>
        ))}
        {selected.length > 0 && <Divider />}
        {selected.length > 0 && (
          <MenuItem
            onClick={() => {
              onChange([]);
              setAnchor(null);
            }}
          >
            <ListItemText>{t("clear")}</ListItemText>
          </MenuItem>
        )}
      </Menu>
    </>
  );
}
