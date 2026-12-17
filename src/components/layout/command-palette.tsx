"use client";
import { FileDown, Moon, Plus, RadioTower, Siren } from "lucide-react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/icon";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { usePermissions } from "@/hooks/use-permissions";
import { useT } from "@/lib/i18n";
import { PAGES, type PageMeta } from "@/lib/nav";
import { useDb } from "@/stores/db";
import { useSession } from "@/stores/session";
import { useUi } from "@/stores/ui";

export function CommandPalette() {
  const open = useUi((s) => s.paletteOpen);
  const set = useUi((s) => s.set);
  const router = useRouter();
  const t = useT();
  const { resolvedTheme, setTheme } = useTheme();
  const { can, canAny, canType } = usePermissions();
  const cis = useDb((s) => s.db.cis);
  const types = useDb((s) => s.db.ciTypes);
  const tenantId = useSession((s) => s.tenantId);
  const [q, setQ] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        set({ paletteOpen: !useUi.getState().paletteOpen });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [set]);

  const term = q.trim().toLowerCase();
  const hits = useMemo(
    () =>
      term
        ? cis
            .filter(
              (c) =>
                (tenantId === "all" || c.tenantId === tenantId) &&
                canType("view", c.typeId) &&
                `${c.name} ${c.id} ${c.ipAddress}`.toLowerCase().includes(term),
            )
            .slice(0, 8)
        : [],
    [cis, term, tenantId, canType],
  );
  const pages = Object.values(PAGES).filter(
    (p: PageMeta) =>
      (!p.cap || can(p.cap)) &&
      (!term || `${p.title} ${t(p.title)} ${p.description}`.toLowerCase().includes(term)),
  );
  const run = (fn: () => void) => () => {
    set({ paletteOpen: false });
    setQ("");
    fn();
  };
  const actions = [
    { label: "Add CI", icon: Plus, show: canAny("create"), run: () => set({ ciForm: "new" }) },
    {
      label: "New incident",
      icon: Siren,
      show: can("tickets"),
      run: () => router.push("/incidents?new=1"),
    },
    {
      label: "New change",
      icon: Plus,
      show: can("tickets"),
      run: () => router.push("/changes?new=1"),
    },
    {
      label: "Run scan",
      icon: RadioTower,
      show: can("discovery"),
      run: () => router.push("/discovery"),
    },
    {
      label: "Export inventory",
      icon: FileDown,
      show: true,
      run: () => router.push("/import-export?tab=export"),
    },
    {
      label: "Toggle theme",
      icon: Moon,
      show: true,
      run: () => setTheme(resolvedTheme === "dark" ? "light" : "dark"),
    },
  ].filter((a) => a.show && (!term || `${a.label} ${t(a.label)}`.toLowerCase().includes(term)));

  return (
    <CommandDialog
      open={open}
      onOpenChange={(o) => set({ paletteOpen: o })}
      className="sm:max-w-xl"
      title="Search"
      description="Search CIs, pages and actions"
    >
      <Command shouldFilter={false}>
        <CommandInput value={q} onValueChange={setQ} placeholder="Search CIs, pages and actions…" />
        <CommandList className="max-h-96">
          <CommandEmpty>Nothing matches “{q}”.</CommandEmpty>
          {hits.length > 0 && (
            <CommandGroup heading="Configuration items">
              {hits.map((c) => (
                <CommandItem
                  key={c.id}
                  value={c.id}
                  onSelect={run(() => router.push(`/cis/${c.id}`))}
                >
                  <Icon name={types.find((x) => x.id === c.typeId)?.icon ?? "box"} />
                  {c.name}
                  <span className="ml-auto font-mono text-xs text-muted-foreground">
                    {c.ipAddress || c.id}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {actions.length > 0 && (
            <CommandGroup heading="Actions">
              {actions.map((a) => (
                <CommandItem key={a.label} value={`action-${a.label}`} onSelect={run(a.run)}>
                  <a.icon />
                  {t(a.label)}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {pages.length > 0 && (
            <CommandGroup heading="Pages">
              {pages.map((p) => (
                <CommandItem
                  key={p.href}
                  value={`page-${p.href}`}
                  onSelect={run(() => router.push(p.href))}
                >
                  <Icon name={p.icon} />
                  {t(p.title)}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
