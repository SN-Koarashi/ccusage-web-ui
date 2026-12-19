"use client";

import { useState } from "react";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Tooltip from "@mui/material/Tooltip";
import TranslateOutlined from "@mui/icons-material/TranslateOutlined";
import { useLocale, useTranslations } from "next-intl";

import { usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

export function LanguageMenu() {
  const t = useTranslations();
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  function switchTo(next: (typeof routing.locales)[number]) {
    setAnchor(null);
    if (next === locale) return;
    // Keep the query string (filters live there).
    router.replace(`${pathname}${window.location.search}`, { locale: next });
  }

  return (
    <>
      <Tooltip title={t("common.language")}>
        <IconButton
          aria-label={t("common.language")}
          aria-haspopup="menu"
          onClick={(e) => setAnchor(e.currentTarget)}
        >
          <TranslateOutlined />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchor} open={anchor != null} onClose={() => setAnchor(null)}>
        {routing.locales.map((l) => (
          <MenuItem key={l} selected={l === locale} onClick={() => switchTo(l)} lang={l}>
            {t(`locales.${l}`)}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
