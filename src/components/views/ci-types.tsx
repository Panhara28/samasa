"use client";
import { ArrowDown, ArrowUp, GripVertical, Lock, Plus, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Icon, TYPE_ICONS } from "@/components/icon";
import { ConfirmButton, FormRow, SimpleSelect, toOptions } from "@/components/cmdb/controls";
import { Resource } from "@/components/cmdb/states";
import { PageActions } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import { mutate, newId } from "@/lib/api";
import { completeness } from "@/lib/domain";
import { humanize } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AttributeDef, CIType, Database } from "@/types";

const KEYS = ["ciTypes", "cis"] as const;
const FIELD_TYPES = (["text", "number", "date", "select", "boolean", "ip"] as const).map((v) => ({
  value: v,
  label: v === "ip" ? "IP address" : v === "boolean" ? "Yes / No" : humanize(v),
}));
const CATEGORIES = ["Hardware", "Software", "Network", "Service", "License", "Cloud"] as const;

/** Save a type and keep role permissions and completeness scores in step with it. */
const saveType = (type: CIType) =>
  mutate((db) => {
    const isNew = !db.ciTypes.some((t) => t.id === type.id);
    return {
      ciTypes: isNew ? [...db.ciTypes, type] : db.ciTypes.map((t) => (t.id === type.id ? type : t)),
      cis: db.cis.map((c) =>
        c.typeId === type.id ? { ...c, completenessScore: completeness(c, type) } : c,
      ),
      ...(isNew
        ? {
            roles: db.roles.map((r) => {
              const full = r.id === "admin" || r.id === "manager";
              return {
                ...r,
                permissions: {
                  ...r.permissions,
                  [type.id]: {
                    view: true,
                    create: full,
                    edit: full || r.id === "owner",
                    delete: full,
                  },
                },
              };
            }),
          }
        : {}),
    };
  });

function Editor({
  type,
  used,
  readOnly,
  onSaved,
}: {
  type: CIType;
  used: number;
  readOnly: boolean;
  onSaved: (id: string) => void;
}) {
  const [draft, setDraft] = useState(type);
  const [added, setAdded] = useState<string | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const isNew = !type.name;
  const dirty = JSON.stringify(draft) !== JSON.stringify(type);
  const setAttr = (i: number, patch: Partial<AttributeDef>) =>
    setDraft((d) => ({
      ...d,
      attributes: d.attributes.map((a, k) => (k === i ? { ...a, ...patch } : a)),
    }));
  const move = (from: number, to: number) =>
    setDraft((d) => {
      if (to < 0 || to >= d.attributes.length) return d;
      const list = [...d.attributes];
      const [x] = list.splice(from, 1);
      list.splice(to, 0, x);
      return { ...d, attributes: list };
    });
  const save = () => {
    const bad = !draft.name.trim()
      ? "Give the type a name."
      : draft.attributes.some((a) => !a.label.trim())
        ? "Every attribute needs a label."
        : draft.attributes.some((a) => a.type === "select" && !a.options?.length)
          ? "Select fields need at least one option."
          : null;
    if (bad) {
      toast.error(bad);
      return;
    }
    const next = { ...draft, name: draft.name.trim() };
    void runAction(
      () => saveType(next),
      "CI type saved",
      "CI forms use the new fields right away.",
    ).then((ok) => ok && onSaved(next.id));
  };
  return (
    <Card className="min-w-0 flex-1">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon name={draft.icon} className="size-4" />
          {draft.name || "New CI type"}
          {readOnly && (
            <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
              <Lock className="size-3" />
              View only
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <fieldset disabled={readOnly} className="flex flex-col gap-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormRow label="Name" required>
              {(id) => (
                <Input
                  id={id}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              )}
            </FormRow>
            <FormRow label="Category">
              {(id) => (
                <SimpleSelect
                  id={id}
                  disabled={readOnly}
                  value={draft.category}
                  onChange={(v) => setDraft({ ...draft, category: v as CIType["category"] })}
                  options={toOptions(CATEGORIES)}
                />
              )}
            </FormRow>
            <FormRow label="Description" className="sm:col-span-2">
              {(id) => (
                <Input
                  id={id}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              )}
            </FormRow>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">Icon</p>
            <div role="radiogroup" aria-label="Icon" className="flex flex-wrap gap-1.5">
              {TYPE_ICONS.map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={draft.icon === n}
                  aria-label={humanize(n.replace(/-/g, " "))}
                  onClick={() => setDraft({ ...draft, icon: n })}
                  className={cn(
                    "grid size-9 place-items-center rounded-lg border text-muted-foreground hover:text-foreground focus-visible:outline-2",
                    draft.icon === n && "border-primary bg-primary/20 text-foreground",
                  )}
                >
                  <Icon name={n} className="size-4" />
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-medium">
                Attributes <span className="text-muted-foreground">{draft.attributes.length}</span>
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const key = newId("attr").toLowerCase().replace("-", "_");
                  setAdded(key);
                  setDraft({
                    ...draft,
                    attributes: [
                      ...draft.attributes,
                      { key, label: "", type: "text", required: false },
                    ],
                  });
                }}
              >
                <Plus />
                Add attribute
              </Button>
            </div>
            <ul className="flex flex-col gap-2">
              {draft.attributes.map((a, i) => (
                <li
                  key={a.key}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (drag !== null && drag !== i) {
                      move(drag, i);
                      setDrag(i);
                    }
                  }}
                  onDrop={(e) => e.preventDefault()}
                  className={cn(
                    "flex flex-wrap items-center gap-2 rounded-xl border bg-muted/30 p-2",
                    drag === i && "border-primary opacity-60",
                  )}
                >
                  <span
                    draggable={!readOnly}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      setDrag(i);
                    }}
                    onDragEnd={() => setDrag(null)}
                    aria-hidden
                    className="hidden cursor-grab p-1 text-muted-foreground sm:block"
                  >
                    <GripVertical className="size-4" />
                  </span>
                  <Input
                    aria-label="Attribute label"
                    autoFocus={a.key === added}
                    placeholder="Label"
                    className="min-w-36 flex-1"
                    value={a.label}
                    onChange={(e) => setAttr(i, { label: e.target.value })}
                  />
                  <SimpleSelect
                    label="Field type"
                    disabled={readOnly}
                    className="w-32"
                    value={a.type}
                    onChange={(v) =>
                      setAttr(i, {
                        type: v as AttributeDef["type"],
                        ...(v === "select" ? { options: a.options ?? [] } : {}),
                      })
                    }
                    options={FIELD_TYPES}
                  />
                  <label className="flex items-center gap-2 text-xs">
                    <Switch
                      disabled={readOnly}
                      checked={a.required}
                      onCheckedChange={(v) => setAttr(i, { required: v })}
                    />
                    Required
                  </label>
                  <div className="ml-auto flex">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Move up"
                      disabled={i === 0}
                      onClick={() => move(i, i - 1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Move down"
                      disabled={i === draft.attributes.length - 1}
                      onClick={() => move(i, i + 1)}
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${a.label || "attribute"}`}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          attributes: draft.attributes.filter((_, k) => k !== i),
                        })
                      }
                    >
                      <Trash2 />
                    </Button>
                  </div>
                  {a.type === "select" && (
                    <OptionsInput
                      value={a.options ?? []}
                      onChange={(options) => setAttr(i, { options })}
                    />
                  )}
                </li>
              ))}
            </ul>
          </div>
        </fieldset>
        {!readOnly && (
          <div className="mt-5 flex items-center justify-between border-t pt-4">
            {!isNew ? (
              <ConfirmButton
                variant="ghost"
                disabled={used > 0}
                title={`Delete ${type.name}?`}
                text="This removes the type and its attribute definitions."
                onConfirm={() =>
                  void runAction(
                    () => mutate((db) => ({ ciTypes: db.ciTypes.filter((t) => t.id !== type.id) })),
                    "CI type deleted",
                  ).then((ok) => ok && onSaved(""))
                }
              >
                <Trash2 />
                {used > 0 ? `Used by ${used} CIs` : "Delete type"}
              </ConfirmButton>
            ) : (
              <span />
            )}
            <Button disabled={!dirty} onClick={save}>
              <Save />
              Save type
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
function OptionsInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join(", "));
  return (
    <Input
      aria-label="Options, separated by commas"
      placeholder="Option 1, Option 2"
      className="w-full"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(
          e.target.value
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
        );
      }}
    />
  );
}

function Types({ data }: { data: Pick<Database, (typeof KEYS)[number]> }) {
  const url = useUrlState();
  const { role } = usePermissions();
  const [blank, setBlank] = useState<CIType | null>(null);
  const readOnly = !["admin", "manager"].includes(role.id);
  const selected = blank ?? data.ciTypes.find((t) => t.id === url.get("type")) ?? data.ciTypes[0];
  const count = (id: string) => data.cis.filter((c) => c.typeId === id).length;
  return (
    <>
      {!readOnly && (
        <PageActions>
          <Button
            onClick={() =>
              setBlank({
                id: newId("type").toLowerCase(),
                name: "",
                icon: "box",
                category: "Hardware",
                description: "",
                attributes: [],
              })
            }
          >
            <Plus />
            New CI type
          </Button>
        </PageActions>
      )}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <nav
          aria-label="CI types"
          className="glass flex shrink-0 gap-1 overflow-x-auto p-2 lg:w-64 lg:flex-col"
        >
          {data.ciTypes.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-current={selected?.id === t.id}
              onClick={() => {
                setBlank(null);
                url.set({ type: t.id });
              }}
              className={cn(
                "flex items-center gap-2.5 rounded-lg border border-transparent px-2.5 py-2 text-left text-sm whitespace-nowrap hover:bg-muted focus-visible:outline-2",
                selected?.id === t.id && "border-border bg-muted font-medium",
              )}
            >
              <Icon name={t.icon} className="size-4 text-muted-foreground" />
              {t.name}
              <span className="ml-auto pl-2 text-xs text-muted-foreground tabular-nums">
                {count(t.id)}
              </span>
            </button>
          ))}
        </nav>
        {selected && (
          <Editor
            key={`${selected.id}-${JSON.stringify(selected).length}`}
            type={selected}
            used={count(selected.id)}
            readOnly={readOnly}
            onSaved={(id) => {
              setBlank(null);
              url.set({ type: id || null });
            }}
          />
        )}
      </div>
    </>
  );
}
export const CiTypesView = () => <Resource keys={KEYS}>{(data) => <Types data={data} />}</Resource>;
