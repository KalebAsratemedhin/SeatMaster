"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { logout } from "@/lib/slices/authSlice";
import { getInitialsFromEmail } from "@/lib/user-display";
import type { RootState } from "@/lib/store";
import { LayoutDashboard, LogOut, Settings } from "lucide-react";

/** Avatar button with the signed-in user's menu. */
export function AccountMenu({ showDashboardLink = false }: { showDashboardLink?: boolean }) {
  const dispatch = useDispatch();
  const router = useRouter();
  const user = useSelector((s: RootState) => s.auth.user);
  const name = [user?.first_name, user?.last_name].filter(Boolean).join(" ");
  const initials =
    user?.first_name && user?.last_name
      ? `${user.first_name[0]}${user.last_name[0]}`.toUpperCase()
      : getInitialsFromEmail(user?.email);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex items-center gap-2 rounded-full p-0.5 pr-0.5 transition-colors hover:bg-slate-900/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/10"
          aria-label="Open account menu"
        >
          <Avatar className="size-9 border border-slate-200 dark:border-slate-700">
            {user?.avatar_url ? <AvatarImage src={user.avatar_url} alt="" className="object-cover" /> : null}
            <AvatarFallback className="bg-[var(--brand-navy)] text-xs font-semibold text-white dark:bg-[var(--brand-amber)] dark:text-[var(--brand-navy)]">
              {initials}
            </AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="z-[9999] w-60">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-sm font-semibold text-[var(--brand-navy)] dark:text-white">{name || "Your account"}</p>
          <p className="truncate text-xs text-slate-500">{user?.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {showDashboardLink && (
          <DropdownMenuItem asChild>
            <Link href="/dashboard" className="cursor-pointer">
              <LayoutDashboard className="mr-2 size-4" />
              Dashboard
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild>
          <Link href="/settings" className="cursor-pointer">
            <Settings className="mr-2 size-4" />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          className="cursor-pointer"
          onClick={() => {
            dispatch(logout());
            router.push("/");
          }}
        >
          <LogOut className="mr-2 size-4" />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
