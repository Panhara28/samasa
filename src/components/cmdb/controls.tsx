"use client";
import { useTenant } from "@/hooks/use-tenant";
import { ChevronsUpDown, ListFilter, X } from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { Icon } from "@/components/icon";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useDb } from "@/stores/db";
import type { CI } from "@/types";

export interface Option {
  value: string;
  label: string;
  count?: number;
}
export const toOptions = (values: readonly string[]): Option[] =>
  values.map((v) => ({ value: v, label: v }));

export function SimpleSelect({
  value,
  onChange,
  options,
  placeholder = "Select…",
  label,
  className,
  disabled,
  id,
  invalid,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Option[];
  placeholder?: string;
  label?: string;
  className?: string;
  disabled?: boolean;
  id?: string;
  invalid?: boolean;
}) {
  return (
    <Select
      items={options}
      value={value || null}
      onValueChange={(v) => onChange(typeof v === "string" ? v : "")}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        aria-label={label}
        aria-invalid={invalid}
        className={cn("w-full", className)}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} className="p-1">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Label + control + error message, wired together for screen readers. */
export function FormRow({
  label,
  required,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: (id: string) => React.ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <Label htmlFor={id}>
        {label}
        {required && (
          <span className="text-crit" aria-hidden>
            *
          </span>
        )}
      </Label>
      {children(id)}
      {error ? (
        <p role="alert" className="text-xs text-crit">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

/** Multi-select facet used in filter bars. */
export function FacetFilter({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: Option[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const t = useT();
  const toggle = (v: string) =>
    onChange(selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v]);
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            className={cn("rounded-full", selected.length && "border-primary/60")}
          />
        }
      >
        <ListFilter />
        {t(label)}
        {selected.length > 0 && (
          <span className="rounded-full bg-primary px-1.5 text-[11px] text-primary-foreground">
            {selected.length}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-0">
        <Command>
          <CommandInput placeholder={`Filter ${label.toLowerCase()}…`} />
          <CommandList>
            <CommandEmpty>No matches.</CommandEmpty>
            <CommandGroup>
              {options.map((o) => (
                <CommandItem
                  key={o.value}
                  value={`${o.label} ${o.value}`}
                  onSelect={() => toggle(o.value)}
                  data-checked={selected.includes(o.value)}
                >
                  <span className="truncate">{o.label}</span>
                  {o.count !== undefined && (
                    <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                      {o.count}
                    </span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
        {selected.length > 0 && (
          <Button variant="ghost" size="sm" className="m-1 mt-0" onClick={() => onChange([])}>
            <X />
            Clear
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Searchable CI picker, single or multiple. */
export function CiPicker({
  value,
  onChange,
  multiple = false,
  filter,
  placeholder = "Select a CI…",
  id,
  className,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  multiple?: boolean;
  filter?: (ci: CI) => boolean;
  placeholder?: string;
  id?: string;
  className?: string;
}) {
  const all = useDb((s) => s.db.cis);
  const types = useDb((s) => s.db.ciTypes);
  const { shows } = useTenant();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const cis = useMemo(
    () => all.filter((c) => shows(c.tenantId) && (!filter || filter(c))),
    [all, shows, filter],
  );
  const shown = useMemo(() => {
    const s = q.toLowerCase();
    return cis
      .filter((c) => !s || `${c.name} ${c.id} ${c.ipAddress}`.toLowerCase().includes(s))
      .slice(0, 60);
  }, [cis, q]);
  const first = all.find((c) => c.id === value[0]);
  const pick = (ciId: string) => {
    if (!multiple) {
      onChange([ciId]);
      setOpen(false);
      return;
    }
    onChange(value.includes(ciId) ? value.filter((x) => x !== ciId) : [...value, ciId]);
  };
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <Popover
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (o) setQ("");
        }}
      >
        <PopoverTrigger
          render={
            <Button id={id} variant="outline" className="w-full justify-between font-normal" />
          }
        >
          <span className={cn("truncate", !value.length && "text-muted-foreground")}>
            {value.length ? (multiple ? `${value.length} selected` : first?.name) : placeholder}
          </span>
          <ChevronsUpDown className="opacity-60" />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 p-0">
          <Command shouldFilter={false}>
            <CommandInput placeholder="Search name, ID or IP…" value={q} onValueChange={setQ} />
            <CommandList>
              <CommandEmpty>No CI matches that search.</CommandEmpty>
              <CommandGroup>
                {shown.map((c) => (
                  <CommandItem
                    key={c.id}
                    value={c.id}
                    onSelect={() => pick(c.id)}
                    data-checked={value.includes(c.id)}
                  >
                    <Icon name={types.find((t) => t.id === c.typeId)?.icon ?? "box"} />
                    <span className="truncate">{c.name}</span>
                    <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                      {c.id}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {multiple && value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((v) => {
            const name = all.find((c) => c.id === v)?.name ?? v;
            return (
              <span
                key={v}
                className="inline-flex items-center gap-1 rounded-full border bg-muted py-0.5 pr-1 pl-2 text-xs"
              >
                {name}
                <button
                  type="button"
                  aria-label={`Remove ${name}`}
                  className="rounded-full p-0.5 hover:bg-accent focus-visible:outline-2"
                  onClick={() => onChange(value.filter((x) => x !== v))}
                >
                  <X className="size-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  text,
  confirmLabel = "Delete",
  destructive = true,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  text: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}) {
  const t = useT();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            onClick={() => {
              onOpenChange(false);
              onConfirm();
            }}
          >
            {t(confirmLabel)}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** A button that asks for confirmation before acting. */
export function ConfirmButton({
  title,
  text,
  confirmLabel,
  destructive,
  onConfirm,
  ...button
}: {
  title: string;
  text: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
} & Omit<React.ComponentProps<typeof Button>, "onClick" | "title">) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button {...button} onClick={() => setOpen(true)} />
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={title}
        text={text}
        confirmLabel={confirmLabel}
        destructive={destructive}
        onConfirm={onConfirm}
      />
    </>
  );
}

export function CiLink({
  id,
  showIcon = true,
  className,
}: {
  id: string;
  showIcon?: boolean;
  className?: string;
}) {
  const found = useDb((s) => s.db.cis.find((c) => c.id === id));
  const { allows } = useTenant();
  // A CI of a tenant the user may not see reads like a removed one, so it doesn't reveal itself.
  const ci = found && allows(found.tenantId) ? found : undefined;
  const icon = useDb((s) => s.db.ciTypes.find((t) => t.id === ci?.typeId)?.icon);
  if (!ci) return <span className="text-muted-foreground">{id} (removed)</span>;
  return (
    <Link
      href={`/cis/${id}`}
      className={cn(
        "inline-flex min-w-0 items-center gap-1.5 font-medium underline-offset-4 hover:underline",
        className,
      )}
    >
      {showIcon && (
        <Icon name={icon ?? "box"} className="size-3.5 shrink-0 text-muted-foreground" />
      )}
      <span className="truncate">{ci.name}</span>
    </Link>
  );
}
export function UserName({ id }: { id: string | null }) {
  const user = useDb((s) => s.db.users.find((u) => u.id === id));
  const { seesUser } = useTenant();
  if (!user) return <span className="text-warn">Unassigned</span>;
  // People who share no tenant with the viewer stay anonymous.
  if (!seesUser(user))
    return <span className="text-muted-foreground">Someone in another tenant</span>;
  return <span>{user.name}</span>;
}

export function Meter({
  value,
  max = 100,
  tone,
  label,
}: {
  value: number;
  max?: number;
  tone?: "ok" | "warn" | "crit" | "primary";
  label: string;
}) {
  const pct = Math.min(100, Math.round((value / Math.max(1, max)) * 100));
  const color = { ok: "bg-ok", warn: "bg-warn", crit: "bg-crit", primary: "bg-primary" }[
    tone ?? "primary"
  ];
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
    >
      <div
        className={cn("h-full rounded-full transition-[width]", color)}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon,
  href,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: string;
  href?: string;
  tone?: "warn" | "crit" | "ok";
}) {
  const t = useT();
  const body = (
    <>
      <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>{t(label)}</span>
        {icon && <Icon name={icon} className="size-4" />}
      </div>
      <div
        className={cn(
          "mt-2 text-2xl font-semibold tracking-tight",
          tone === "crit" && "text-crit",
          tone === "warn" && "text-warn",
          tone === "ok" && "text-ok",
        )}
      >
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </>
  );
  return href ? (
    <Link
      href={href}
      className="glass block p-4 transition-colors hover:border-foreground/25 focus-visible:outline-2"
    >
      {body}
    </Link>
  ) : (
    <div className="glass p-4">{body}</div>
  );
}

export function Details({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-8 sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div
          key={k}
          className="flex min-w-0 items-center justify-between gap-4 border-b py-2.5 text-sm"
        >
          <dt className="shrink-0 text-muted-foreground">{k}</dt>
          <dd className="min-w-0 truncate text-right">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
