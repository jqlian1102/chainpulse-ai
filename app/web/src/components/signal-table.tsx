import Link from 'next/link';

import {
  formatDirection,
  formatLocalDateTimeLabel,
  formatPositionHint,
  formatSetupType,
  formatSignalStatus,
} from '@/lib/labels';
import { SignalCandidate } from '@/lib/types';

interface SignalTableProps {
  items: SignalCandidate[];
}

export function SignalTable({ items }: SignalTableProps): React.JSX.Element {
  return (
    <div className="overflow-hidden rounded-[24px] border border-[var(--line)] bg-[var(--panel)]">
      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="bg-white/4 text-[var(--muted)]">
            <tr>
              <th className="px-4 py-4 font-medium">标的</th>
              <th className="px-4 py-4 font-medium">方向</th>
              <th className="px-4 py-4 font-medium">模型</th>
              <th className="px-4 py-4 font-medium">最终评分</th>
              <th className="px-4 py-4 font-medium">仓位</th>
              <th className="px-4 py-4 font-medium">生成时间</th>
              <th className="px-4 py-4 font-medium">状态</th>
              <th className="px-4 py-4 font-medium">UUID</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.signal_uuid} className="border-t border-white/6">
                <td className="px-4 py-4 font-medium">
                  <Link href={`/symbol/${item.symbol}`} className="hover:text-white">
                    {item.symbol}
                  </Link>
                </td>
                <td
                  className={`px-4 py-4 ${
                    item.direction === 'long' ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {formatDirection(item.direction)}
                </td>
                <td className="px-4 py-4 text-[var(--muted)]">{formatSetupType(item.setup_type)}</td>
                <td className="px-4 py-4">{item.final_score ?? '暂无'}</td>
                <td className="px-4 py-4 text-[var(--muted)]">
                  {formatPositionHint(item.position_hint)}
                </td>
                <td className="whitespace-nowrap px-4 py-4 text-[var(--muted)]">
                  {formatLocalDateTimeLabel(item.created_at)}
                </td>
                <td className="px-4 py-4">
                  <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.18em]">
                    {formatSignalStatus(item.signal_status)}
                  </span>
                </td>
                <td className="px-4 py-4 [font-family:var(--font-mono)] text-xs text-[var(--muted)]">
                  <Link href={`/signals/${item.signal_uuid}`} className="hover:text-white">
                    {item.signal_uuid}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
