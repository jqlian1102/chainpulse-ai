'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { fetchKnowledgeList } from '@/lib/api';
import { formatConfidenceLevel, formatKnowledgeType, formatSetupType } from '@/lib/labels';
import { PaginatedKnowledge } from '@/lib/types';

import { SelectField as SharedSelectField } from './ui/select-field';

const DEFAULT_PAGE: PaginatedKnowledge = {
  list: [],
  pagination: {
    page: 1,
    page_size: 20,
    total: 0,
  },
};

export function KnowledgeClient(): React.JSX.Element {
  const [page, setPage] = useState<PaginatedKnowledge>(DEFAULT_PAGE);
  const [knowledgeType, setKnowledgeType] = useState('');
  const [setupType, setSetupType] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load(): Promise<void> {
      try {
        const result = await fetchKnowledgeList({
          page_size: 20,
          knowledge_type: knowledgeType || undefined,
          setup_type: setupType || undefined,
        });

        if (!cancelled) {
          setPage(result);
          setError(null);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : '加载知识库失败。');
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
  }, [knowledgeType, setupType]);

  return (
    <section className="space-y-6">
      <div className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
        <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">知识库</p>
        <h2 className="mt-2 text-3xl font-semibold">策略模式与执行经验沉淀</h2>
        <p className="mt-2 max-w-3xl text-sm text-[var(--muted)]">
          这里集中展示系统从周/月复盘中提炼出的成功模式、高风险模式、过滤建议与执行偏差。
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <SelectField
          label="知识类型"
          value={knowledgeType}
          onChange={setKnowledgeType}
          options={[
            { label: '全部', value: '' },
            { label: '成功模式', value: 'success_pattern' },
            { label: '失败模式', value: 'failure_pattern' },
            { label: '高风险模式', value: 'high_risk_pattern' },
            { label: '过滤建议', value: 'filter_suggestion' },
            { label: '执行偏差', value: 'execution_bias' },
          ]}
        />
        <SelectField
          label="关联模型"
          value={setupType}
          onChange={setSetupType}
          options={[
            { label: '全部', value: '' },
            { label: '趋势回踩确认', value: 'trend_pullback' },
            { label: '结构突破确认', value: 'breakout_confirm' },
            { label: '假突破反转', value: 'fake_break_reversal' },
          ]}
        />
      </div>

      {error ? (
        <div className="rounded-[24px] border border-rose-400/20 bg-rose-400/10 px-5 py-4 text-sm text-rose-100">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] px-5 py-10 text-center text-[var(--muted)]">
          正在加载知识库...
        </div>
      ) : page.list.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-[var(--line)] bg-[var(--panel)] px-5 py-10 text-center text-[var(--muted)]">
          当前筛选条件下还没有知识条目。通常是因为周期复盘和知识提炼还没产出结果；若要联调页面，可先运行演示数据脚本。
        </div>
      ) : (
        <div className="space-y-4">
          {page.list.map((entry) => (
            <Link
              key={entry.id}
              href={`/knowledge/${entry.id}`}
              className="block rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5 transition hover:border-[var(--bull)]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.26em] text-[var(--muted)]">
                    {formatKnowledgeType(entry.knowledge_type)}
                    {entry.setup_type ? ` · ${formatSetupType(entry.setup_type)}` : ''}
                  </p>
                  <h3 className="mt-2 text-2xl font-semibold">{entry.title}</h3>
                </div>
                <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
                  {formatConfidenceLevel(entry.confidence_level)}
                </span>
              </div>
              <p className="mt-4 text-sm leading-7 text-[var(--muted)]">{entry.summary}</p>
              <div className="mt-5 grid gap-4 md:grid-cols-3">
                <Metric label="样本数" value={String(entry.sample_size)} />
                <Metric label="胜率" value={entry.win_rate ?? '暂无'} />
                <Metric label="来源复盘" value={String(entry.source_review_ids.length)} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ label: string; value: string }>;
}): React.JSX.Element {
  return (
    <label className="block rounded-[24px] border border-[var(--line)] bg-[var(--panel)] p-5">
      <span className="text-xs uppercase tracking-[0.22em] text-[var(--muted)]">{label}</span>
      <SharedSelectField
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="mt-3"
        selectClassName="rounded-[16px]"
      >
        {options.map((option) => (
          <option key={option.value || 'all'} value={option.value}>
            {option.label}
          </option>
        ))}
      </SharedSelectField>
    </label>
  );
}

function Metric({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="rounded-[20px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4">
      <p className="text-xs uppercase tracking-[0.22em] text-[var(--muted)]">{label}</p>
      <p className="mt-2 text-lg font-semibold text-white">{value}</p>
    </div>
  );
}
