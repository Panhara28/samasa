"use client";
import { Footprints, ShieldX } from "lucide-react";
import { createContext, Suspense, useContext, useState } from "react";
import { createPortal } from "react-dom";
import { EmptyState, LoadingState } from "@/components/cmdb/states";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { usePermissions } from "@/hooks/use-permissions";
import { useStartTour } from "@/hooks/use-start-tour";
import type { GuideKey } from "@/lib/guide";
import { useT } from "@/lib/i18n";
import { PAGES, type PageKey, type PageMeta } from "@/lib/nav";
import { useSession } from "@/stores/session";

const SlotContext = createContext<HTMLElement | null>(null);
const PRIORITY = { M: "Must have", S: "Should have", O: "Optional" } as const;

/** Standard page frame: title, description, requirement badges and an action slot. */
export function PageShell({
  page,
  title,
  description,
  guide,
  children,
}: {
  page: PageKey;
  title?: string;
  description?: string;
  /** Tour to offer when it differs from the page key. */ guide?: GuideKey;
  children: React.ReactNode;
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const meta: PageMeta = PAGES[page];
  const t = useT();
  const startTour = useStartTour();
  const tourKey = guide ?? (page === "guide" || page === "setup" ? null : page);
  const ready = useSession((s) => s.ready);
  const { can, role } = usePermissions();
  const denied = ready && meta.cap && !can(meta.cap);
  return (
    <SlotContext.Provider value={slot}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-1 pt-1">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="text-xl font-semibold tracking-tight text-balance">
                {title ?? t(meta.title)}
              </h1>
              <span className="flex flex-wrap gap-1">
                {meta.reqs.map((r) => (
                  <Tooltip key={r.id}>
                    <TooltipTrigger
                      render={
                        <span
                          tabIndex={0}
                          className="rounded-full border px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted-foreground focus-visible:outline-2"
                        />
                      }
                    >
                      {r.id} [{r.priority}]
                    </TooltipTrigger>
                    <TooltipContent>
                      Requirement {r.id}: {PRIORITY[r.priority]}
                    </TooltipContent>
                  </Tooltip>
                ))}
              </span>
              {tourKey && ready && !denied && (
                <Button
                  variant="ghost"
                  size="xs"
                  className="text-(--link) print:hidden"
                  onClick={() => startTour(tourKey)}
                >
                  <Footprints />
                  {t("Take a tour")}
                </Button>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {description ?? t(meta.description)}
            </p>
          </div>
          <div ref={setSlot} className="flex flex-wrap items-center gap-2" />
        </div>
        {denied ? (
          <EmptyState
            icon={ShieldX}
            title="Your role cannot open this page"
            text={`You are signed in as ${role.name}. Switch role from the user menu to see it.`}
          />
        ) : (
          <Suspense fallback={<LoadingState />}>{children}</Suspense>
        )}
      </div>
    </SlotContext.Provider>
  );
}

/** Renders buttons into the page header from anywhere inside the page. */
export function PageActions({ children }: { children: React.ReactNode }) {
  const slot = useContext(SlotContext);
  return slot ? createPortal(children, slot) : null;
}
