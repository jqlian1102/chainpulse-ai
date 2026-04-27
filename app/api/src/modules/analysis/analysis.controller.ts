import { Controller, Get, Query } from '@nestjs/common';

import { AnalysisService } from './analysis.service';
import { DashboardOverviewDto, SymbolOverviewDto } from './dto/dashboard-overview.dto';
import { AnalysisSummaryDto } from './dto/analysis-summary.dto';
import { DashboardStatusDto } from './dto/dashboard-status.dto';
import { LatestAnalysisQueryDto } from './dto/latest-analysis-query.dto';
import { TerminalSnapshotDto, TerminalSnapshotQueryDto } from './dto/terminal-snapshot.dto';
import { EnvironmentSnapshotEntity } from './entities/environment-snapshot.entity';
import { IndicatorSnapshotEntity } from './entities/indicator-snapshot.entity';
import { StructureSnapshotEntity } from './entities/structure-snapshot.entity';

@Controller('analysis')
export class AnalysisController {
  constructor(private readonly analysisService: AnalysisService) {}

  @Get('indicators/latest')
  async getLatestIndicators(
    @Query() query: LatestAnalysisQueryDto,
  ): Promise<IndicatorSnapshotEntity> {
    return this.analysisService.getLatestIndicators(query);
  }

  @Get('structure/latest')
  async getLatestStructure(
    @Query() query: LatestAnalysisQueryDto,
  ): Promise<StructureSnapshotEntity> {
    return this.analysisService.getLatestStructure(query);
  }

  @Get('environment/latest')
  async getLatestEnvironment(
    @Query() query: LatestAnalysisQueryDto,
  ): Promise<EnvironmentSnapshotEntity> {
    return this.analysisService.getLatestEnvironment(query);
  }

  @Get('summary/latest')
  async getLatestSummary(
    @Query() query: LatestAnalysisQueryDto,
  ): Promise<AnalysisSummaryDto> {
    return this.analysisService.getLatestSummary(query);
  }

  @Get('dashboard/status')
  async getDashboardStatus(): Promise<DashboardStatusDto> {
    return this.analysisService.getDashboardStatus();
  }

  @Get('dashboard/overview')
  async getDashboardOverview(): Promise<DashboardOverviewDto> {
    return this.analysisService.getDashboardOverview();
  }

  @Get('symbol/overview')
  async getSymbolOverview(
    @Query() query: LatestAnalysisQueryDto,
  ): Promise<SymbolOverviewDto> {
    return this.analysisService.getSymbolOverview(query);
  }

  @Get('terminal/snapshot')
  async getTerminalSnapshot(
    @Query() query: TerminalSnapshotQueryDto,
  ): Promise<TerminalSnapshotDto> {
    return this.analysisService.getTerminalSnapshot(query);
  }
}
