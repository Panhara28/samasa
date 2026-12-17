"use client";
import { QRCodeSVG } from "qrcode.react";
import type { CI } from "@/types";

export const scanUrl = (id: string) =>
  `${typeof window === "undefined" ? "" : window.location.origin}/scan?ci=${id}`;

/** Always black on white, so labels print and scan reliably. */
export function QrLabel({ ci, typeName }: { ci: CI; typeName: string }) {
  return (
    <div
      className="flex items-center gap-3 rounded-lg border border-neutral-300 bg-white p-3 text-black"
      style={{ breakInside: "avoid" }}
    >
      <QRCodeSVG value={scanUrl(ci.id)} size={84} title={`QR code for ${ci.name}`} />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{ci.name}</p>
        <p className="font-mono text-xs">{ci.id}</p>
        <p className="mt-1 truncate text-[11px] text-neutral-600">{typeName}</p>
        <p className="truncate text-[11px] text-neutral-600">{ci.location || "No location"}</p>
      </div>
    </div>
  );
}
