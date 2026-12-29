"use client";
import { useTenant } from "@/hooks/use-tenant";
import { LogOut, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { Icon } from "@/components/icon";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { usePermissions } from "@/hooks/use-permissions";
import { useT } from "@/lib/i18n";
import { NAV_GROUPS, PAGES, type PageMeta } from "@/lib/nav";
import { useDb } from "@/stores/db";
import { useSession } from "@/stores/session";
import { useUi } from "@/stores/ui";
import { initials, UserMenu } from "./user-menu";

export function AppSidebar() {
  const pathname = usePathname();
  const t = useT();
  const ready = useSession((s) => s.ready);
  const { shows } = useTenant();
  const setUi = useUi((s) => s.set);
  const { setOpenMobile } = useSidebar();
  const { can, user, role } = usePermissions();
  const mine = (x: { tenantId: string }) => shows(x.tenantId);
  const openIncidents = useDb(
    (s) =>
      s.db.incidents.filter((i) => mine(i) && !["Resolved", "Closed"].includes(i.status)).length,
  );
  const pending = useDb((s) => s.db.changes.filter((c) => mine(c) && c.state === "Pending").length);
  const badges: Record<string, number> = { "/incidents": openIncidents, "/changes": pending };

  return (
    <Sidebar variant="floating" collapsible="icon">
      <SidebarHeader className="gap-3 p-3">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-lg px-1 pt-1 font-semibold focus-visible:outline-2"
        >
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
            A
          </span>
          <span className="truncate group-data-[collapsible=icon]:hidden">Atlas CMDB</span>
        </Link>
        <button
          type="button"
          onClick={() => setUi({ paletteOpen: true })}
          aria-label="Open search"
          className="flex h-8 items-center gap-2 rounded-lg border bg-muted/40 px-2.5 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 group-data-[collapsible=icon]:px-2"
        >
          <Search className="size-3.5 shrink-0" />
          <span className="group-data-[collapsible=icon]:hidden">{t("Search")}</span>
          <kbd className="ml-auto font-mono text-[10px] group-data-[collapsible=icon]:hidden">
            ⌘K
          </kbd>
        </button>
      </SidebarHeader>
      <SidebarContent className="gap-0 [scrollbar-width:thin]">
        {NAV_GROUPS.map((group) => {
          const items = group.items
            .map((k): PageMeta => PAGES[k])
            .filter((m) => !ready || !m.cap || can(m.cap));
          if (!items.length) return null;
          return (
            <SidebarGroup key={group.label} className="px-3 py-1.5">
              <SidebarGroupLabel className="h-7 text-[11px] font-medium tracking-wide uppercase">
                {t(group.label)}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {items.map((m) => {
                    const active = m.href === "/" ? pathname === "/" : pathname.startsWith(m.href);
                    return (
                      <SidebarMenuItem key={m.href}>
                        <SidebarMenuButton
                          isActive={active}
                          tooltip={t(m.title)}
                          render={
                            <Link
                              href={m.href}
                              aria-current={active ? "page" : undefined}
                              onClick={() => setOpenMobile(false)}
                            />
                          }
                          className="rounded-lg border border-transparent data-active:border-sidebar-border"
                        >
                          <Icon name={m.icon} />
                          <span>{t(m.title)}</span>
                        </SidebarMenuButton>
                        {ready && badges[m.href] > 0 && (
                          <SidebarMenuBadge className="top-1/2! -translate-y-1/2 rounded-full border px-1.5">
                            {badges[m.href]}
                          </SidebarMenuBadge>
                        )}
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          );
        })}
      </SidebarContent>
      <SidebarFooter className="border-t p-3">
        <div className="flex items-center gap-2">
          <UserMenu
            side="right"
            trigger={
              <button
                type="button"
                aria-label="Open user menu"
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left focus-visible:outline-2"
              >
                <Avatar className="size-8">
                  <AvatarFallback className="bg-primary/25 text-xs font-medium">
                    {ready ? initials(user.name) : ""}
                  </AvatarFallback>
                </Avatar>
                <span className="min-w-0 group-data-[collapsible=icon]:hidden">
                  <span className="block truncate text-sm font-medium">
                    {ready ? user.name : "…"}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {ready ? role.name : ""}
                  </span>
                </span>
              </button>
            }
          />
          <button
            type="button"
            aria-label="Sign out (simulated)"
            className="rounded-md p-1.5 text-muted-foreground hover:text-foreground focus-visible:outline-2 group-data-[collapsible=icon]:hidden"
            onClick={() =>
              toast.info("Sign-out is simulated", {
                description:
                  "Phase 0 has no real authentication. Use the user menu to switch role.",
              })
            }
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
