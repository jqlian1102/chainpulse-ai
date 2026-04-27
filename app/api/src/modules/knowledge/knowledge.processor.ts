import { KnowledgeService } from './knowledge.service';

export class KnowledgeProcessor {
  constructor(
    private readonly knowledgeService: Pick<KnowledgeService, 'processKnowledgeDistillJob'>,
  ) {}

  async process(payload: { periodReviewId: string }): Promise<void> {
    await this.knowledgeService.processKnowledgeDistillJob(payload.periodReviewId);
  }
}
