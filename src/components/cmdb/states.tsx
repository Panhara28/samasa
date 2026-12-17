"use client";
import { CloudAlert, Inbox, RotateCw, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useResources } from "@/hooks/use-resources";
import { useT } from "@/lib/i18n";
import type { CollectionKey, Database } from "@/types";

export function EmptyState({
  icon: Ico = Inbox,
  title,
  text,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="glass flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <span className="mb-1 grid size-11 place-items-center rounded-xl border bg-muted">
        <Ico className="size-5 text-muted-foreground" aria-hidden />
      </span>
      <p className="font-medium">{title}</p>
      {text && <p className="max-w-sm text-sm text-muted-foreground">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function LoadingState({ variant = "table" }: { variant?: "table" | "cards" | "dashboard" }) {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-4">
      {variant === "dashboard" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-72 rounded-2xl lg:col-span-2" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      )}
      {variant !== "table" && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
      )}
      {variant === "table" && (
        <div className="glass flex flex-col gap-3 p-4">
          <Skeleton className="h-8 w-64" />
          {Array.from({ length: 9 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      )}
    </div>
  );
}

/** Loads collections and handles loading and error states, so views only deal with data. */
export function Resource<K extends CollectionKey>({
  keys,
  skeleton,
  children,
}: {
  keys: readonly K[];
  skeleton?: "table" | "cards" | "dashboard";
  children: (data: Pick<Database, K>) => React.ReactNode;
}) {
  const { status, data, retry } = useResources(keys);
  const t = useT();
  if (status === "loading") return <LoadingState variant={skeleton} />;
  if (status === "error")
    return (
      <EmptyState
        icon={CloudAlert}
        title="Could not load this data"
        text="The server did not respond. Check the connection and try again."
        action={
          <Button onClick={retry}>
            <RotateCw />
            {t("Try again")}
          </Button>
        }
      />
    );
  return <>{children(data)}</>;
}
