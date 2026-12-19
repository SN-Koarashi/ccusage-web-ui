import type SvgIcon from "@mui/material/SvgIcon";
import DashboardOutlined from "@mui/icons-material/DashboardOutlined";
import FolderOutlined from "@mui/icons-material/FolderOutlined";
import GridOnOutlined from "@mui/icons-material/GridOnOutlined";
import SmartToyOutlined from "@mui/icons-material/SmartToyOutlined";
import ForumOutlined from "@mui/icons-material/ForumOutlined";
import TimerOutlined from "@mui/icons-material/TimerOutlined";
import SettingsOutlined from "@mui/icons-material/SettingsOutlined";

export type NavKey =
  | "overview"
  | "projects"
  | "matrix"
  | "agents"
  | "sessions"
  | "blocks"
  | "settings";

export interface NavItem {
  key: NavKey;
  href: string;
  icon: typeof SvgIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { key: "overview", href: "/", icon: DashboardOutlined },
  { key: "projects", href: "/projects", icon: FolderOutlined },
  { key: "matrix", href: "/matrix", icon: GridOnOutlined },
  { key: "agents", href: "/agents", icon: SmartToyOutlined },
  { key: "sessions", href: "/sessions", icon: ForumOutlined },
  { key: "blocks", href: "/blocks", icon: TimerOutlined },
  { key: "settings", href: "/settings", icon: SettingsOutlined },
];

export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
