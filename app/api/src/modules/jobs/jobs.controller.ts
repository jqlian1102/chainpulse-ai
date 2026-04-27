import { Controller, Get, Param } from '@nestjs/common';

import { JobsService } from './jobs.service';

@Controller('jobs')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Get(':job_id')
  async getById(@Param('job_id') jobId: string): Promise<{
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
    return this.jobsService.getById(jobId);
  }
}
