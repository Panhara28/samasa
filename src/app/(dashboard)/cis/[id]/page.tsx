import type { Metadata } from "next";
import { CiDetailView } from "@/components/views/ci-detail";

type Props = { params: Promise<{ id: string }> };

// The CI's name lives in this browser, so the server titles the tab with its id.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: id };
}

export default async function CiDetailPage({ params }: Props) {
  const { id } = await params;
  return <CiDetailView id={id} />;
}
