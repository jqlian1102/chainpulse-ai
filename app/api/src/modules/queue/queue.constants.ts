export const REDIS_CONNECTION = 'REDIS_CONNECTION';
export const SIGNAL_RECALCULATE_QUEUE = 'SIGNAL_RECALCULATE_QUEUE';
export const ALERT_DISPATCH_QUEUE = 'ALERT_DISPATCH_QUEUE';
export const TELEGRAM_SUMMARY_QUEUE = 'TELEGRAM_SUMMARY_QUEUE';
export const TRADE_REVIEW_QUEUE = 'TRADE_REVIEW_QUEUE';
export const KNOWLEDGE_DISTILL_QUEUE = 'KNOWLEDGE_DISTILL_QUEUE';
export const SIGNAL_RECALCULATE_QUEUE_NAME = 'signal-recalculate';
export const ALERT_DISPATCH_QUEUE_NAME = 'alert-dispatch';
export const TELEGRAM_SUMMARY_QUEUE_NAME = 'telegram-summary';
export const TRADE_REVIEW_QUEUE_NAME = 'trade-review';
export const KNOWLEDGE_DISTILL_QUEUE_NAME = 'knowledge-distill';
export const TRADE_REVIEW_JOB_PREFIX = 'trade-review';
export const KNOWLEDGE_DISTILL_JOB_PREFIX = 'knowledge-distill';

export interface SignalRecalculateJobPayload {
  symbol: string;
}

export interface AlertDispatchJobPayload {
  alertId: string;
}

export interface TelegramSummaryJobPayload {
  reason: 'scheduled';
}

export interface TradeReviewJobPayload {
  tradeUuid: string;
}

export interface KnowledgeDistillJobPayload {
  periodReviewId: string;
}
