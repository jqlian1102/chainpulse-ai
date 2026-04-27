import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { LlmModule } from '../llm/llm.module';
import { AlertEntity } from '../alert/alert.entity';
import { MarketCandleEntity } from '../market/market-candle.entity';
import { SignalCandidateEntity } from '../signal/signal-candidate.entity';
import { SymbolEntity } from '../symbol/symbol.entity';
import { AnalysisClient } from './analysis.client';
import { AnalysisController } from './analysis.controller';
import { AnalysisService } from './analysis.service';
import { EnvironmentSnapshotEntity } from './entities/environment-snapshot.entity';
import { IndicatorSnapshotEntity } from './entities/indicator-snapshot.entity';
import { StructureSnapshotEntity } from './entities/structure-snapshot.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      IndicatorSnapshotEntity,
      StructureSnapshotEntity,
      EnvironmentSnapshotEntity,
      MarketCandleEntity,
      AlertEntity,
      SignalCandidateEntity,
      SymbolEntity,
    ]),
    LlmModule,
  ],
  controllers: [AnalysisController],
  providers: [AnalysisService, AnalysisClient],
  exports: [AnalysisService, AnalysisClient],
})
export class AnalysisModule {}
