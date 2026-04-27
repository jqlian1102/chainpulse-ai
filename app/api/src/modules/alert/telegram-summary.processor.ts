import { Logger } from '@nestjs/common';

import { AnalysisService } from '../analysis/analysis.service';
import { SettingService } from '../setting/setting.service';
import { AlertService } from './alert.service';

export class TelegramSummaryProcessor {
  private readonly pinnedSymbols = ['BTCUSDT', 'ETHUSDT'];
  private readonly logger = new Logger(TelegramSummaryProcessor.name);

  constructor(
    private readonly analysisService: AnalysisService,
    private readonly alertService: AlertService,
    private readonly settingService: SettingService,
  ) {}

  async process(): Promise<void> {
    if (!(await this.settingService.isTelegramEnabled())) {
      this.logger.warn('Skip scheduled summary: telegram_enabled is false.');
      return;
    }

    const activeSymbols = await this.settingService.getActiveSymbols();
    const targets = activeSymbols.filter((symbol) => this.pinnedSymbols.includes(symbol));

    if (targets.length === 0) {
      this.logger.warn('Skip scheduled summary: no active symbol in [BTCUSDT, ETHUSDT].');
      return;
    }

    this.logger.log(`Preparing scheduled summary for symbols: ${targets.join(', ')}`);

    const summaries = await Promise.all(
      targets.map(async (symbol) => {
        const summary = await this.analysisService.getLatestSummary({ symbol });
        const snapshot = await this.analysisService.getLatestPriceSnapshot(symbol);
        return {
          symbol,
          summary,
          price: snapshot.price,
          time: snapshot.time,
        };
      }),
    );

    const message = this.alertService.buildScheduledSummaryMessage(
      summaries.map((item) => ({
        symbol: item.symbol,
        summary: item.summary,
        price: item.price,
        time: item.time,
      })),
    );

    await this.alertService.sendManualMessage(message);
    this.logger.log(`Scheduled summary sent for ${summaries.length} symbol(s).`);
  }
}
