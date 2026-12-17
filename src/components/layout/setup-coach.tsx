"use client";
import { ArrowRight, Check, ListChecks, Minus } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { NeedBadge, TaskBody } from "@/components/cmdb/setup-task";
import { Button } from "@/components/ui/button";
import { taskHref, useSetup } from "@/hooks/use-setup";
import { PAGES } from "@/lib/nav";
import { PHASES, TASKS } from "@/lib/setup";
import { useSession } from "@/stores/session";
import { useUi } from "@/stores/ui";

/** Stays on screen during the first setup, so the instructions sit next to the form being filled in. */
export function SetupCoach() {
  const pathname = usePathname();
  const router = useRouter();
  const ready = useSession((s) => s.ready);
  const touring = useUi((s) => s.tour !== null);
  const { setup, current, done, skipped, next, phase, missing, patch, open, toggle, skip } =
    useSetup();
  if (!ready || !setup || touring || pathname === PAGES.setup.href) return null;
  const isDone = done.has(current.id);
  const handled = done.size + skipped.size;
  const base = taskHref(current).split("?")[0];
  const here = base === "/" ? pathname === "/" : pathname.startsWith(base);

  if (!setup.open)
    return (
      <Button
        data-setup-coach
        className="fixed right-4 bottom-4 z-40 h-10 rounded-full px-4 shadow-xl print:hidden"
        onClick={() => patch({ open: true })}
      >
        <ListChecks />
        Setup {done.size} of {TASKS.length}
      </Button>
    );
  return (
    <section
      data-setup-coach="open"
      aria-label="Setup coach"
      className="fixed right-2 bottom-2 z-40 flex max-h-[50svh] w-[21rem] flex-col rounded-2xl border bg-popover text-popover-foreground shadow-2xl max-sm:left-2 max-sm:w-auto xl:max-h-[calc(100svh-6rem)] print:hidden"
    >
      <header className="border-b p-3.5 pb-3">
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            Phase {phase + 1}: {PHASES[phase].title}
          </span>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Minimise setup coach"
            onClick={() => patch({ open: false })}
          >
            <Minus />
          </Button>
        </div>
        <h2 className="mt-1 flex items-start justify-between gap-2 font-medium">
          <span>{current.title}</span>
          <NeedBadge need={current.need} />
        </h2>
        <div
          className="mt-2.5 h-1 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={0}
          aria-valuemax={TASKS.length}
          aria-valuenow={handled}
        >
          <div
            className="h-full rounded-full bg-primary transition-[width]"
            style={{ width: `${(handled / TASKS.length) * 100}%` }}
          />
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
        <TaskBody task={current} missing={missing(current)} isDone={isDone} />
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t p-3">
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href={PAGES.setup.href} />}
        >
          All tasks
        </Button>
        <span className="flex gap-2">
          {!isDone && current.need !== "Required" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                skip(current);
                if (next) open(next);
                else router.push(PAGES.setup.href);
              }}
            >
              Skip
            </Button>
          )}
          {!isDone && !here && (
            <Button size="sm" onClick={() => open(current)}>
              Go to {PAGES[current.page].title}
            </Button>
          )}
          {!isDone && here && !current.check && (
            <Button size="sm" onClick={() => toggle(current)}>
              <Check />
              Mark as done
            </Button>
          )}
          {isDone &&
            (next ? (
              <Button size="sm" onClick={() => open(next)}>
                Next task
                <ArrowRight />
              </Button>
            ) : (
              <Button size="sm" nativeButton={false} render={<Link href={PAGES.setup.href} />}>
                See the result
                <ArrowRight />
              </Button>
            ))}
        </span>
      </footer>
    </section>
  );
}
