import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ChatThrottleGuard } from '../../common/guards/chat-throttle.guard';
import { AnalysisModule } from '../analysis/analysis.module';
import { LlmModule } from '../llm/llm.module';
import { MarketModule } from '../market/market.module';
import { SettingModule } from '../setting/setting.module';
import { SignalModule } from '../signal/signal.module';
import { ChatContextBuilderService } from './chat-context-builder.service';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ChatStreamService } from './chat-stream.service';
import { ChatToolExecutorService } from './chat-tool-executor.service';
import { ChatToolRegistryService } from './chat-tool-registry.service';
import { ChatMessageEntity } from './entities/chat-message.entity';
import { ChatSessionEntity } from './entities/chat-session.entity';
import { MdSkillLoaderService } from './md-skill-loader.service';
import { MdSkillMatcherService } from './md-skill-matcher.service';
import { GetCandlesTool } from './tools/get-candles.tool';
import { GetEnvironmentTool } from './tools/get-environment.tool';
import { GetIndicatorsTool } from './tools/get-indicators.tool';
import { GetMarketOverviewTool } from './tools/get-market-overview.tool';
import { GetSignalsTool } from './tools/get-signals.tool';
import { GetStructureTool } from './tools/get-structure.tool';
import { BaseChatTool } from './tools/base-chat-tool';

@Module({
  imports: [
    TypeOrmModule.forFeature([ChatSessionEntity, ChatMessageEntity]),
    AnalysisModule,
    MarketModule,
    SignalModule,
    SettingModule,
    LlmModule,
  ],
  controllers: [ChatController],
  providers: [
    ChatService,
    ChatStreamService,
    ChatContextBuilderService,
    ChatToolExecutorService,
    MdSkillLoaderService,
    MdSkillMatcherService,
    ChatThrottleGuard,
    GetMarketOverviewTool,
    GetIndicatorsTool,
    GetStructureTool,
    GetEnvironmentTool,
    GetCandlesTool,
    GetSignalsTool,
    {
      provide: 'CHAT_TOOLS',
      inject: [
        GetMarketOverviewTool,
        GetIndicatorsTool,
        GetStructureTool,
        GetEnvironmentTool,
        GetCandlesTool,
        GetSignalsTool,
      ],
      useFactory: (
        marketOverview: GetMarketOverviewTool,
        indicators: GetIndicatorsTool,
        structure: GetStructureTool,
        environment: GetEnvironmentTool,
        candles: GetCandlesTool,
        signals: GetSignalsTool,
      ): BaseChatTool[] => [
        marketOverview,
        indicators,
        structure,
        environment,
        candles,
        signals,
      ],
    },
    {
      provide: ChatToolRegistryService,
      inject: ['CHAT_TOOLS'],
      useFactory: (tools: BaseChatTool[]) => new ChatToolRegistryService(tools),
    },
  ],
  exports: [ChatService],
})
export class ChatModule {}
