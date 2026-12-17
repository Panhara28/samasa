"use client";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/use-permissions";
import { useStartTour } from "@/hooks/use-start-tour";
import { GUIDES, GUIDE_MAP, type Guide, type GuideStep } from "@/lib/guide";
import { PAGES, type PageMeta } from "@/lib/nav";
import { useSession } from "@/stores/session";
import { useUi } from "@/stores/ui";

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const CARD_W = 352;
const PAD = 6;

/** First visible element for a step. `find` is "css" or "css::text". */
export function findTarget(find: string | undefined): HTMLElement | null {
  if (!find) return null;
  const [css, text] = find.split("::");
  for (const el of document.querySelectorAll<HTMLElement>(css)) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (
      !text ||
      (el.getAttribute("aria-label") ?? "").includes(text) ||
      (el.textContent ?? "").includes(text)
    )
      return el;
  }
  return null;
}

/** Bring the target into view, leaving room for the sticky header and, on phones, for the card below. */
function reveal(el: HTMLElement) {
  el.scrollIntoView({ block: "nearest", inline: "center" });
  if (el.closest("header, [data-slot=sidebar-content], [role=dialog]")) return;
  const r = el.getBoundingClientRect();
  const room = window.innerHeight - 90;
  const offset = window.innerWidth < 768 || r.height > room * 0.5 ? 90 : 90 + (room - r.height) / 3;
  window.scrollTo({ top: window.scrollY + r.top - offset });
}

/** Place the card beside the target without covering it. Falls back to the bottom-right corner. */
function place(box: Box, cardH: number): { left: number; top: number } {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const gap = 14;
  const left = Math.min(Math.max(12, box.x), W - CARD_W - 12);
  const top = Math.min(Math.max(84, box.y), H - cardH - 12);
  if (box.y + box.h + gap + cardH < H - 8) return { left, top: box.y + box.h + gap };
  if (box.y - gap - cardH > 8) return { left, top: box.y - gap - cardH };
  if (box.x + box.w + gap + CARD_W < W - 8) return { left: box.x + box.w + gap, top };
  if (box.x - gap - CARD_W > 8) return { left: box.x - gap - CARD_W, top };
  return { left: W - CARD_W - 24, top: H - cardH - 24 };
}

function StepCard({ guide, step, index }: { guide: Guide; step: GuideStep; index: number }) {
  const set = useUi((s) => s.set);
  const startTour = useStartTour();
  const { can } = usePermissions();
  const cardRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [cardH, setCardH] = useState(230);
  const [missing, setMissing] = useState(false);
  const usesQuery = guide.steps.some((x) => x.query !== undefined);
  const last = index === guide.steps.length - 1;
  const allowed = (g: Guide) => {
    const m: PageMeta | undefined =
      g.key === "basics" || g.key === "ciDetail" ? undefined : PAGES[g.key];
    return !m?.cap || can(m.cap);
  };
  const next = GUIDES.slice(GUIDES.indexOf(guide) + 1).find(allowed);

  // Open the tab or record this step talks about.
  useEffect(() => {
    if (!usesQuery) return;
    const query = step.query ? `?${step.query}` : "";
    if (window.location.search !== query)
      window.history.replaceState(null, "", window.location.pathname + query);
  }, [usesQuery, step]);

  // Follow the target while the page loads, scrolls or resizes.
  useEffect(() => {
    let frame = 0;
    let seen: HTMLElement | null = null;
    let previous = "";
    const started = performance.now();
    const tick = () => {
      const el = seen?.isConnected ? seen : findTarget(step.find);
      if (el && el !== seen) {
        seen = el;
        reveal(el);
        // A panel takes focus when it opens. Take it back so the arrow keys keep working.
        if (el.closest("[role=dialog]"))
          window.setTimeout(() => titleRef.current?.focus({ preventScroll: true }), 400);
      }
      if (el) {
        const r = el.getBoundingClientRect();
        const y = Math.max(4, r.top - PAD);
        const x = Math.max(4, r.left - PAD);
        const value: Box = {
          x,
          y,
          w: Math.min(window.innerWidth - 4, r.right + PAD) - x,
          h: Math.min(window.innerHeight - 4, r.bottom + PAD) - y,
        };
        const key = `${Math.round(x)},${Math.round(y)},${Math.round(value.w)},${Math.round(value.h)}`;
        if (key !== previous) {
          previous = key;
          setBox(value.h > 0 && value.w > 0 ? value : null);
          setMissing(false);
        }
      } else if (previous !== "none" && performance.now() - started > 3500) {
        previous = "none";
        setBox(null);
        setMissing(true);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [step]);

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setCardH(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  const go = (to: number) => set({ tour: { key: guide.key, step: to } });
  const end = () => set({ tour: null });
  const complete = () => {
    const s = useSession.getState();
    if (!s.toursDone.includes(guide.key)) s.set({ toursDone: [...s.toursDone, guide.key] });
  };
  const finish = () => {
    complete();
    end();
  };
  const pos = box ? place(box, cardH) : null;
  const wide = typeof window !== "undefined" && window.innerWidth >= 768;
  // On a phone the card sits at the bottom, or at the top when the target is down there.
  const dockTop =
    !wide &&
    box !== null &&
    box.y + box.h > window.innerHeight - cardH - 16 &&
    box.y > window.innerHeight * 0.4;

  return (
    <>
      {box ? (
        <div
          aria-hidden
          className="pointer-events-none fixed z-[70] rounded-2xl ring-2 ring-violet-400"
          style={{
            left: box.x,
            top: box.y,
            width: box.w,
            height: box.h,
            boxShadow: "0 0 0 200vmax rgb(0 0 0 / 0.55)",
          }}
        />
      ) : (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-[70] bg-black/55" />
      )}
      <section
        ref={cardRef}
        aria-label={`${guide.title} tour`}
        data-tour-card
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            end();
          } else if (e.key === "ArrowRight" && !last) go(index + 1);
          else if (e.key === "ArrowLeft" && index > 0) go(index - 1);
        }}
        className="pointer-events-auto fixed z-[71] rounded-2xl border bg-popover p-4 text-sm text-popover-foreground shadow-2xl max-md:inset-x-2 md:w-[22rem]"
        style={
          wide
            ? (pos ?? { left: "50%", top: "50%", transform: "translate(-50%, -50%)" })
            : dockTop
              ? { top: 8 }
              : { bottom: 8 }
        }
      >
        <div className="mb-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {guide.title} · {index + 1} of {guide.steps.length}
          </span>
          <Button variant="ghost" size="icon-xs" aria-label="End tour" onClick={end}>
            <X />
          </Button>
        </div>
        <h2 ref={titleRef} tabIndex={-1} className="mb-1 text-base font-medium outline-none">
          {step.title}
        </h2>
        <p className="leading-relaxed text-muted-foreground">{step.text}</p>
        {missing && (
          <p className="mt-2 rounded-lg border border-warn/30 bg-warn/10 px-2.5 py-1.5 text-xs text-warn">
            This part is not on screen right now. Your role, your filters or a small screen can hide
            it.
          </p>
        )}
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div
            className="h-full rounded-full bg-primary"
            style={{ width: `${((index + 1) / guide.steps.length) * 100}%` }}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" size="sm" disabled={index === 0} onClick={() => go(index - 1)}>
            <ArrowLeft />
            Back
          </Button>
          {!last ? (
            <Button size="sm" onClick={() => go(index + 1)}>
              Next
              <ArrowRight />
            </Button>
          ) : (
            <span className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={finish}>
                <Check />
                Finish
              </Button>
              {next && (
                <Button
                  size="sm"
                  onClick={() => {
                    complete();
                    startTour(next.key);
                  }}
                >
                  Next: {next.title}
                  <ArrowRight />
                </Button>
              )}
            </span>
          )}
        </div>
      </section>
    </>
  );
}

/** On-screen tour. The page stays usable, so people can try each control while they read about it. */
export function Tour() {
  const tour = useUi((s) => s.tour);
  const set = useUi((s) => s.set);
  const pathname = usePathname();
  const ready = useSession((s) => s.ready);
  const arrived = useRef<string | null>(null);
  const guide = tour ? GUIDE_MAP[tour.key] : null;
  const here = guide
    ? guide.key === "ciDetail"
      ? /^\/cis\/./.test(pathname)
      : pathname === guide.href
    : false;

  // End the tour when someone leaves its page.
  useEffect(() => {
    if (!tour) {
      arrived.current = null;
      return;
    }
    if (here) arrived.current = tour.key;
    else if (arrived.current === tour.key) set({ tour: null });
  }, [tour, here, set]);

  if (!tour || !guide || !here || !ready) return null;
  return (
    <StepCard
      key={`${guide.key}-${tour.step}`}
      guide={guide}
      step={guide.steps[tour.step]}
      index={tour.step}
    />
  );
}
