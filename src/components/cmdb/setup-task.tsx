"use client";
import { Check, Download, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { runAction } from "@/lib/actions";
import { getDb } from "@/lib/api";
import { downloadFile } from "@/lib/export";
import { useTenant } from "@/hooks/use-tenant";
import { practiceCsv, type SetupTask } from "@/lib/setup";
import { cn } from "@/lib/utils";

const TONE = {
  Required: "border-primary/50 bg-primary/15",
  Recommended: "border-border",
  Optional: "border-border text-muted-foreground",
} as const;
export const NeedBadge = ({ need }: { need: SetupTask["need"] }) => (
  <span
    className={cn("shrink-0 rounded-full border px-2 py-0.5 text-[11px] leading-none", TONE[need])}
  >
    {need}
  </span>
);

/** The instructions for one task. Shared by the plan page and the coach. */
export function TaskBody({
  task,
  missing,
  isDone,
}: {
  task: SetupTask;
  missing: SetupTask[];
  isDone: boolean;
}) {
  const { seesUser } = useTenant();
  return (
    <div className="flex flex-col gap-3 text-sm leading-relaxed">
      <p className="text-muted-foreground">{task.why}</p>
      {!isDone && missing.length > 0 && (
        <p className="flex gap-2 rounded-lg border border-warn/30 bg-warn/10 px-2.5 py-1.5 text-xs text-warn">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>Do this first: {missing.map((m) => m.title).join(", ")}.</span>
        </p>
      )}
      <ol className="list-outside list-decimal space-y-1 pl-5">
        {task.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {task.example && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg border bg-muted/30 p-2.5 text-xs">
          <dt className="col-span-2 text-muted-foreground">Example values</dt>
          {task.example.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="max-w-36 text-muted-foreground">{k}</dt>
              <dd className="break-words">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {task.practiceFile && (
        <Button
          variant="outline"
          size="sm"
          className="w-fit"
          onClick={() =>
            void runAction(
              async () =>
                downloadFile(
                  "online-shop-practice.csv",
                  practiceCsv({ ...getDb(), users: getDb().users.filter(seesUser) }),
                ),
              "Practice file downloaded",
              "online-shop-practice.csv",
            )
          }
        >
          <Download />
          Download practice file
        </Button>
      )}
      {isDone && (
        <p
          role="status"
          className="flex gap-2 rounded-lg border border-ok/30 bg-ok/10 px-2.5 py-2 text-xs"
        >
          <Check className="mt-0.5 size-3.5 shrink-0 text-ok" />
          <span>
            <span className="font-medium">What just happened: </span>
            {task.result}
          </span>
        </p>
      )}
    </div>
  );
}
