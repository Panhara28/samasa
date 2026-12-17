"use client";
import { ArrowRight, Bell, Check, GitBranch, Play, Plus, Trash2, X, Zap } from "lucide-react";
import { useState } from "react";
import { ConfirmButton, FormRow, SimpleSelect, UserName } from "@/components/cmdb/controls";
import { EmptyState, Resource } from "@/components/cmdb/states";
import { StatusBadge } from "@/components/cmdb/status";
import { PageActions } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import { approvalsApi, mutate, newId, nowIso, workflowsApi } from "@/lib/api";
import { fmtAgo } from "@/lib/format";
import type { Database, Workflow, WorkflowStep } from "@/types";

const KEYS = ["workflows", "approvals", "users"] as const;
const KIND = {
  trigger: { icon: Zap, label: "When" },
  condition: { icon: GitBranch, label: "Only if" },
  notify: { icon: Bell, label: "Notify" },
  approve: { icon: Check, label: "Approval" },
  action: { icon: Play, label: "Then" },
} as const;
const blank = (): WorkflowStep[] => [
  { id: newId("ST"), kind: "trigger", label: "New CI created" },
  { id: newId("ST"), kind: "approve", label: "CMDB Manager approves" },
];

function Flow({ steps }: { steps: WorkflowStep[] }) {
  return (
    <ol className="flex flex-wrap items-center gap-2">
      {steps.map((s, i) => {
        const k = KIND[s.kind];
        return (
          <li key={s.id} className="flex items-center gap-2">
            <span className="flex items-center gap-2.5 rounded-xl border bg-muted/30 px-3 py-2">
              <k.icon className="size-4 text-(--link)" aria-hidden />
              <span>
                <span className="block text-[11px] text-muted-foreground">{k.label}</span>
                <span className="block text-sm">{s.label}</span>
              </span>
            </span>
            {i < steps.length - 1 && (
              <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
            )}
          </li>
        );
      })}
    </ol>
  );
}
function Workflows({ data }: { data: Pick<Database, (typeof KEYS)[number]> }) {
  const url = useUrlState();
  const { can, user } = usePermissions();
  const admin = can("admin") || can("approve");
  const [draft, setDraft] = useState<{ name: string; steps: WorkflowStep[] } | null>(null);
  const pending = data.approvals.filter((a) => a.status === "Pending");
  const run = (w: Workflow) =>
    void runAction(
      () =>
        mutate((db) => ({
          workflows: db.workflows.map((x) =>
            x.id === w.id ? { ...x, runs: x.runs + 1, lastRun: nowIso() } : x,
          ),
          ...(w.steps.some((s) => s.kind === "approve")
            ? {
                approvals: [
                  {
                    id: newId("APR"),
                    workflowId: w.id,
                    title: `Test run of ${w.name}`,
                    requesterId: user.id,
                    status: "Pending" as const,
                    createdAt: nowIso(),
                  },
                  ...db.approvals,
                ],
              }
            : {}),
        })),
      "Test run finished",
      w.steps.some((s) => s.kind === "approve")
        ? "An approval is waiting in the inbox."
        : undefined,
    );
  const create = () => {
    if (!draft) return;
    void runAction(
      () =>
        workflowsApi.create({
          id: newId("WF"),
          name: draft.name.trim(),
          description: "Custom workflow",
          enabled: true,
          steps: draft.steps,
          runs: 0,
          lastRun: nowIso(),
        }),
      "Workflow created",
      draft.name,
    );
    setDraft(null);
  };
  const step = (i: number, p: Partial<WorkflowStep>) =>
    draft &&
    setDraft({ ...draft, steps: draft.steps.map((s, k) => (k === i ? { ...s, ...p } : s)) });
  return (
    <>
      {admin && (
        <PageActions>
          <Button onClick={() => setDraft({ name: "", steps: blank() })}>
            <Plus />
            New workflow
          </Button>
        </PageActions>
      )}
      <Tabs
        value={url.get("tab", "workflows")}
        onValueChange={(v) => url.set({ tab: String(v) })}
        className="gap-4"
      >
        <TabsList>
          <TabsTrigger value="workflows" className="px-4">
            Workflows
          </TabsTrigger>
          <TabsTrigger value="inbox" className="px-4">
            Approvals inbox <span className="text-xs tabular-nums">{pending.length}</span>
          </TabsTrigger>
        </TabsList>
        <TabsContent value="workflows" className="flex flex-col gap-3">
          {data.workflows.map((w) => (
            <Card key={w.id}>
              <CardHeader>
                <CardTitle>{w.name}</CardTitle>
                <CardDescription>
                  {w.description}. {w.runs} runs, last {fmtAgo(w.lastRun)}.
                </CardDescription>
                {admin && (
                  <CardAction className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!w.enabled}
                      onClick={() => run(w)}
                    >
                      <Play />
                      Test run
                    </Button>
                    <ConfirmButton
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Delete ${w.name}`}
                      title={`Delete ${w.name}?`}
                      text="Approvals already in the inbox stay there."
                      onConfirm={() =>
                        void runAction(() => workflowsApi.remove(w.id), "Workflow deleted", w.name)
                      }
                    >
                      <Trash2 />
                    </ConfirmButton>
                    <Switch
                      aria-label={`${w.name} enabled`}
                      checked={w.enabled}
                      onCheckedChange={(v) =>
                        void runAction(
                          () => workflowsApi.update(w.id, { enabled: v }),
                          v ? "Workflow on" : "Workflow off",
                          w.name,
                        )
                      }
                    />
                  </CardAction>
                )}
              </CardHeader>
              <CardContent>
                <Flow steps={w.steps} />
              </CardContent>
            </Card>
          ))}
        </TabsContent>
        <TabsContent value="inbox">
          {data.approvals.length ? (
            <Card>
              <CardContent>
                {data.approvals.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b py-3 last:border-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{a.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {data.workflows.find((w) => w.id === a.workflowId)?.name ??
                          "Deleted workflow"}
                        , asked by <UserName id={a.requesterId} /> {fmtAgo(a.createdAt)}
                      </p>
                    </div>
                    {a.status === "Pending" && can("approve") ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void runAction(
                              () => approvalsApi.update(a.id, { status: "Rejected" }),
                              "Request rejected",
                              a.title,
                            )
                          }
                        >
                          <X />
                          Reject
                        </Button>
                        <Button
                          size="sm"
                          onClick={() =>
                            void runAction(
                              () => approvalsApi.update(a.id, { status: "Approved" }),
                              "Request approved",
                              a.title,
                            )
                          }
                        >
                          <Check />
                          Approve
                        </Button>
                      </>
                    ) : (
                      <StatusBadge value={a.status} />
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : (
            <EmptyState title="Nothing waiting for you" />
          )}
        </TabsContent>
      </Tabs>
      <Dialog
        open={draft !== null}
        onOpenChange={(o) => {
          if (!o) setDraft(null);
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>New workflow</DialogTitle>
          </DialogHeader>
          {draft && (
            <div className="flex flex-col gap-3">
              <FormRow label="Name" required>
                {(id) => (
                  <Input
                    id={id}
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  />
                )}
              </FormRow>
              <p className="text-sm font-medium">Steps</p>
              {draft.steps.map((s, i) => (
                <div key={s.id} className="flex gap-2">
                  <SimpleSelect
                    label={`Step ${i + 1} kind`}
                    className="w-32 shrink-0"
                    disabled={i === 0}
                    value={s.kind}
                    onChange={(v) => step(i, { kind: v as WorkflowStep["kind"] })}
                    options={Object.entries(KIND)
                      .filter(([k]) => i === 0 || k !== "trigger")
                      .map(([value, k]) => ({ value, label: k.label }))}
                  />
                  <Input
                    aria-label={`Step ${i + 1} description`}
                    value={s.label}
                    onChange={(e) => step(i, { label: e.target.value })}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove step ${i + 1}`}
                    disabled={i === 0 || draft.steps.length < 3}
                    onClick={() =>
                      setDraft({ ...draft, steps: draft.steps.filter((_, k) => k !== i) })
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
              <Button
                variant="outline"
                size="sm"
                className="w-fit"
                onClick={() =>
                  setDraft({
                    ...draft,
                    steps: [...draft.steps, { id: newId("ST"), kind: "notify", label: "" }],
                  })
                }
              >
                <Plus />
                Add step
              </Button>
            </div>
          )}
          <DialogFooter>
            <Button
              disabled={!draft?.name.trim() || draft.steps.some((s) => !s.label.trim())}
              onClick={create}
            >
              Create workflow
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
export const WorkflowsView = () => (
  <Resource keys={KEYS}>{(data) => <Workflows data={data} />}</Resource>
);
