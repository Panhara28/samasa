"use client";
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Minus,
  Play,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/icon";
import { ConfirmButton } from "@/components/cmdb/controls";
import { NeedBadge, TaskBody } from "@/components/cmdb/setup-task";
import { LoadingState } from "@/components/cmdb/states";
import { PageActions } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSetup } from "@/hooks/use-setup";
import { PAGES } from "@/lib/nav";
import { PHASES, TASKS, type SetupTask } from "@/lib/setup";
import { cn } from "@/lib/utils";
import { useDb } from "@/stores/db";
import { useSession } from "@/stores/session";

const FLOW = [
  ["users", "People", "own the records"],
  ["shapes", "Types", "decide the fields"],
  ["boxes", "CIs", "are the records"],
  ["waypoints", "Links", "join them up"],
  ["briefcase", "Services", "add a purpose"],
  ["siren", "Tickets", "use all of it"],
  ["file-chart-column", "Reports", "prove it works"],
] as const;
const READY = [
  "Names, emails and jobs of the people who will help",
  "A list of your equipment, in Excel if you have one",
  "The names of your most important services",
  "One sentence on what you will track first. Start small, with one service.",
];
const STORY: [string, string, string][] = [
  [
    "Incidents",
    "Users say the shop is slow. Helpdesk opens a ticket and links shop-db-01.",
    "Needs: people, inventory",
  ],
  [
    "CI record",
    "The record shows who owns the database, its version and any earlier tickets.",
    "Needs: owners, complete data",
  ],
  [
    "Service Map",
    "The links lead up from the database to shop-web and then to the Online Shop. You know who to warn.",
    "Needs: links, services",
  ],
  [
    "Changes",
    "An upgrade is planned. Impact analysis follows the same links and gives a risk score before anyone approves it.",
    "Needs: links, services, an approver",
  ],
  [
    "Audit Trail",
    "After the upgrade, the owner updates the version. The old and new values are kept.",
    "Needs: owners",
  ],
  [
    "Governance",
    "The change counts as updated in time, so your compliance figure goes up.",
    "Needs: all of the above",
  ],
];

function TaskRow({
  task,
  n,
  expanded,
  onToggle,
}: {
  task: SetupTask;
  n: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  const { setup, done, skipped, current, missing, open, toggle, skip, patch } = useSetup();
  const isDone = done.has(task.id);
  const isSkipped = skipped.has(task.id);
  const meta = PAGES[task.page];
  const active = setup !== null && current.id === task.id && !isDone;
  return (
    <li
      className={cn("rounded-xl border", active && "border-primary/60", expanded && "bg-muted/20")}
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="flex w-full items-center gap-3 rounded-xl p-3 text-left hover:bg-muted/40 focus-visible:outline-2"
      >
        <span
          className={cn(
            "grid size-7 shrink-0 place-items-center rounded-full border text-xs font-medium tabular-nums",
            isDone && "border-ok/50 bg-ok/15 text-ok",
            active && "border-primary bg-primary text-primary-foreground",
          )}
        >
          {isDone ? (
            <Check className="size-4" aria-label="Done" />
          ) : isSkipped ? (
            <Minus className="size-4" aria-label="Skipped" />
          ) : (
            n
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block font-medium", isSkipped && "text-muted-foreground")}>
            {task.title}
          </span>
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Icon name={meta.icon} className="size-3.5" />
            {meta.title}
          </span>
        </span>
        <NeedBadge need={task.need} />
        <ChevronDown
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform",
            expanded && "rotate-180",
          )}
        />
      </button>
      {expanded && (
        <div className="flex flex-col gap-4 px-3 pb-4 sm:pr-6 sm:pl-13">
          <TaskBody task={task} missing={setup ? missing(task) : []} isDone={isDone} />
          {!isDone && (
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Result: </span>
              {task.result}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {setup && !isDone && (
              <Button size="sm" onClick={() => open(task)}>
                Start this task
                <ArrowRight />
              </Button>
            )}
            {setup && !task.check && (
              <Button size="sm" variant="outline" onClick={() => toggle(task)}>
                <Check />
                {isDone ? "Mark as not done" : "Mark as done"}
              </Button>
            )}
            {setup &&
              !isDone &&
              task.need !== "Required" &&
              (isSkipped ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => patch({ skipped: setup.skipped.filter((x) => x !== task.id) })}
                >
                  Bring back
                </Button>
              ) : (
                <Button size="sm" variant="outline" onClick={() => skip(task)}>
                  Skip
                </Button>
              ))}
            <Button
              size="sm"
              variant="ghost"
              nativeButton={false}
              render={<Link href={`/guide?m=${task.page}`} />}
            >
              <BookOpen />
              Full tutorial
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

export function SetupView() {
  const ready = useSession((s) => s.ready);
  const set = useSession((s) => s.set);
  const reset = useDb((s) => s.reset);
  const startEmpty = useDb((s) => s.startEmpty);
  const { setup, done, skipped, current, open, finished, requiredLeft } = useSetup();
  const [expanded, setExpanded] = useState<string | null | undefined>(undefined);
  if (!ready) return <LoadingState variant="cards" />;
  const shown = expanded === undefined ? (setup && !finished ? current.id : null) : expanded;
  const upNext =
    !done.has(current.id) && !skipped.has(current.id)
      ? current
      : TASKS.find((t) => !done.has(t.id) && !skipped.has(t.id));
  const begin = () => {
    startEmpty();
    set({
      userId: "U-01",
      tenantId: "all",
      simulateErrors: false,
      setup: {
        startedAt: new Date().toISOString(),
        current: TASKS[0].id,
        done: [],
        skipped: [],
        open: true,
      },
    });
    setExpanded(undefined);
    toast.success("Empty system ready", { description: "Start with the first task." });
  };
  const restore = () => {
    reset();
    set({ userId: "U-01", tenantId: "all", setup: null });
    setExpanded(undefined);
    toast.success("Sample data is back");
  };
  const starter = (
    <ConfirmButton
      destructive={setup !== null}
      variant={setup ? "ghost" : "default"}
      title={setup ? "Start again from empty?" : "Start with an empty system?"}
      text="All records in this browser are replaced by an empty system. You can bring the sample data back at any time, but not the changes you made."
      confirmLabel="Start empty"
      onConfirm={begin}
    >
      {setup ? <RotateCcw /> : <Play />}
      {setup ? "Start again" : "Start with an empty system"}
    </ConfirmButton>
  );
  return (
    <>
      {setup && (
        <PageActions>
          {starter}
          <ConfirmButton
            variant="outline"
            destructive={false}
            title="Bring back the sample data?"
            text="The records you added during setup are replaced by the original sample data."
            confirmLabel="Bring back"
            onConfirm={restore}
          >
            Exit and load sample data
          </ConfirmButton>
        </PageActions>
      )}
      <div
        className={cn(
          "glass flex flex-wrap items-center justify-between gap-5 p-5",
          finished && "border-ok/40!",
        )}
      >
        {!setup && (
          <>
            <div className="max-w-prose">
              <h2 className="text-lg font-semibold">Set up a CMDB from nothing</h2>
              <p className="mt-1 leading-relaxed text-muted-foreground">
                You will build an Online Shop: its people, equipment, links and first tickets. A
                coach stays on screen, ticks off each task and explains what changed. You can also
                just read the plan below.
              </p>
            </div>
            {starter}
          </>
        )}
        {setup && finished && (
          <div className="max-w-prose">
            <h2 className="text-lg font-semibold">Setup complete</h2>
            <p className="mt-1 leading-relaxed text-muted-foreground">
              You have filled in every part the system depends on. Read the story below to see how
              the parts work together, then load the sample data to explore a full system. Your data
              quality score is still low because the imported records have no technical details yet.
              Filling those in is normal work after a setup.
            </p>
          </div>
        )}
        {setup && !finished && (
          <>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold">
                {done.size} of {TASKS.length} tasks done
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {requiredLeft
                  ? `${requiredLeft} required ${requiredLeft === 1 ? "task" : "tasks"} left`
                  : "All required tasks are done"}
                {skipped.size > 0 && `, ${skipped.size} skipped`}
              </p>
              <div
                className="mt-3 h-1.5 max-w-xl overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-label="Setup progress"
                aria-valuemin={0}
                aria-valuemax={TASKS.length}
                aria-valuenow={done.size}
              >
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${(done.size / TASKS.length) * 100}%` }}
                />
              </div>
            </div>
            {upNext && (
              <Button onClick={() => open(upNext)}>
                {done.size ? "Continue" : "Begin"}: {upNext.title}
                <ArrowRight />
              </Button>
            )}
          </>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Why this order</CardTitle>
          <CardDescription>
            Each part needs the one before it. Skip one, and the next has nothing to work with.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="flex flex-col gap-1 lg:flex-row lg:items-stretch">
            {FLOW.map(([icon, name, text], i) => (
              <li key={name} className="flex flex-col gap-1 lg:flex-1 lg:flex-row lg:items-center">
                <span className="flex flex-1 items-center gap-3 rounded-xl border bg-muted/30 px-3 py-2.5 lg:flex-col lg:items-start lg:gap-1">
                  <Icon name={icon} className="size-4 text-(--link)" />
                  <span>
                    <span className="block text-sm font-medium">{name}</span>
                    <span className="block text-xs text-muted-foreground">{text}</span>
                  </span>
                </span>
                {i < FLOW.length - 1 && (
                  <>
                    <ArrowRight
                      className="hidden size-4 shrink-0 text-muted-foreground lg:block"
                      aria-hidden
                    />
                    <ArrowDown
                      className="ml-3 size-4 text-muted-foreground lg:hidden"
                      aria-hidden
                    />
                  </>
                )}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      {!setup && (
        <Card>
          <CardHeader>
            <CardTitle>Have these ready for a real setup</CardTitle>
            <CardDescription>
              For practice you need nothing. Example values are provided.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid list-outside list-disc gap-x-8 gap-y-1.5 pl-5 md:grid-cols-2">
              {READY.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {PHASES.map((p, i) => {
        const count = p.tasks.filter((t) => done.has(t.id)).length;
        return (
          <Card key={p.title}>
            <CardHeader>
              <CardTitle className="flex items-baseline justify-between gap-3">
                <span>
                  Phase {i + 1}: {p.title}
                </span>
                {setup && (
                  <span className="text-sm font-normal text-muted-foreground tabular-nums">
                    {count} of {p.tasks.length}
                  </span>
                )}
              </CardTitle>
              <CardDescription>{p.goal}</CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="flex flex-col gap-2">
                {p.tasks.map((t) => (
                  <TaskRow
                    key={t.id}
                    task={t}
                    n={TASKS.indexOf(t) + 1}
                    expanded={shown === t.id}
                    onToggle={() => setExpanded(shown === t.id ? null : t.id)}
                  />
                ))}
              </ol>
            </CardContent>
          </Card>
        );
      })}

      <Card>
        <CardHeader>
          <CardTitle>How it all works together</CardTitle>
          <CardDescription>
            One slow database, from the first complaint to the final report.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="flex flex-col">
            {STORY.map(([where, text, needs], i) => (
              <li key={where} className="relative flex gap-4 pb-5 last:pb-0">
                {i < STORY.length - 1 && (
                  <span aria-hidden className="absolute top-8 bottom-1 left-3.5 w-px bg-border" />
                )}
                <span className="grid size-7 shrink-0 place-items-center rounded-full border bg-muted text-xs font-medium">
                  {i + 1}
                </span>
                <div className="max-w-prose">
                  <p className="leading-7 font-medium">{where}</p>
                  <p className="leading-relaxed text-muted-foreground">{text}</p>
                  <p className="mt-0.5 text-xs text-(--link)">{needs}</p>
                </div>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </>
  );
}
