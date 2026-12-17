"use client";
import { Monitor, Moon, RotateCcw, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/cmdb/controls";
import { LoadingState } from "@/components/cmdb/states";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useDb, useLoadStatus } from "@/stores/db";
import { useSession } from "@/stores/session";

function Choice({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "flex flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm hover:bg-muted focus-visible:outline-2",
        on && "border-primary bg-primary/15 font-medium",
      )}
    >
      {children}
    </button>
  );
}
export function SettingsView() {
  const t = useT();
  const s = useSession();
  const { theme, setTheme } = useTheme();
  const reset = useDb((x) => x.reset);
  if (!s.ready) return <LoadingState variant="cards" />;
  const toggles = [
    { key: "compact", label: "Compact tables", text: "Fit more rows on screen" },
    {
      key: "latency",
      label: "Simulated network delay",
      text: "Wait 300 to 800 ms on each request, like a real server",
    },
    {
      key: "simulateErrors",
      label: "Simulated errors",
      text: "Fail about 1 request in 4, to see error and rollback states",
    },
  ] as const;
  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <Card>
        <CardHeader>
          <CardTitle>{t("Language")}</CardTitle>
          <CardDescription>
            Navigation, page titles and common labels are translated. Detailed content stays in
            English for now.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-3">
          <Choice on={s.locale === "en"} onClick={() => s.set({ locale: "en" })}>
            English
          </Choice>
          <Choice on={s.locale === "km"} onClick={() => s.set({ locale: "km" })}>
            <span lang="km">ភាសាខ្មែរ</span>
          </Choice>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("Appearance")}</CardTitle>
          <CardDescription>Dark matches the reference design.</CardDescription>
        </CardHeader>
        <CardContent className="flex gap-3">
          {(
            [
              ["dark", "Dark", Moon],
              ["light", "Light", Sun],
              ["system", "System", Monitor],
            ] as const
          ).map(([v, l, I]) => (
            <Choice key={v} on={theme === v} onClick={() => setTheme(v)}>
              <I className="size-4" />
              {t(l)}
            </Choice>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Preferences</CardTitle>
        </CardHeader>
        <CardContent>
          {toggles.map((x) => (
            <label
              key={x.key}
              className="flex items-center justify-between gap-4 border-b py-3 last:border-0"
            >
              <span>
                <span className="block font-medium">{x.label}</span>
                <span className="text-xs text-muted-foreground">{x.text}</span>
              </span>
              <Switch
                checked={s[x.key]}
                onCheckedChange={(v) => {
                  s.set({ [x.key]: v });
                  toast.success(`${x.label} ${v ? "on" : "off"}`);
                }}
              />
            </label>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("Demo data")}</CardTitle>
          <CardDescription>
            Everything is stored in this browser. Resetting brings back the original sample data and
            discards your changes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ConfirmButton
            variant="destructive"
            title="Reset demo data?"
            text="All CIs, tickets and settings you changed are lost. This cannot be undone."
            confirmLabel="Reset"
            onConfirm={() => {
              reset();
              useLoadStatus.setState({ status: {} });
              s.set({ userId: "U-01", tenantId: "all", simulateErrors: false, setup: null });
              toast.success("Demo data reset");
            }}
          >
            <RotateCcw />
            {t("Reset demo data")}
          </ConfirmButton>
        </CardContent>
      </Card>
    </div>
  );
}
