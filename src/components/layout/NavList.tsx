"use client";

import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import { NAV_ITEMS, isActive } from "./navItems";

export function NavList({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate: () => void;
}) {
  const t = useTranslations("nav");
  return (
    <List disablePadding sx={{ display: "grid", gap: 0.5 }}>
      {NAV_ITEMS.map(({ key, href, icon: Icon }) => {
        const selected = isActive(pathname, href);
        return (
          <ListItemButton
            key={key}
            component={Link}
            href={href}
            selected={selected}
            aria-current={selected ? "page" : undefined}
            onClick={onNavigate}
          >
            <ListItemIcon>
              <Icon />
            </ListItemIcon>
            <ListItemText
              primary={t(key)}
              slotProps={{ primary: { variant: "subtitle2" } }}
            />
          </ListItemButton>
        );
      })}
    </List>
  );
}
