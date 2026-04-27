import { SignalDetailClient } from '@/components/signal-detail-client';

export default async function SignalDetailPage({
  params,
}: {
  params: Promise<{ uuid: string }>;
}): Promise<React.JSX.Element> {
  const { uuid } = await params;

  return <SignalDetailClient signalUuid={uuid} />;
}
