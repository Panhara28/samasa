import { CiDetailView } from "@/components/views/ci-detail";

export default async function CiDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CiDetailView id={id} />;
}
