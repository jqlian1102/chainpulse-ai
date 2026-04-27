'use client';

import Link from 'next/link';
import { useState } from 'react';

import { formatDirection, formatSetupType, formatSignalStatus } from '@/lib/labels';
import {
  getHighPrioritySignalGridClasses,
  getHighPrioritySignalsView,
  type HighPrioritySignalLayout,
} from '@/lib/high-priority-signals';
import type { HighPrioritySignal } from '@/lib/types';

interface HighPrioritySignalListProps {
  items: HighPrioritySignal[];
  emptyMessage: string;
  previewCount?: number;
  layout?: HighPrioritySignalLayout;
}

export function HighPrioritySignalList({
  items,
  emptyMessage,
  previewCount = 3,
  layout = 'wide',
}: HighPrioritySignalListProps): React.JSX.Element {
  const [expanded, setExpanded] = useState(false);

  const view = getHighPrioritySignalsView(items, {
    expanded,
    previewCount,
  });

  if (items.length === 0) {
    return (
      <div className="rounded-[24px] border border-dashed border-[var(--line)] bg-[var(--panel)] px-5 py-6 text-sm text-[var(--muted)]">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className={getHighPrioritySignalGridClasses(layout)}>
        {view.visibleItems.map((item) => (
          <Link
            key={item.signal_uuid}
            href={`/signals/${item.signal_uuid}`}
            className="group flex h-full flex-col rounded-[24px] border border-[var(--line)] bg-[var(--panel-strong)] p-5 transition hover:-translate-y-0.5 hover:border-[var(--bull)] hover:bg-[var(--panel)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bull)] focus-visible:ring-offset-0"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">
                  {item.symbol}
                </p>
                <h3 className="mt-2 text-xl font-semibold text-white">
                  {formatSetupType(item.setup_type)}
                </h3>
              </div>
              <span className="text-2xl font-semibold text-[var(--bull)]">
                {item.final_score ?? '暂无'}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
              <span className="rounded-full border border-[var(--line)] px-3 py-1">
                {formatDirection(item.direction)}
              </span>
              <span className="rounded-full border border-[var(--line)] px-3 py-1">
                {formatSignalStatus(item.signal_status)}
              </span>
            </div>

            <p className="mt-4 [font-family:var(--font-mono)] text-xs text-[var(--muted)]">
              {item.signal_uuid}
            </p>

            <span className="mt-5 inline-flex text-sm text-[var(--bull)] transition group-hover:text-white">
              查看信号详情
            </span>
          </Link>
        ))}
      </div>

      {view.canToggle ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[var(--line)] bg-[var(--panel)] px-4 py-3">
          <p className="text-sm text-[var(--muted)]">
            {expanded
              ? `当前已展开全部 ${items.length} 条高优先级信号。`
              : `当前先展示最值得看的 ${view.visibleItems.length} 条，剩余 ${view.hiddenCount} 条可按需展开。`}
          </p>
          <button
            type="button"
            onClick={() => {
              setExpanded((current) => !current);
            }}
            className="rounded-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--muted)] transition hover:border-[var(--bull)] hover:text-white"
          >
            {expanded ? '收起列表' : `展开剩余 ${view.hiddenCount} 条`}
          </button>
        </div>
      ) : null}
    </div>
  );
}
