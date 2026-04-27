import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';

import { PeriodReviewDto } from './dto/period-review.dto';
import { PeriodReviewQueryDto } from './dto/period-review-query.dto';
import { TradeReviewDto } from './dto/trade-review.dto';
import { TriggerTradeReviewDto } from './dto/trigger-trade-review.dto';
import { ReviewService } from './review.service';

@Controller('reviews')
export class ReviewController {
  constructor(private readonly reviewService: ReviewService) {}

  @Post('trade')
  async triggerTradeReview(
    @Body() payload: TriggerTradeReviewDto,
  ): Promise<{
    job_id: string;
    status: string;
  }> {
    return this.reviewService.enqueueTradeReview(payload);
  }

  @Get('trade/:trade_uuid')
  async getTradeReview(@Param('trade_uuid') tradeUuid: string): Promise<TradeReviewDto> {
    return this.reviewService.getTradeReview(tradeUuid);
  }

  @Get('period')
  async getPeriodReview(@Query() query: PeriodReviewQueryDto): Promise<PeriodReviewDto> {
    return this.reviewService.getPeriodReview(query);
  }

  @Get('overview')
  async getOverview(): Promise<{
    trades: {
      list: unknown[];
      pagination: { page: number; page_size: number; total: number };
    };
    period_reviews: {
      weekly: PeriodReviewDto;
      monthly: PeriodReviewDto;
    };
    knowledge: unknown;
  }> {
    return this.reviewService.getReviewCenterOverview();
  }
}
