import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { SettingModule } from '../setting/setting.module';
import { LlmAuditService } from './llm-audit.service';
import { LlmController } from './llm.controller';
import { LlmRunEntity } from './llm-run.entity';
import { LlmService } from './llm.service';

@Module({
  imports: [TypeOrmModule.forFeature([LlmRunEntity]), SettingModule],
  controllers: [LlmController],
  providers: [LlmService, LlmAuditService],
  exports: [LlmService, LlmAuditService],
})
export class LlmModule {}
