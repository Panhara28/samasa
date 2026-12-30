"use client";
import { ArrowLeft, QrCode, ScanLine } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CiPicker, Details, UserName } from "@/components/cmdb/controls";
import { Resource } from "@/components/cmdb/states";
import { StatusBadge } from "@/components/cmdb/status";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { sleep } from "@/lib/api";
import { fmtAgo } from "@/lib/format";

/** Mobile-first page that a QR label opens. The camera is simulated. */
export function ScanView() {
  const url = useUrlState();
  const { canType } = usePermissions();
  const [scanning, setScanning] = useState(false);
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-sm flex-col gap-4 p-4">
      <Link
        href="/labels"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Asset labels
      </Link>
      <h1 className="text-xl font-semibold">Scan an asset</h1>
      <Resource keys={["cis", "ciTypes"]}>
        {(data) => {
          // Like the CI page: only CIs of types the role may view.
          const ci = data.cis.find((c) => c.id === url.get("ci") && canType("view", c.typeId));
          const scan = async () => {
            url.set({ ci: null });
            setScanning(true);
            await sleep(1400);
            setScanning(false);
            const list = data.cis.filter((c) => c.typeId === "server" && canType("view", c.typeId));
            if (list.length) url.set({ ci: list[Math.floor(Math.random() * list.length)].id });
          };
          return (
            <>
              {!ci && (
                <div
                  className="relative grid aspect-square place-items-center overflow-hidden rounded-3xl border bg-black text-white"
                  role="status"
                >
                  <QrCode className="size-24 opacity-25" />
                  {[
                    "top-5 left-5 border-t-2 border-l-2",
                    "top-5 right-5 border-t-2 border-r-2",
                    "bottom-5 left-5 border-b-2 border-l-2",
                    "right-5 bottom-5 border-r-2 border-b-2",
                  ].map((c) => (
                    <span key={c} className={`absolute size-10 ${c}`} />
                  ))}
                  {scanning && (
                    <span className="absolute inset-x-8 top-1/2 h-0.5 animate-pulse bg-violet-400 shadow-[0_0_16px_4px_rgb(139_92_246/0.7)]" />
                  )}
                  <span className="absolute bottom-8 text-sm">
                    {scanning ? "Reading label…" : "Camera is simulated"}
                  </span>
                </div>
              )}
              {ci && (
                <div className="glass p-4">
                  <p className="text-lg font-semibold">{ci.name}</p>
                  <p className="mb-3 text-sm text-muted-foreground">
                    {data.ciTypes.find((t) => t.id === ci.typeId)?.name} · {ci.id}
                  </p>
                  <div className="mb-2 flex gap-2">
                    <StatusBadge value={ci.status} />
                    <StatusBadge value={ci.health} />
                  </div>
                  <Details
                    rows={[
                      ["Owner", <UserName key="o" id={ci.ownerId} />],
                      ["Location", ci.location || "Not set"],
                      ["IP address", ci.ipAddress || "–"],
                      ["Last seen", fmtAgo(ci.lastSeen)],
                    ]}
                  />
                  <Button
                    className="mt-4 w-full"
                    size="lg"
                    nativeButton={false}
                    render={<Link href={`/cis/${ci.id}`} />}
                  >
                    Open full record
                  </Button>
                </div>
              )}
              <Button
                size="lg"
                variant={ci ? "outline" : "default"}
                disabled={scanning}
                onClick={() => void scan()}
              >
                <ScanLine />
                {ci ? "Scan another" : "Simulate scan"}
              </Button>
              <CiPicker
                value={ci ? [ci.id] : []}
                onChange={([id]) => url.set({ ci: id })}
                placeholder="Or find a CI by name…"
              />
            </>
          );
        }}
      </Resource>
    </main>
  );
}
