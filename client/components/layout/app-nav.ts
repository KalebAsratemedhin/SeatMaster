import { CalendarDays, LayoutDashboard, Mail, Settings, type LucideIcon } from "lucide-react";

export type AppNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Extra path prefixes that also mark this item active. */
  activePrefixes?: string[];
};

export const APP_NAV: AppNavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/invitations", label: "Invitations", icon: Mail },
  { href: "/events/discover", label: "Events", icon: CalendarDays, activePrefixes: ["/events/"] },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function isNavActive(item: AppNavItem, pathname: string) {
  if (pathname === item.href || pathname.startsWith(`${item.href}/`)) return true;
  return item.activePrefixes?.some((p) => pathname.startsWith(p)) ?? false;
}
