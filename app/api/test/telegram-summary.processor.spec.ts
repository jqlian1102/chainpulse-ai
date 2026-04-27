import { TelegramSummaryProcessor } from '../src/modules/alert/telegram-summary.processor';

describe('TelegramSummaryProcessor', () => {
  test('builds and sends scheduled summary message', async () => {
    const analysisService = {
      getLatestSummary: jest.fn(async () => ({
        summary_short: 'short',
        summary_long: 'long',
        strategy_hint: 'hint',
        risk_note: 'risk',
        tradable_summary: 'tradable',
      })),
      getLatestPriceSnapshot: jest.fn(async () => ({
        price: '100',
        time: '2026-04-12T00:00:00Z',
      })),
    };
    const alertService = {
      buildScheduledSummaryMessage: jest.fn(() => '#定时摘要'),
      sendManualMessage: jest.fn(),
    };
    const settingService = {
      isTelegramEnabled: jest.fn(async () => true),
      getActiveSymbols: jest.fn(async () => ['BTCUSDT', 'ETHUSDT']),
    };

    const processor = new TelegramSummaryProcessor(
      analysisService as any,
      alertService as any,
      settingService as any,
    );

    await processor.process();

    expect(alertService.sendManualMessage).toHaveBeenCalledWith('#定时摘要');
  });
});
