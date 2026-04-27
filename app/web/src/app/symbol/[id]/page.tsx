import { SymbolDetailClient } from '@/components/symbol-detail-client';

export default async function SymbolDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.JSX.Element> {
  const { id } = await params;

  return <SymbolDetailClient symbol={id} />;
}
