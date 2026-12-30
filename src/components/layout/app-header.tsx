"use client";
import { useMemo } from "react";
import { useTenant } from "@/hooks/use-tenant";
import {
  Bell,
  Building2,
  ChevronRight,
  FlaskConical,
  House,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
} from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { usePermissions } from "@/hooks/use-permissions";
import { markNotificationsRead } from "@/lib/api";
import { fmtAgo } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { NAV_GROUPS, PAGES, type PageMeta } from "@/lib/nav";
import { isInternalHref } from "@/lib/links";
import { cn } from "@/lib/utils";
import { useDb } from "@/stores/db";
import { useSession } from "@/stores/session";
import { useUi } from "@/stores/ui";
import { initials, UserMenu } from "./user-menu";

const DOT = { info: "bg-info", success: "bg-ok", warning: "bg-warn", critical: "bg-crit" } as const;

function Crumbs() {
  const pathname = usePathname();
  const t = useT();
  const key =
    (Object.keys(PAGES) as (keyof typeof PAGES)[]).find(
      (k) =>
        PAGES[k].href !== "/" &&
        (pathname === PAGES[k].href || pathname.startsWith(`${PAGES[k].href}/`)),
    ) ?? (pathname === "/" ? "dashboard" : undefined);
  const page: PageMeta | undefined = key && PAGES[key];
  const group = NAV_GROUPS.find((g) => key && g.items.includes(key));
  const detailId =
    page && page.href !== "/" && pathname !== page.href ? pathname.split("/").pop() : undefined;
  const { allows } = useTenant();
  const detailCi = useDb((s) => s.db.cis.find((c) => c.id === detailId));
  const detail = (detailCi && allows(detailCi.tenantId) ? detailCi.name : undefined) ?? detailId;
  const sep = (
    <BreadcrumbSeparator>
      <ChevronRight />
    </BreadcrumbSeparator>
  );
  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        <BreadcrumbItem className="hidden lg:inline-flex">
          <BreadcrumbLink
            render={<Link href="/" />}
            className="inline-flex items-center gap-1.5 text-foreground"
          >
            <House className="size-3.5" />
            {t("Home")}
          </BreadcrumbLink>
        </BreadcrumbItem>
        <span className="hidden lg:contents">{sep}</span>
        {group && (
          <>
            <BreadcrumbItem className="hidden whitespace-nowrap text-foreground 2xl:inline-flex">
              {t(group.label)}
            </BreadcrumbItem>
            <span className="hidden 2xl:contents">{sep}</span>
          </>
        )}
        {page && detail && (
          <>
            <BreadcrumbItem className="hidden whitespace-nowrap sm:inline-flex">
              <BreadcrumbLink render={<Link href={page.href} />}>{t(page.title)}</BreadcrumbLink>
            </BreadcrumbItem>
            <span className="hidden sm:contents">{sep}</span>
          </>
        )}
        <BreadcrumbItem className="min-w-0">
          <BreadcrumbPage className="truncate rounded-lg border bg-muted/40 px-2.5 py-1">
            {detail ?? t(page?.title ?? "Not found")}
          </BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}

function NotificationBell() {
  const t = useT();
  const router = useRouter();
  const ready = useSession((s) => s.ready);
  const all = useDb((s) => s.db.notifications);
  const incidents = useDb((s) => s.db.incidents);
  const changes = useDb((s) => s.db.changes);
  const problems = useDb((s) => s.db.problems);
  const cis = useDb((s) => s.db.cis);
  const { allows, everyTenant } = useTenant();
  /**
   * A notification about a ticket or CI shows only to people who may see that row. One whose row is
   * gone shows only to people of every tenant, since its tenant is no longer known.
   */
  const items = useMemo(() => {
    const visible = (row: { tenantId: string } | undefined) =>
      row ? allows(row.tenantId) : everyTenant;
    return all.filter((n) => {
      if (n.tenantId !== undefined) return allows(n.tenantId);
      const ticket = n.href.match(/^\/(incidents|changes|problems)\?id=([^&]+)/);
      if (ticket) {
        const rows = { incidents, changes, problems }[ticket[1] as "incidents"];
        return visible(rows.find((x) => x.id === ticket[2]));
      }
      const ci = n.href.match(/^\/cis\/([^/?]+)/);
      if (ci) return visible(cis.find((x) => x.id === ci[1]));
      return true;
    });
  }, [all, incidents, changes, problems, cis, allows, everyTenant]);
  const unread = items.filter((n) => !n.read).length;
  const markRead = (id?: string) => void markNotificationsRead(id).catch(() => undefined);
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={`${t("Notifications")}${ready ? `, ${unread} unread` : ""}`}
          />
        }
      >
        <Bell />
        {ready && unread > 0 && (
          <span className="absolute top-1 right-1 size-2 rounded-full bg-crit ring-2 ring-background" />
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] gap-0 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <span className="font-medium">{t("Notifications")}</span>
          <Button variant="link" size="sm" disabled={!unread} onClick={() => markRead()}>
            {t("Mark all read")}
          </Button>
        </div>
        <ul className="max-h-96 overflow-y-auto p-1">
          {items.slice(0, 12).map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => {
                  markRead(n.id);
                  // Only ever to a page of this app, whatever the notification says.
                  if (isInternalHref(n.href)) router.push(n.href);
                }}
                className="flex w-full gap-2.5 rounded-lg p-2 text-left hover:bg-muted focus-visible:outline-2"
              >
                <span
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    n.read ? "bg-muted-foreground/30" : DOT[n.severity],
                  )}
                />
                <span className="min-w-0">
                  <span className={cn("block text-sm", !n.read && "font-medium")}>{n.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{n.body}</span>
                  <span className="block text-xs text-muted-foreground">{fmtAgo(n.timestamp)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function TenantSwitcher() {
  const t = useT();
  const { active: tenantId, options: tenantOptions } = useTenant();
  const set = useSession((s) => s.set);
  const label = tenantOptions.find((x) => x.id === tenantId)?.name ?? t("All tenants");
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  aria-label={`${t("Tenant")}: ${label}`}
                  className={cn("px-2", tenantId !== "all" && "text-(--link)")}
                />
              }
            />
          }
        >
          <Building2 />
          <span className="hidden max-w-32 truncate 2xl:inline">{label}</span>
        </TooltipTrigger>
        <TooltipContent>
          {t("Tenant")}: {label}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("Tenant")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={tenantId}
            onValueChange={(v) => set({ tenantId: String(v) })}
          >
            <DropdownMenuRadioItem closeOnClick value="all">
              {t("All tenants")}
            </DropdownMenuRadioItem>
            {tenantOptions.map((x) => (
              <DropdownMenuRadioItem closeOnClick key={x.id} value={x.id}>
                {x.name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppHeader() {
  const t = useT();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const { user, canAny } = usePermissions();
  const ready = useSession((s) => s.ready);
  const setUi = useUi((s) => s.set);
  return (
    <header className="glass sticky top-2 z-20 flex h-15 items-center gap-1.5 px-3 backdrop-blur-xl sm:gap-2 sm:px-4">
      <SidebarTrigger className="-ml-1 shrink-0" />
      <Crumbs />
      <Link
        href="/settings"
        className="ml-1 hidden shrink-0 items-center gap-1 rounded-full border border-warn/35 bg-warn/10 px-2 py-0.5 text-[11px] font-medium text-warn focus-visible:outline-2 xl:inline-flex"
      >
        <FlaskConical className="size-3" />
        {t("Simulation mode")}
      </Link>
      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={() => setUi({ paletteOpen: true })}
          className="hidden h-8 w-44 items-center gap-2 rounded-lg border bg-muted/40 px-2.5 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 lg:flex 2xl:w-60"
        >
          <Search className="size-3.5" />
          {t("Search")}
          <kbd className="ml-auto font-mono text-[10px]">⌘K</kbd>
        </button>
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label={t("Search")}
          onClick={() => setUi({ paletteOpen: true })}
        >
          <Search />
        </Button>
        <span className="hidden sm:contents">
          <TenantSwitcher />
        </span>
        <NotificationBell />
        <Button
          variant="ghost"
          size="icon"
          aria-label="Toggle light or dark theme"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
          <Sun className="hidden dark:block" />
          <Moon className="dark:hidden" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="hidden sm:inline-flex"
          aria-label={t("Settings")}
          onClick={() => router.push("/settings")}
        >
          <Settings />
        </Button>
        {(!ready || canAny("create")) && (
          <Button
            className="h-9 rounded-xl px-2.5 sm:px-3.5"
            onClick={() => setUi({ ciForm: "new" })}
          >
            <Plus />
            <span className="hidden sm:inline">{t("Add CI")}</span>
          </Button>
        )}
        <UserMenu
          trigger={
            <button
              type="button"
              aria-label="Open user menu"
              className="ml-1 hidden rounded-full border focus-visible:outline-2 sm:block"
            >
              <Avatar className="size-8">
                <AvatarFallback className="bg-primary/25 text-xs font-medium">
                  {ready ? initials(user.name) : ""}
                </AvatarFallback>
              </Avatar>
            </button>
          }
        />
      </div>
    </header>
  );
}
