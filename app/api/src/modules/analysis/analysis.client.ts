import {
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface AnalyzeRequestPayload {
  symbol: string;
  timeframe: string;
  trigger: string;
  sync_history: boolean;
  history_limit: number;
  timeframes: string[];
}

export interface AnalyzeResponsePayload {
  symbol: string;
  timeframe: string;
  accepted: boolean;
  pipeline_stage: string;
  environment_snapshot?: Record<string, unknown> | null;
  candidate: Record<string, unknown> | null;
  score: Record<string, unknown> | null;
}

export interface AnalysisHealthPayload {
  service: string;
  stage: string;
  data_source?: {
    status?: string;
    mode?: string;
    ws_connected?: boolean;
    last_ws_data_time?: string | null;
    last_market_data_time?: string | null;
    last_rest_poll_time?: string | null;
    reconnect_count?: number;
    paused_signal_generation?: boolean;
    incomplete_streams?: string[];
    last_ws_error?: string | null;
    last_ws_error_time?: string | null;
    last_rest_error?: string | null;
    last_rest_error_time?: string | null;
  };
}

interface AnalysisEnvelope<T> {
  status: string;
  data: T;
}

interface AnalysisErrorEnvelope {
  error?: {
    message?: string;
  };
}

@Injectable()
export class AnalysisClient {
  private readonly baseUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.baseUrl =
      this.configService.get<string>('ANALYSIS_ENGINE_URL') ?? 'http://analysis:8100';
  }

  async analyze(payload: AnalyzeRequestPayload): Promise<AnalyzeResponsePayload> {
    let lastError: unknown;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        return await this.sendAnalyzeRequest(payload);
      } catch (error) {
        lastError = error;
      }
    }

    if (lastError instanceof InternalServerErrorException) {
      throw lastError;
    }

    throw new ServiceUnavailableException('analysis unavailable');
  }

  async getHealth(): Promise<AnalysisHealthPayload> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5_000);

    try {
      const response = await fetch(`${this.baseUrl}/health`, {
        method: 'GET',
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new ServiceUnavailableException('analysis unavailable');
      }

      const envelope = (await response.json()) as AnalysisEnvelope<AnalysisHealthPayload>;

      if (envelope.status !== 'ok' || !envelope.data) {
        throw new InternalServerErrorException('invalid analysis response');
      }

      return envelope.data;
    } catch (error) {
      if (error instanceof InternalServerErrorException) {
        throw error;
      }

      throw new ServiceUnavailableException('analysis unavailable');
    } finally {
      clearTimeout(timeout);
    }
  }

  private async sendAnalyzeRequest(
    payload: AnalyzeRequestPayload,
  ): Promise<AnalyzeResponsePayload> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);

    try {
      const response = await fetch(`${this.baseUrl}/internal/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new ServiceUnavailableException('analysis unavailable');
      }

      const envelope = (await response.json()) as AnalysisEnvelope<AnalyzeResponsePayload>;

      if (!envelope.data) {
        throw new InternalServerErrorException('invalid analysis response');
      }

      if (envelope.status !== 'ok') {
        throw new InternalServerErrorException(
          this.resolveStructuredErrorMessage(envelope.data as AnalysisErrorEnvelope),
        );
      }

      return {
        symbol: envelope.data.symbol,
        timeframe: envelope.data.timeframe,
        accepted: envelope.data.accepted,
        pipeline_stage: envelope.data.pipeline_stage,
        environment_snapshot: envelope.data.environment_snapshot ?? null,
        candidate: envelope.data.candidate ?? null,
        score: envelope.data.score ?? null,
      };
    } catch (error) {
      if (error instanceof InternalServerErrorException) {
        throw error;
      }

      throw new ServiceUnavailableException('analysis unavailable');
    } finally {
      clearTimeout(timeout);
    }
  }

  private resolveStructuredErrorMessage(data: AnalysisErrorEnvelope): string {
    return data.error?.message?.trim() || 'invalid analysis response';
  }
}
