'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { fetchKnowledgeDetail } from '@/lib/api';
import {
  formatBusinessText,
  formatConfidenceLevel,
  formatKnowledgeType,
  formatSetupType,
} from '@/lib/labels';
import { KnowledgeEntry } from '@/lib/types';

export function KnowledgeDetailClient({ id }: { id: string }): React.JSX.Element {
  const [entry, setEntry] = useState<KnowledgeEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load(): Promise<void> {
      try {
        const result = await fetchKnowledgeDetail(id);

        if (!cancelled) {
          setEntry(result);
          setError(null);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : '加载知识详情失败。');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <section className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] px-6 py-14 text-center text-[var(--muted)]">
        正在加载知识详情...
      </section>
    );
  }

  if (error || !entry) {
    return (
      <section className="space-y-4">
        <Link
          href="/knowledge"
          className="inline-flex rounded-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--muted)] transition hover:border-[var(--bull)] hover:text-white"
        >
          返回知识库
        </Link>
        <div className="rounded-[28px] border border-rose-400/20 bg-rose-400/10 px-6 py-10 text-sm text-rose-100">
          {error ?? '当前无法获取知识详情。'}
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="space-y-4">
        <Link
          href="/knowledge"
          className="inline-flex rounded-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--muted)] transition hover:border-[var(--bull)] hover:text-white"
        >
          返回知识库
        </Link>
        <div className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
          <p className="text-xs uppercase tracking-[0.26em] text-[var(--muted)]">
            {formatKnowledgeType(entry.knowledge_type)}
            {entry.setup_type ? ` · ${formatSetupType(entry.setup_type)}` : ''}
          </p>
          <h2 className="mt-2 text-3xl font-semibold">{entry.title}</h2>
          <p className="mt-3 text-sm leading-7 text-[var(--muted)]">
            {formatBusinessText(entry.summary)}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Badge label={`可信度：${formatConfidenceLevel(entry.confidence_level)}`} />
            <Badge label={`样本数：${entry.sample_size}`} />
            <Badge label={`胜率：${entry.win_rate ?? '暂无'}`} />
            <Badge label={`来源复盘：${entry.source_review_ids.length}`} />
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="成功特征">
          <p className="text-sm leading-7 text-[var(--muted)]">
            {entry.success_pattern ? formatBusinessText(entry.success_pattern) : '暂无'}
          </p>
        </Panel>
        <Panel title="失败特征">
          <p className="text-sm leading-7 text-[var(--muted)]">
            {entry.failure_pattern ? formatBusinessText(entry.failure_pattern) : '暂无'}
          </p>
        </Panel>
        <Panel title="建议动作">
          <p className="text-sm leading-7 text-[var(--muted)]">
            {entry.suggested_action ? formatBusinessText(entry.suggested_action) : '暂无'}
          </p>
        </Panel>
      </div>

      <Panel title="适用环境">
        <p className="text-sm leading-7 text-[var(--muted)]">
          {entry.market_condition
            ? formatBusinessText(entry.market_condition)
            : '未限定，需结合当前环境人工判断。'}
        </p>
      </Panel>
    </section>
  );
}

function Badge({ label }: { label: string }): React.JSX.Element {
  return (
    <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
      {label}
    </span>
  );
}

function Panel({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <section className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] p-5">
      <p className="text-xs uppercase tracking-[0.22em] text-[var(--muted)]">{title}</p>
      <div className="mt-3">{children}</div>
    </section>
  );
}
