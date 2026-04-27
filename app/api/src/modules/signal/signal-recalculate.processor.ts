import { AnalysisClient, AnalyzeResponsePayload } from '../analysis/analysis.client';
import { AlertService } from '../alert/alert.service';
import { SignalRecalculateJobPayload } from '../queue/queue.constants';
import { RealtimePublisherService } from '../realtime/realtime-publisher.service';
import { SettingService } from '../setting/setting.service';

export class SignalRecalculateProcessor {
  private readonly supportedTimeframes = ['4h', '1h', '15m', '5m'] as const;

  constructor(
    private readonly analysisClient: Pick<AnalysisClient, 'analyze'>,
    private readonly settingService?: Pick<SettingService, 'getActiveTimeframes'>,
    private readonly alertService?: Pick<AlertService, 'enqueueSignalPush'>,
    private readonly realtimePublisher?: Pick<
      RealtimePublisherService,
      'publishEnvironmentChanged'
    >,
  ) {}

  async process(payload: SignalRecalculateJobPayload): Promise<AnalyzeResponsePayload> {
    const activeTimeframes =
      (await this.settingService?.getActiveTimeframes?.()) ?? [...this.supportedTimeframes];
    const timeframes = this.normalizeTimeframes(activeTimeframes);

    const result = await this.analysisClient.analyze({
      symbol: payload.symbol,
      timeframe: '15m',
      trigger: 'api_recalculate',
      sync_history: false,
      history_limit: 500,
      timeframes,
    });

    const signalUuid = this.readSignalUuid(result);

    // 推送资格判断放在 alert service，processor 这里只负责在分析成功后衔接下一段链路。
    if (signalUuid && this.alertService) {
      await this.alertService.enqueueSignalPush(signalUuid);
    }

    const nextEnvironmentLabel = this.readEnvironmentLabel(result);

    if (nextEnvironmentLabel && this.realtimePublisher) {
      await this.realtimePublisher.publishEnvironmentChanged({
        symbol: payload.symbol,
        old_label: null,
        new_label: nextEnvironmentLabel,
        timestamp: new Date().toISOString(),
      });
    }

    return result;
  }

  private normalizeTimeframes(timeframes: string[]): string[] {
    const normalized = this.supportedTimeframes.filter((timeframe) =>
      timeframes.includes(timeframe),
    );

    return normalized.length > 0 ? [...normalized] : [...this.supportedTimeframes];
  }

  private readSignalUuid(result: AnalyzeResponsePayload): string | null {
    const candidate = result.candidate;

    if (!candidate || typeof candidate !== 'object' || !('signal_uuid' in candidate)) {
      return null;
    }

    return typeof candidate.signal_uuid === 'string' ? candidate.signal_uuid : null;
  }

  private readEnvironmentLabel(result: AnalyzeResponsePayload): string | null {
    const environmentSnapshot = result.environment_snapshot;

    if (
      !environmentSnapshot ||
      typeof environmentSnapshot !== 'object' ||
      !('environment_label' in environmentSnapshot)
    ) {
      return null;
    }

    return typeof environmentSnapshot.environment_label === 'string'
      ? environmentSnapshot.environment_label
      : null;
  }
}
