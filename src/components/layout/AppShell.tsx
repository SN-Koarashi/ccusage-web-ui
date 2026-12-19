"use client";

import { Suspense, useState, type ReactNode } from "react";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import MenuIcon from "@mui/icons-material/Menu";
import { useTranslations } from "next-intl";

import { usePathname } from "@/i18n/navigation";
import { NavList } from "./NavList";
import { LanguageMenu } from "./LanguageMenu";
import { RefreshButton } from "./RefreshButton";
import { NAV_ITEMS, isActive } from "./navItems";

export const DRAWER_WIDTH = 264;

/*
 * The current path is only known per request on routes with dynamic params
 * (e.g. /projects/[id]). Each piece that reads it is a small leaf behind its
 * own <Suspense>, so the rest of the shell stays in the prerendered shell.
 */

function CurrentNavList({ onNavigate }: { onNavigate: () => void }) {
  return <NavList pathname={usePathname()} onNavigate={onNavigate} />;
}

function PageTitle() {
  const t = useTranslations();
  const pathname = usePathname();
  const current = NAV_ITEMS.find((item) => isActive(pathname, item.href));
  return <>{current ? t(`nav.${current.key}`) : t("app.title")}</>;
}

/** M3 navigation drawer (permanent on desktop, modal on mobile) + top app bar. */
export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const [mobileOpen, setMobileOpen] = useState(false);
  const close = () => setMobileOpen(false);

  const drawerContent = (
    <Box sx={{ px: 1.5, py: 2 }}>
      <Typography variant="subtitle2" color="text.secondary" sx={{ px: 2, pb: 2 }}>
        {t("app.title")}
      </Typography>
      <Suspense fallback={<NavList pathname={null} onNavigate={close} />}>
        <CurrentNavList onNavigate={close} />
      </Suspense>
    </Box>
  );

  return (
    <Box sx={{ display: "flex", minHeight: "100dvh" }}>
      <Box component="nav" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={close}
          ModalProps={{ keepMounted: true }}
          sx={{ display: { xs: "block", md: "none" } }}
          slotProps={{ paper: { sx: { width: DRAWER_WIDTH } } }}
        >
          {drawerContent}
        </Drawer>
        <Drawer
          variant="permanent"
          open
          sx={{ display: { xs: "none", md: "block" } }}
          slotProps={{ paper: { sx: { width: DRAWER_WIDTH } } }}
        >
          {drawerContent}
        </Drawer>
      </Box>

      <Box sx={{ flexGrow: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <AppBar position="sticky">
          <Toolbar sx={{ gap: 1 }}>
            <IconButton
              edge="start"
              aria-label={t("nav.openMenu")}
              onClick={() => setMobileOpen(true)}
              sx={{ display: { md: "none" } }}
            >
              <MenuIcon />
            </IconButton>
            <Typography variant="h6" component="h1" sx={{ flexGrow: 1 }} noWrap>
              <Suspense fallback={t("app.title")}>
                <PageTitle />
              </Suspense>
            </Typography>
            <RefreshButton />
            <LanguageMenu />
          </Toolbar>
        </AppBar>
        <Box component="main" sx={{ flexGrow: 1, p: { xs: 2, md: 3 } }}>
          {children}
        </Box>
      </Box>
    </Box>
  );
}
