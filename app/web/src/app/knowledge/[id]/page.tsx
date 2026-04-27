import { KnowledgeDetailClient } from '@/components/knowledge-detail-client';

export default async function KnowledgeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.JSX.Element> {
  const { id } = await params;

  return <KnowledgeDetailClient id={id} />;
}
