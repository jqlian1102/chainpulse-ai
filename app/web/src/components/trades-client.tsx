'use client';

import { startTransition, useEffect, useEffectEvent, useMemo, useState } from 'react';

import { fetchSymbols, fetchTrades } from '@/lib/api';
import { formatDirection, formatResultLabel } from '@/lib/labels';
import { PaginatedTrades, SymbolOption, TradeRecord } from '@/lib/types';

import { SelectField } from './ui/select-field';

const resultOptions = [
  { label: '全部结果', value: '' },
  { label: '止盈', value: 'tp_hit' },
  { label: '止损', value: 'sl_hit' },
  { label: '手动平仓', value: 'manual_exit' },
  { label: '保本', value: 'breakeven' },
];

export function TradesClient(): React.JSX.Element {
  const [symbol, setSymbol] = useState('');
  const [activeSymbols, setActiveSymbols] = useState<SymbolOption[]>([]);
  const [resultLabel, setResultLabel] = useState('');
  const [data, setData] = useState<PaginatedTrades>({
    list: [],
    pagination: {
      page: 1,
      page_size: 20,
      total: 0,
    },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTrades = useEffectEvent(async (): Promise<void> => {
    try {
      setLoading(true);
      const [symbols, trades] = await Promise.all([
        fetchSymbols(),
        fetchTrades({
          page_size: 20,
          symbol: symbol || undefined,
          result_label: resultLabel || undefined,
        }),
      ]);

      setActiveSymbols(symbols);
      setData(trades);
      setError(null);
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : '加载交易记录失败。');
    } finally {
      setLoading(false);
    }
  });

  useEffect(() => {
    let cancelled = false;

    async function load(): Promise<void> {
      if (!cancelled) {
        await loadTrades();
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [resultLabel, symbol]);

  const closedTrades = useMemo(
    () => data.list.filter((item) => item.result_label !== null),
    [data.list],
  );
  const tpCount = useMemo(
    () => data.list.filter((item) => item.result_label === 'tp_hit').length,
    [data.list],
  );
  const symbolOptions = activeSymbols.map((item) => item.symbol);
  const followedPlanCount = useMemo(
    () => data.list.filter((item) => item.followed_plan === true).length,
    [data.list],
  );
  const winRate = closedTrades.length === 0 ? '0%' : `${Math.round((tpCount / closedTrades.length) * 100)}%`;

  return (
    <section className="space-y-6">
      <div className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">交易记录</p>
            <h2 className="mt-2 text-3xl font-semibold">查看人工执行反馈与结果</h2>
            <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">
              系统只提供信号建议，这里记录用户自行确认后的执行反馈与结果，用于后续复盘与知识沉淀。
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <SelectField
              value={symbol}
              onChange={(event) => {
                startTransition(() => {
                  setSymbol(event.target.value);
                });
              }}
              className="min-w-[148px]"
            >
              <option value="">全部标的</option>
              {symbolOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </SelectField>
            <SelectField
              value={resultLabel}
              onChange={(event) => {
                startTransition(() => {
                  setResultLabel(event.target.value);
                });
              }}
              className="min-w-[148px]"
            >
              {resultOptions.map((option) => (
                <option key={option.value || 'all'} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SelectField>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <TradeMetric label="当前记录数" value={String(data.pagination.total)} />
        <TradeMetric label="已平仓胜率" value={winRate} />
        <TradeMetric label="按计划执行" value={String(followedPlanCount)} />
      </div>

      {error ? (
        <div className="rounded-[24px] border border-rose-400/20 bg-rose-400/10 px-5 py-4 text-sm text-rose-100">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] px-5 py-10 text-center text-[var(--muted)]">
          正在加载交易记录...
        </div>
      ) : (
        <TradeTable items={data.list} />
      )}
    </section>
  );
}

function TradeMetric({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <article className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] p-5">
      <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">{label}</p>
      <p className="mt-3 text-3xl font-semibold">{value}</p>
    </article>
  );
}

function TradeTable({ items }: { items: TradeRecord[] }): React.JSX.Element {
  if (items.length === 0) {
    return (
      <div className="rounded-[24px] border border-dashed border-[var(--line)] bg-[var(--panel)] px-5 py-10 text-center text-[var(--muted)]">
        当前筛选条件下没有交易记录。如果你想联调完整链路，可以运行演示数据脚本生成 BTC / ETH 的示例交易与复盘数据。
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[28px] border border-[var(--line)] bg-[var(--panel)]">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-white/6 text-sm">
          <thead className="bg-white/[0.03] text-left text-xs uppercase tracking-[0.22em] text-[var(--muted)]">
            <tr>
              <th className="px-5 py-4">交易时间</th>
              <th className="px-5 py-4">标的</th>
              <th className="px-5 py-4">方向</th>
              <th className="px-5 py-4">入场价</th>
              <th className="px-5 py-4">出场价</th>
              <th className="px-5 py-4">盈亏金额</th>
              <th className="px-5 py-4">盈亏%</th>
              <th className="px-5 py-4">实际 RR</th>
              <th className="px-5 py-4">结果标签</th>
              <th className="px-5 py-4">按计划</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {items.map((item) => (
              <tr key={item.trade_uuid} className="align-top">
                <td className="px-5 py-4">
                  <div>
                    <p className="font-medium text-white">{formatTime(item.entered_at)}</p>
                    <p className="mt-1 [font-family:var(--font-mono)] text-xs text-[var(--muted)]">
                      {item.trade_uuid}
                    </p>
                  </div>
                </td>
                <td className="px-5 py-4 text-white">{item.symbol}</td>
                <td className="px-5 py-4 text-[var(--muted)]">
                  {formatDirection(item.direction)}
                </td>
                <td className="px-5 py-4 text-[var(--muted)]">{item.entry_price ?? '—'}</td>
                <td className="px-5 py-4 text-[var(--muted)]">{item.exit_price ?? '—'}</td>
                <td className="px-5 py-4 text-[var(--muted)]">{item.pnl_amount ?? '—'}</td>
                <td className="px-5 py-4 text-[var(--muted)]">{item.pnl_percent ?? '—'}</td>
                <td className="px-5 py-4 text-[var(--muted)]">{item.rr_realized ?? '—'}</td>
                <td className="px-5 py-4">
                  <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs text-[var(--muted)]">
                    {formatResultLabel(item.result_label)}
                  </span>
                </td>
                <td className="px-5 py-4 text-[var(--muted)]">
                  {item.followed_plan === null
                    ? '—'
                    : item.followed_plan
                      ? '是'
                      : '否'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function formatTime(value: string | null): string {
  if (!value) {
    return '暂无';
  }

  return new Date(value).toLocaleString('zh-CN', {
    hour12: false,
    timeZone: 'Asia/Shanghai',
  });
}
