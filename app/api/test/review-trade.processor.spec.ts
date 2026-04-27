import { ReviewTradeProcessor } from '../src/modules/review/review-trade.processor';

describe('ReviewTradeProcessor', () => {
  it('delegates the queued trade review job to the review service', async () => {
    const processTradeReviewJob = jest.fn().mockResolvedValue(undefined);
    const processor = new ReviewTradeProcessor({
      processTradeReviewJob,
    });

    await processor.process({
      tradeUuid: 'trade_001',
    });

    expect(processTradeReviewJob).toHaveBeenCalledWith('trade_001');
  });
});
