"use client";
import { useRouter } from "next/navigation";
import { useCallback, useMemo } from "react";
import { PAGES } from "@/lib/nav";
import { PHASES, TASKS, TASK_MAP, type SetupTask } from "@/lib/setup";
import { useDb } from "@/stores/db";
import { useSession, type SetupState } from "@/stores/session";

export const taskHref = (t: SetupTask) => t.href ?? PAGES[t.page].href;

/** Progress through the first setup, worked out from the live data. */
export function useSetup() {
  const router = useRouter();
  const setup = useSession((s) => s.setup);
  const set = useSession((s) => s.set);
  const db = useDb((s) => s.db);
  const done = useMemo(
    () =>
      new Set(
        setup
          ? TASKS.filter((t) =>
              t.check ? t.check(db, setup.startedAt) : setup.done.includes(t.id),
            ).map((t) => t.id)
          : [],
      ),
    [db, setup],
  );
  const skipped = useMemo(
    () => new Set(setup?.skipped.filter((id) => !done.has(id)) ?? []),
    [setup, done],
  );
  // Always starts from the latest state, because Skip changes it twice in one click.
  const patch = useCallback(
    (p: Partial<SetupState> | ((now: SetupState) => Partial<SetupState>)) => {
      const now = useSession.getState().setup;
      if (now) set({ setup: { ...now, ...(typeof p === "function" ? p(now) : p) } });
    },
    [set],
  );
  const current = TASK_MAP[setup?.current ?? ""] ?? TASKS[0];
  const i = TASKS.indexOf(current);
  const left = (t: SetupTask) => t.id !== current.id && !done.has(t.id) && !skipped.has(t.id);
  const next = TASKS.slice(i + 1).find(left) ?? TASKS.find(left);
  const open = (t: SetupTask) => {
    patch((now) => ({ current: t.id, open: true, skipped: now.skipped.filter((x) => x !== t.id) }));
    router.push(taskHref(t));
  };
  return {
    setup,
    done,
    skipped,
    current,
    next,
    patch,
    open,
    phase: PHASES.findIndex((p) => p.tasks.includes(current)),
    missing: (t: SetupTask) => t.after.filter((id) => !done.has(id)).map((id) => TASK_MAP[id]),
    toggle: (t: SetupTask) =>
      patch((now) => ({
        done: now.done.includes(t.id) ? now.done.filter((x) => x !== t.id) : [...now.done, t.id],
      })),
    skip: (t: SetupTask) =>
      patch((now) => ({ skipped: [...now.skipped.filter((x) => x !== t.id), t.id] })),
    finished:
      setup !== null &&
      TASKS.every((t) => done.has(t.id) || (t.need !== "Required" && skipped.has(t.id))),
    requiredLeft: TASKS.filter((t) => t.need === "Required" && !done.has(t.id)).length,
  };
}
