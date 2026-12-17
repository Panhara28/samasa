import type { Metadata } from "next";
import { Suspense } from "react";
import { ScanView } from "@/components/views/scan";

export const metadata: Metadata = { title: "Scan an asset" };
export default function ScanPage() {
  return (
    <Suspense>
      <ScanView />
    </Suspense>
  );
}
