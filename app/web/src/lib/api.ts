'use client';

import axios from 'axios';
import type { AxiosError } from 'axios';

import {
  ApiEnvelope,
  AnalysisSummary,
  DashboardOverview,
  DashboardStatus,
  EnvironmentSnapshot,
  HighPrioritySignal,
  IndicatorSnapshot,
  JobStatusSnapshot,
  MarketCandle,
  PaginatedKnowledge,
  PaginatedSignals,
  PaginatedTrades,
  PeriodReview,
  ReviewCenterOverview,
  RecalculateSignalJob,
  SignalCenterOverview,
  ReviewJobSnapshot,
  SignalDetail,
  SignalEvent,
  SkipSignalResult,
  SymbolOverview,
  StructureSnapshot,
  SymbolOption,
  TerminalSnapshot,
  SystemSettings,
  TradeExecutionPlan,
  TradeReview,
} from './types';
import { buildReadCacheKey, sharedReadCache } from './read-cache';
import {
  buildTerminalSnapshotCacheKey,
  buildTerminalSnapshotParams,
} from './terminal-api';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1',
});

async function getCachedValue<T>(
  key: string,
  loader: () => Promise<T>,
  options?: { fresh?: boolean },
): Promise<T> {
  return sharedReadCache.get(key, loader, options);
}

export function invalidateReadCache(key: string): void {
  sharedReadCache.invalidate(key);
}

export function invalidateReadCacheByPrefix(prefix: string): void {
  sharedReadCache.invalidateByPrefix(prefix);
}

function resolveApiErrorMessage(error: unknown): string {
  if (!axios.isAxiosError(error)) {
    return error instanceof Error ? error.message : '请求失败，请稍后重试。';
  }

  const responseMessage = readEnvelopeMessage(error);
  if (responseMessage) {
    return responseMessage;
  }

  if (error.code === 'ECONNABORTED') {
    return '请求超时，请稍后重试。';
  }

  if (!error.response) {
    return '当前无法连接 API 服务，请确认本地服务已启动。';
  }

  return '请求失败，请稍后重试。';
}

function readEnvelopeMessage(error: AxiosError): string | null {
  const payload = error.response?.data;

  if (!payload || typeof payload !== 'object') {
    return null;
  }

  if ('message' in payload && typeof payload.message === 'string' && payload.message.trim()) {
    return translateServerMessage(payload.message);
  }

  return null;
}

function translateServerMessage(message: string): string {
  const normalized = message.trim();

  const labels: Record<string, string> = {
    'invalid parameter': '请求参数无效。',
    'resource not found': '请求的资源不存在。',
    'analysis unavailable': '分析引擎当前不可用，请稍后重试。',
    'indicator snapshot not found': '当前还没有可用的指标快照。',
    'structure snapshot not found': '当前还没有可用的结构快照。',
    'environment snapshot not found': '当前还没有可用的环境快照。',
    unauthorized: '当前请求未通过鉴权。',
    forbidden: '当前请求无权访问该资源。',
    'internal server error': '服务内部异常，请稍后重试。',
    'trade is blocked by risk guard': '当前交易被程序侧风控拦截。',
  };

  return labels[normalized] ?? normalized;
}

const publicApiToken =
  process.env.NEXT_PUBLIC_API_AUTH_TOKEN ??
  process.env.NEXT_PUBLIC_JWT_SECRET ??
  // Keep this fallback aligned with app/api/src/common/auth/test-token.ts.
  'btc-agent-local-test-token';

if (publicApiToken) {
  api.defaults.headers.common.Authorization = `Bearer ${publicApiToken}`;
}

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => Promise.reject(new Error(resolveApiErrorMessage(error))),
);

export async function fetchLatestEnvironment(
  symbol: string,
  options?: { fresh?: boolean },
): Promise<EnvironmentSnapshot> {
  return getCachedValue(`environment:${symbol}`, async () => {
    const response = await api.get<ApiEnvelope<EnvironmentSnapshot>>('/analysis/environment/latest', {
      params: { symbol },
    });

    return response.data.data;
  }, options);
}

export async function fetchLatestIndicators(
  symbol: string,
  timeframe: string,
  options?: { fresh?: boolean },
): Promise<IndicatorSnapshot> {
  return getCachedValue(`indicators:${symbol}:${timeframe}`, async () => {
    const response = await api.get<ApiEnvelope<IndicatorSnapshot>>('/analysis/indicators/latest', {
      params: { symbol, timeframe },
    });

    return response.data.data;
  }, options);
}

export async function fetchLatestStructure(
  symbol: string,
  timeframe: string,
  options?: { fresh?: boolean },
): Promise<StructureSnapshot> {
  return getCachedValue(`structure:${symbol}:${timeframe}`, async () => {
    const response = await api.get<ApiEnvelope<StructureSnapshot>>('/analysis/structure/latest', {
      params: { symbol, timeframe },
    });

    return response.data.data;
  }, options);
}

export async function fetchLatestMarketSummary(
  symbol: string,
  options?: { fresh?: boolean },
): Promise<AnalysisSummary> {
  return getCachedValue(`summary:${symbol}`, async () => {
    const response = await api.get<ApiEnvelope<AnalysisSummary>>('/analysis/summary/latest', {
      params: { symbol },
    });

    return response.data.data;
  }, options);
}

export async function fetchCandles(
  symbol: string,
  timeframe: string,
  limit = 100,
): Promise<MarketCandle[]> {
  const response = await api.get<ApiEnvelope<MarketCandle[]>>('/market/candles', {
    params: { symbol, timeframe, limit },
  });

  return response.data.data;
}

export async function fetchDashboardStatus(): Promise<DashboardStatus> {
  const response = await api.get<ApiEnvelope<DashboardStatus>>('/analysis/dashboard/status');

  return response.data.data;
}

export async function fetchDashboardOverview(options?: { fresh?: boolean }): Promise<DashboardOverview> {
  return getCachedValue('dashboard-overview', async () => {
    const response = await api.get<ApiEnvelope<DashboardOverview>>('/analysis/dashboard/overview', {
      // 总览会触发市场摘要链路，LLM 可能耗时更长，因此放宽超时避免前端主动取消。
      // timeout: 20000,
    });

    return response.data.data;
  }, options);
}

export async function fetchSymbolOverview(
  symbol: string,
  options?: { fresh?: boolean },
): Promise<SymbolOverview> {
  return getCachedValue(`symbol-overview:${symbol}`, async () => {
    const response = await api.get<ApiEnvelope<SymbolOverview>>('/analysis/symbol/overview', {
      params: { symbol },
    });

    return response.data.data;
  }, options);
}

export async function fetchTerminalSnapshot(
  params: {
    symbol: string;
    timeframe?: string;
    strategy?: string;
  },
  options?: { fresh?: boolean },
): Promise<TerminalSnapshot> {
  const requestParams = buildTerminalSnapshotParams(params);

  return getCachedValue(buildTerminalSnapshotCacheKey(params), async () => {
    const response = await api.get<ApiEnvelope<TerminalSnapshot>>('/analysis/terminal/snapshot', {
      params: requestParams,
    });

    return response.data.data;
  }, options);
}

export async function fetchSymbols(): Promise<SymbolOption[]> {
  // Symbols change rarely, so a short read cache avoids repeated identical requests across pages.
  return getCachedValue('symbols', async () => {
    const response = await api.get<ApiEnvelope<SymbolOption[]>>('/symbols');

    return response.data.data;
  });
}

export async function fetchSignals(
  params?: Record<string, string | number | undefined>,
  options?: { fresh?: boolean },
): Promise<PaginatedSignals> {
  return getCachedValue(buildReadCacheKey('signals', params), async () => {
    const response = await api.get<ApiEnvelope<PaginatedSignals>>('/signals', {
      params,
    });

    return response.data.data;
  }, options);
}

export async function fetchHighPrioritySignals(
  symbol?: string,
  options?: { fresh?: boolean },
): Promise<HighPrioritySignal[]> {
  return getCachedValue(
    buildReadCacheKey('signals:high-priority', { symbol }),
    async () => {
      const response = await api.get<ApiEnvelope<HighPrioritySignal[]>>(
        '/signals/latest/high-priority',
        {
          params: {
            symbol,
          },
        },
      );

      return response.data.data;
    },
    options,
  );
}

export async function fetchSignalCenterOverview(
  params?: Record<string, string | number | undefined>,
  options?: { fresh?: boolean },
): Promise<SignalCenterOverview> {
  return getCachedValue(buildReadCacheKey('signals:overview', params), async () => {
    const response = await api.get<ApiEnvelope<SignalCenterOverview>>('/signals/overview', {
      params,
    });

    return response.data.data;
  }, options);
}

export async function recalculateSignals(symbol: string): Promise<RecalculateSignalJob> {
  const response = await api.post<ApiEnvelope<RecalculateSignalJob>>('/signals/recalculate', {
    symbol,
  });

  return response.data.data;
}

export async function fetchJobStatus(jobId: string): Promise<JobStatusSnapshot> {
  const response = await api.get<ApiEnvelope<JobStatusSnapshot>>(`/jobs/${jobId}`);

  return response.data.data;
}

export async function fetchSignalDetail(
  signalUuid: string,
  options?: { fresh?: boolean },
): Promise<SignalDetail> {
  return getCachedValue(buildReadCacheKey('signal-detail', signalUuid), async () => {
    const response = await api.get<ApiEnvelope<SignalDetail>>(`/signals/${signalUuid}`);

    return response.data.data;
  }, options);
}

export async function fetchSignalEvents(
  signalUuid: string,
  options?: { fresh?: boolean },
): Promise<SignalEvent[]> {
  return getCachedValue(buildReadCacheKey('signal-events', signalUuid), async () => {
    const response = await api.get<ApiEnvelope<SignalEvent[]>>(`/signals/${signalUuid}/events`);

    return response.data.data;
  }, options);
}

export async function skipSignal(signalUuid: string): Promise<SkipSignalResult> {
  const response = await api.patch<ApiEnvelope<SkipSignalResult>>(
    `/signals/${signalUuid}/skip`,
  );
  invalidateReadCache(buildReadCacheKey('signal-detail', signalUuid));
  invalidateReadCache(buildReadCacheKey('signal-events', signalUuid));
  invalidateReadCacheByPrefix('signals:overview');
  invalidateReadCache('dashboard-overview');

  return response.data.data;
}

export async function fetchTrades(
  params?: Record<string, string | number | undefined>,
  options?: { fresh?: boolean },
): Promise<PaginatedTrades> {
  return getCachedValue(buildReadCacheKey('trades', params), async () => {
    const response = await api.get<ApiEnvelope<PaginatedTrades>>('/trades', {
      params,
    });

    return response.data.data;
  }, options);
}

export async function fetchTradeExecutionPreview(
  signalUuid: string,
): Promise<TradeExecutionPlan> {
  const response = await api.post<ApiEnvelope<TradeExecutionPlan>>('/trades/preview', {
    signal_uuid: signalUuid,
  });

  return response.data.data;
}

export async function triggerTradeReview(tradeUuid: string): Promise<ReviewJobSnapshot> {
  const response = await api.post<ApiEnvelope<ReviewJobSnapshot>>('/reviews/trade', {
    trade_uuid: tradeUuid,
  });

  return response.data.data;
}

export async function fetchTradeReview(
  tradeUuid: string,
  options?: { fresh?: boolean },
): Promise<TradeReview> {
  return getCachedValue(buildReadCacheKey('trade-review', tradeUuid), async () => {
    const response = await api.get<ApiEnvelope<TradeReview>>(`/reviews/trade/${tradeUuid}`);

    return response.data.data;
  }, options);
}

export async function fetchPeriodReview(
  type: 'weekly' | 'monthly',
  start: string,
  end: string,
  options?: { fresh?: boolean },
): Promise<PeriodReview> {
  return getCachedValue(buildReadCacheKey('period-review', { type, start, end }), async () => {
    const response = await api.get<ApiEnvelope<PeriodReview>>('/reviews/period', {
      params: {
        type,
        start,
        end,
      },
    });

    return response.data.data;
  }, options);
}

export async function fetchKnowledgeList(
  params?: Record<string, string | number | undefined>,
  options?: { fresh?: boolean },
): Promise<PaginatedKnowledge> {
  return getCachedValue(buildReadCacheKey('knowledge-list', params), async () => {
    const response = await api.get<ApiEnvelope<PaginatedKnowledge>>('/knowledge', {
      params,
    });

    return response.data.data;
  }, options);
}

export async function fetchReviewCenterOverview(
  options?: { fresh?: boolean },
): Promise<ReviewCenterOverview> {
  return getCachedValue('review-center-overview', async () => {
    const response = await api.get<ApiEnvelope<ReviewCenterOverview>>('/reviews/overview');

    return response.data.data;
  }, options);
}

export async function fetchKnowledgeDetail(
  id: string,
  options?: { fresh?: boolean },
): Promise<PaginatedKnowledge['list'][number]> {
  return getCachedValue(buildReadCacheKey('knowledge-detail', id), async () => {
    const response = await api.get<ApiEnvelope<PaginatedKnowledge['list'][number]>>(
      `/knowledge/${id}`,
    );

    return response.data.data;
  }, options);
}

export async function fetchSettings(): Promise<SystemSettings> {
  // Settings are used by multiple pages during initial render, so reuse a short-lived snapshot.
  return getCachedValue('settings', async () => {
    const response = await api.get<ApiEnvelope<SystemSettings>>('/settings');

    return response.data.data;
  });
}

export async function updateSettings(
  payload: Partial<SystemSettings>,
): Promise<SystemSettings> {
  const response = await api.patch<ApiEnvelope<SystemSettings>>('/settings', payload);
  invalidateReadCache('settings');

  return response.data.data;
}
