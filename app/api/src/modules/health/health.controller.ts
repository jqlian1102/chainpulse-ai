import { Controller, Get } from '@nestjs/common';

import { Public } from '../../common/decorators/public.decorator';

@Controller('health')
export class HealthController {
  @Public()
  @Get()
  getHealth(): { service: string; stage: string } {
    return {
      service: 'api',
      stage: 'phase1_starter',
    };
  }
}
