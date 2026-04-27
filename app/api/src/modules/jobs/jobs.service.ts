import { Inject, Injectable, NotFoundException } from '@nestjs/common';

import {
  SIGNAL_RECALCULATE_QUEUE,
  TRADE_REVIEW_JOB_PREFIX,
  TRADE_REVIEW_QUEUE,
} from '../queue/queue.constants';

interface QueueJob {
  id: string | number;
  processedOn?: number;
  finishedOn?: number;
  failedReason?: string;
  returnvalue?: unknown;
  getState(): Promise<string>;
}

interface SignalRecalculateQueueReader {
  getJob(jobId: string): Promise<QueueJob | null>;
}

@Injectable()
export class JobsService {
  constructor(
    @Inject(SIGNAL_RECALCULATE_QUEUE)
    private readonly signalRecalculateQueue: SignalRecalculateQueueReader,
    @Inject(TRADE_REVIEW_QUEUE)
    private readonly tradeReviewQueue: SignalRecalculateQueueReader,
  ) {}

  async getById(jobId: string): Promise<{
    job_id: string;
    status: string;
    started_at: string | null;
    finished_at: string | null;
    failed_reason?: string | null;
    result?: {
      symbol: string | null;
      timeframe: string | null;
      accepted: boolean | null;
      pipeline_stage: string | null;
      has_candidate: boolean;
      signal_uuid: string | null;
      setup_type: string | null;
      final_score: string | null;
      environment_label: string | null;
    } | null;
  }> {
    const { queue, rawJobId, publicJobId } = this.resolveQueue(jobId);
    const job = await queue.getJob(rawJobId);

    if (!job) {
      throw new NotFoundException('job not found');
    }

    const state = await job.getState();

    return {
      job_id: publicJobId,
      status: this.mapStatus(state),
      started_at: job.processedOn ? new Date(job.processedOn).toISOString() : null,
      finished_at: job.finishedOn ? new Date(job.finishedOn).toISOString() : null,
      failed_reason: job.failedReason ?? null,
      result: this.readSignalRecalculateResult(publicJobId, state, job.returnvalue),
    };
  }

  private resolveQueue(jobId: string): {
    queue: SignalRecalculateQueueReader;
    rawJobId: string;
    publicJobId: string;
  } {
    if (jobId.startsWith(`${TRADE_REVIEW_JOB_PREFIX}:`)) {
      return {
        queue: this.tradeReviewQueue,
        rawJobId: jobId.slice(TRADE_REVIEW_JOB_PREFIX.length + 1),
        publicJobId: jobId,
      };
    }

    return {
      queue: this.signalRecalculateQueue,
      rawJobId: jobId,
      publicJobId: jobId,
    };
  }

  private mapStatus(state: string): string {
    if (state === 'active') {
      return 'running';
    }

    if (state === 'completed') {
      return 'success';
    }

    if (state === 'failed') {
      return 'failed';
    }

    return 'queued';
  }

  private readSignalRecalculateResult(
    publicJobId: string,
    state: string,
    returnvalue: unknown,
  ): {
    symbol: string | null;
    timeframe: string | null;
    accepted: boolean | null;
    pipeline_stage: string | null;
    has_candidate: boolean;
    signal_uuid: string | null;
    setup_type: string | null;
    final_score: string | null;
    environment_label: string | null;
  } | null {
    if (publicJobId.startsWith(`${TRADE_REVIEW_JOB_PREFIX}:`) || state !== 'completed') {
      return null;
    }

    if (!returnvalue || typeof returnvalue !== 'object') {
      return null;
    }

    const payload = returnvalue as Record<string, unknown>;
    const candidate =
      payload.candidate && typeof payload.candidate === 'object'
        ? (payload.candidate as Record<string, unknown>)
        : null;
    const score =
      payload.score && typeof payload.score === 'object'
        ? (payload.score as Record<string, unknown>)
        : null;
    const environmentSnapshot =
      payload.environment_snapshot && typeof payload.environment_snapshot === 'object'
        ? (payload.environment_snapshot as Record<string, unknown>)
        : null;

    return {
      symbol: typeof payload.symbol === 'string' ? payload.symbol : null,
      timeframe: typeof payload.timeframe === 'string' ? payload.timeframe : null,
      accepted: typeof payload.accepted === 'boolean' ? payload.accepted : null,
      pipeline_stage: typeof payload.pipeline_stage === 'string' ? payload.pipeline_stage : null,
      has_candidate: candidate !== null,
      signal_uuid:
        candidate && typeof candidate.signal_uuid === 'string' ? candidate.signal_uuid : null,
      setup_type:
        candidate && typeof candidate.setup_type === 'string' ? candidate.setup_type : null,
      final_score:
        score && typeof score.final_score === 'string'
          ? score.final_score
          : candidate && typeof candidate.final_score === 'string'
            ? candidate.final_score
            : null,
      environment_label:
        environmentSnapshot && typeof environmentSnapshot.environment_label === 'string'
          ? environmentSnapshot.environment_label
          : null,
    };
  }
}
