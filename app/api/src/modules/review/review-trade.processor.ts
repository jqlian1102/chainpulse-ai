import { ReviewService } from './review.service';

export class ReviewTradeProcessor {
  constructor(
    private readonly reviewService: Pick<ReviewService, 'processTradeReviewJob'>,
  ) {}

  async process(payload: { tradeUuid: string }): Promise<void> {
    await this.reviewService.processTradeReviewJob(payload.tradeUuid);
  }
}
