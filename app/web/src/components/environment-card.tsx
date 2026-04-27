import Link from 'next/link';

import {
  formatAlignmentStatus,
  formatContextLabel,
  formatEnvironmentLabel,
  formatNoTradeReason,
  formatRiskLevel,
} from '@/lib/labels';
import { EnvironmentSnapshot } from '@/lib/types';

interface EnvironmentCardProps {
  item: EnvironmentSnapshot;
}

export function EnvironmentCard({ item }: EnvironmentCardProps): React.JSX.Element {
  return (
    <article className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] p-5 shadow-[0_16px_50px_rgba(2,8,23,0.24)]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <Link
            href={`/symbol/${item.symbol}`}
            className="text-xs uppercase tracking-[0.3em] text-[var(--muted)] transition hover:text-white"
          >
            {item.symbol}
          </Link>
          <h2 className="mt-2 text-2xl font-semibold">
            {formatEnvironmentLabel(item.environment_label)}
          </h2>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs uppercase tracking-[0.24em] ${
            item.trade_permission
              ? 'bg-emerald-400/12 text-emerald-300'
              : 'bg-rose-400/12 text-rose-300'
          }`}
        >
          {item.trade_permission ? '可交易' : '受限'}
        </span>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 text-sm text-[var(--muted)]">
        <div className="rounded-2xl bg-[var(--panel-strong)] p-3">
          <p className="text-xs uppercase tracking-[0.25em]">风险</p>
          <p className="mt-2 text-base text-white">{formatRiskLevel(item.risk_level)}</p>
        </div>
        <div className="rounded-2xl bg-[var(--panel-strong)] p-3">
          <p className="text-xs uppercase tracking-[0.25em]">一致性</p>
          <p className="mt-2 text-base text-white">
            {formatAlignmentStatus(item.alignment_status)}
          </p>
        </div>
      </div>
      <div className="mt-5 space-y-2 text-sm text-[var(--muted)]">
        <p>4H：{formatContextLabel(item.context_4h)}</p>
        <p>1H：{formatContextLabel(item.context_1h)}</p>
        <p>15m：{formatContextLabel(item.context_15m)}</p>
        <p>5m：{formatContextLabel(item.context_5m)}</p>
      </div>
      {item.no_trade_reason ? (
        <p className="mt-5 rounded-2xl border border-rose-400/20 bg-rose-400/8 px-4 py-3 text-sm text-rose-200">
          {formatNoTradeReason(item.no_trade_reason)}
        </p>
      ) : null}
      <Link
        href={`/symbol/${item.symbol}`}
        className="mt-5 inline-flex rounded-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--muted)] transition hover:border-[var(--bull)] hover:text-white"
      >
        查看标的详情
      </Link>
    </article>
  );
}
