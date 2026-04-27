import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { In, Repository } from 'typeorm';

import { AnalysisSummaryDto } from '../analysis/dto/analysis-summary.dto';
import { DashboardStatusItemDto } from '../analysis/dto/dashboard-status.dto';
import { SettingService } from '../setting/setting.service';
import { LlmRunEntity } from './llm-run.entity';

interface MarketSummaryInput {
  symbol: string;
  latest_price: string;
  environment_label: string;
  context_4h: string;
  context_1h: string;
  context_15m: string;
  context_5m: string;
  alignment_status: string;
  risk_level: string;
  trade_permission: boolean;
  key_levels: {
    support: string[];
    resistance: string[];
  };
}

interface LlmProviderConfig {
  apiKey: string | null;
  baseUrl: string;
  model: string;
}

interface LlmTaskConfig {
  primary: LlmProviderConfig;
  backup: LlmProviderConfig;
  promptVersion: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
}

interface LlmProviderResponse {
  content: string;
  tokenIn: number | null;
  tokenOut: number | null;
  latencyMs: number;
  modelName: string;
  toolCalls?: ChatToolCall[];
}

interface CircuitState {
  consecutiveFailures: number;
  openUntil: number | null;
}

interface MarketSummaryResult {
  summary: AnalysisSummaryDto;
  run_status: string;
}

export interface SignalJudgeInput {
  signal_uuid: string;
  symbol: string;
  setup_type: string;
  direction: string;
  rule_score: number;
  score_breakdown: unknown;
  context_4h: string;
  context_1h: string;
  context_15m: string;
  context_5m: string;
  risk_flags: string[];
  entry_zone: [string | null, string | null];
  stop_loss: string | null;
  tp1: string | null;
  tp2: string | null;
  rr_estimate: number;
}

export interface SignalJudgeResult {
  llm_score: number;
  judge_label: 'approve' | 'cautious' | 'reject';
  position_hint_adjustment: 'light' | 'medium' | 'heavy' | 'unchanged';
  key_risk_comment: string;
  final_reasoning: string;
  run_status: string;
}

export interface SignalCardInput {
  signal_uuid: string;
  symbol: string;
  setup_type: string;
  direction: string;
  final_score: number;
  position_hint: string | null;
  entry_zone: [string | null, string | null];
  stop_loss: string | null;
  tp1: string | null;
  tp2: string | null;
  do_reason: string | null;
  no_trade_reason: string | null;
  risk_flags: string[];
  environment_label: string | null;
}

export interface SignalCardResult {
  telegram_short_message: string;
  web_detail_message: string;
  risk_warning_text: string;
  invalidation_explanation: string;
  run_status: string;
}

export interface NoTradeExplainInput {
  signal_uuid: string;
  symbol: string;
  setup_type: string;
  direction: string;
  environment_label: string | null;
  alignment_status: string | null;
  risk_level: string | null;
  rule_score: number;
  llm_score: number;
  final_score: number;
  key_risk_comment: string;
  context_4h: string;
  context_1h: string;
  context_15m: string;
  context_5m: string;
  risk_flags: string[];
  entry_zone: [string | null, string | null];
  stop_loss: string | null;
  tp1: string | null;
  tp2: string | null;
}

export interface NoTradeExplainResult {
  no_trade_reason: string;
  next_observation: string;
  run_status: string;
}

export interface TradeReviewInput {
  trade_uuid: string;
  symbol: string;
  setup_type: string;
  direction: string;
  signal_context: Record<string, unknown>;
  entry_price: string | null;
  exit_price: string | null;
  stop_loss: string | null;
  tp1: string | null;
  pnl_percent: string | null;
  rr_realized: string | null;
  followed_plan: boolean | null;
  execution_notes: string | null;
  result_label: string;
}

export interface TradeReviewResult {
  review_summary: string;
  model_effectiveness: string;
  execution_quality: 'excellent' | 'good' | 'acceptable' | 'poor';
  outcome_quality: 'excellent' | 'good' | 'acceptable' | 'poor';
  key_lesson: string;
  next_time_suggestion: string;
  tags: string[];
  run_status: string;
}

export interface KnowledgeDistillInput {
  period_review_id: string;
  period: string;
  sample_size: number;
  win_rate: number;
  avg_rr: number;
  best_setup_type: string | null;
  worst_setup_type: string | null;
  summary: {
    overview: string;
    strongest_edge: string;
    weakest_edge: string;
  };
  high_risk_patterns: string[];
  execution_biases: string[];
}

export interface KnowledgeEntryResult {
  title: string;
  knowledge_type:
    | 'success_pattern'
    | 'failure_pattern'
    | 'high_risk_pattern'
    | 'filter_suggestion'
    | 'execution_bias';
  setup_type: string | null;
  market_condition: string | null;
  description: string;
  success_pattern: string;
  failure_pattern: string;
  suggested_action: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface KnowledgeDistillResult {
  knowledge_entries: KnowledgeEntryResult[];
  run_status: string;
}

export interface ChatToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ChatToolCall {
  id: string;
  function: {
    name: string;
    arguments: string;
  };
}

export interface ChatConversationMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: ChatToolCall[];
  tool_call_id?: string;
}

export interface ChatToolExecutionResult {
  toolCallId: string;
  toolName: string;
  args: Record<string, unknown>;
  success: boolean;
  result: unknown;
  snapshot_time?: string | null;
  error?: string | null;
}

export interface ChatWithToolsInput {
  messages: ChatConversationMessage[];
  tools?: ChatToolDefinition[];
  defaultSymbol?: string;
  taskType?: string;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
  toolRunner?: (toolCalls: ChatToolCall[]) => Promise<ChatToolExecutionResult[]>;
  onToolCall?: (toolCall: ChatToolCall) => void;
  onToolResult?: (result: ChatToolExecutionResult) => void;
}

export interface ChatWithToolsStreamInput extends ChatWithToolsInput {
  onToken?: (token: string) => void;
}

export interface ChatWithToolsOutput {
  message: ChatConversationMessage;
  toolCallHistory: ChatToolCall[];
  usage: {
    tokenIn: number;
    tokenOut: number;
  };
  latencyMs: number;
  modelName: string;
  runUuid: string | null;
}

@Injectable()
export class LlmService {
  private readonly circuitState = new Map<string, CircuitState>();
  private readonly circuitOpenMs: number;
  private readonly taskName = 'market_summary';

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(LlmRunEntity)
    private readonly llmRunRepository: Repository<LlmRunEntity>,
    private readonly settingService: SettingService,
  ) {
    this.circuitOpenMs = Number(
      this.configService.get<string>('LLM_CIRCUIT_OPEN_MS') ?? '300000',
    );
  }

  async generateMarketSummary(
    input: MarketSummaryInput,
  ): Promise<MarketSummaryResult> {
    const taskConfig = await this.getMarketSummaryConfig();
    const fallback = this.buildFallbackMarketSummary(input);
    const disabled = await this.useDisabledFallback({
      taskType: this.taskName,
      promptVersion: taskConfig.promptVersion,
      relatedEntityType: null,
      relatedEntityId: null,
      inputPayload: input,
      outputPayload: fallback,
      result: {
        summary: fallback,
        run_status: 'degraded',
      },
    });

    if (disabled) {
      return disabled;
    }

    const now = Date.now();
    const circuit = this.getCircuitState(this.taskName);

    if (this.isCircuitOpen(circuit, now)) {
      await this.saveRun({
        taskType: this.taskName,
        modelName: 'template_fallback',
        promptVersion: taskConfig.promptVersion,
        relatedEntityType: null,
        relatedEntityId: null,
        inputPayload: input,
        outputPayload: fallback,
        tokenIn: null,
        tokenOut: null,
        latencyMs: 0,
        status: 'degraded',
        errorMessage: `market_summary circuit breaker is open until ${new Date(circuit.openUntil!).toISOString()}`,
      });

      return {
        summary: fallback,
        run_status: 'degraded',
      };
    }

    const providers = [
      { name: 'primary', config: taskConfig.primary, status: 'success' },
      { name: 'backup', config: taskConfig.backup, status: 'fallback' },
    ] as const;
    const errors: string[] = [];

    for (const provider of providers) {
      if (!provider.config.apiKey) {
        errors.push(`${provider.name} provider is not configured`);
        continue;
      }

      try {
        const prompt = this.buildMarketSummaryPrompt(input);
        const response = await this.callProvider(
          provider.config,
          taskConfig,
          prompt.system,
          prompt.user,
        );
        const summary = this.validateMarketSummaryResponse(
          this.parseStructuredJsonContent(response.content),
        );

        this.resetCircuit(this.taskName);
        await this.saveRun({
          taskType: this.taskName,
          modelName: response.modelName,
          promptVersion: taskConfig.promptVersion,
          relatedEntityType: null,
          relatedEntityId: null,
          inputPayload: input,
          outputPayload: summary,
          tokenIn: response.tokenIn,
          tokenOut: response.tokenOut,
          latencyMs: response.latencyMs,
          status: provider.status,
          errorMessage: errors.length > 0 ? errors.join(' | ') : null,
        });

        return {
          summary,
          run_status: provider.status,
        };
      } catch (error) {
        errors.push(
          error instanceof Error ? error.message : `${provider.name} provider failed`,
        );
      }
    }

    this.recordFailure(this.taskName, now);
    await this.saveRun({
      taskType: this.taskName,
      modelName: 'template_fallback',
      promptVersion: taskConfig.promptVersion,
      relatedEntityType: null,
      relatedEntityId: null,
      inputPayload: input,
      outputPayload: fallback,
      tokenIn: null,
      tokenOut: null,
      latencyMs: 0,
      status: 'degraded',
      errorMessage: errors.join(' | '),
    });

    return {
      summary: fallback,
      run_status: 'degraded',
    };
  }

  async generateSignalJudge(
    input: SignalJudgeInput,
  ): Promise<SignalJudgeResult> {
    const taskType = 'signal_judge';
    const taskConfig = await this.getSignalJudgeConfig();
    const fallback = this.buildFallbackSignalJudge(input);
    const disabled = await this.useDisabledFallback({
      taskType,
      promptVersion: taskConfig.promptVersion,
      relatedEntityType: 'signal',
      relatedEntityId: input.signal_uuid,
      inputPayload: input,
      outputPayload: fallback,
      result: fallback,
    });

    if (disabled) {
      return disabled;
    }

    const now = Date.now();
    const circuit = this.getCircuitState(taskType);

    if (this.isCircuitOpen(circuit, now)) {
      await this.saveRun({
        taskType,
        modelName: 'template_fallback',
        promptVersion: taskConfig.promptVersion,
        relatedEntityType: 'signal',
        relatedEntityId: input.signal_uuid,
        inputPayload: input,
        outputPayload: fallback,
        tokenIn: null,
        tokenOut: null,
        latencyMs: 0,
        status: 'degraded',
        errorMessage: `signal_judge circuit breaker is open until ${new Date(circuit.openUntil!).toISOString()}`,
      });

      return fallback;
    }

    const providers = [
      { name: 'primary', config: taskConfig.primary, status: 'success' },
      { name: 'backup', config: taskConfig.backup, status: 'fallback' },
    ] as const;
    const errors: string[] = [];

    for (const provider of providers) {
      if (!provider.config.apiKey) {
        errors.push(`${provider.name} provider is not configured`);
        continue;
      }

      try {
        const prompt = this.buildSignalJudgePrompt(input);
        const response = await this.callProvider(
          provider.config,
          taskConfig,
          prompt.system,
          prompt.user,
        );
        const judgement = this.validateSignalJudgeResponse(
          this.parseStructuredJsonContent(response.content),
        );

        this.resetCircuit(taskType);
        await this.saveRun({
          taskType,
          modelName: response.modelName,
          promptVersion: taskConfig.promptVersion,
          relatedEntityType: 'signal',
          relatedEntityId: input.signal_uuid,
          inputPayload: input,
          outputPayload: judgement,
          tokenIn: response.tokenIn,
          tokenOut: response.tokenOut,
          latencyMs: response.latencyMs,
          status: provider.status,
          errorMessage: errors.length > 0 ? errors.join(' | ') : null,
        });

        return {
          ...judgement,
          run_status: provider.status,
        };
      } catch (error) {
        errors.push(
          error instanceof Error ? error.message : `${provider.name} provider failed`,
        );
      }
    }

    this.recordFailure(taskType, now);
    await this.saveRun({
      taskType,
      modelName: 'template_fallback',
      promptVersion: taskConfig.promptVersion,
      relatedEntityType: 'signal',
      relatedEntityId: input.signal_uuid,
      inputPayload: input,
      outputPayload: fallback,
      tokenIn: null,
      tokenOut: null,
      latencyMs: 0,
      status: 'degraded',
      errorMessage: errors.join(' | '),
    });

    return fallback;
  }

  async generateSignalCard(
    input: SignalCardInput,
  ): Promise<SignalCardResult> {
    const taskType = 'signal_card';
    const taskConfig = await this.getSignalCardConfig();
    const fallback = this.buildFallbackSignalCard(input);
    const disabled = await this.useDisabledFallback({
      taskType,
      promptVersion: taskConfig.promptVersion,
      relatedEntityType: 'signal',
      relatedEntityId: input.signal_uuid,
      inputPayload: input,
      outputPayload: fallback,
      result: fallback,
    });

    if (disabled) {
      return disabled;
    }

    const now = Date.now();
    const circuit = this.getCircuitState(taskType);

    if (this.isCircuitOpen(circuit, now)) {
      await this.saveRun({
        taskType,
        modelName: 'template_fallback',
        promptVersion: taskConfig.promptVersion,
        relatedEntityType: 'signal',
        relatedEntityId: input.signal_uuid,
        inputPayload: input,
        outputPayload: fallback,
        tokenIn: null,
        tokenOut: null,
        latencyMs: 0,
        status: 'degraded',
        errorMessage: `signal_card circuit breaker is open until ${new Date(circuit.openUntil!).toISOString()}`,
      });

      return fallback;
    }

    const providers = [
      { name: 'primary', config: taskConfig.primary, status: 'success' },
      { name: 'backup', config: taskConfig.backup, status: 'fallback' },
    ] as const;
    const errors: string[] = [];

    for (const provider of providers) {
      if (!provider.config.apiKey) {
        errors.push(`${provider.name} provider is not configured`);
        continue;
      }

      try {
        const prompt = this.buildSignalCardPrompt(input);
        const response = await this.callProvider(
          provider.config,
          taskConfig,
          prompt.system,
          prompt.user,
        );
        const validatedCard = this.validateSignalCardResponse(
          this.parseStructuredJsonContent(response.content),
        );
        const card = {
          ...validatedCard,
          telegram_short_message: this.ensureTelegramReasonLine(
            validatedCard.telegram_short_message,
            input.do_reason,
          ),
        };

        this.resetCircuit(taskType);
        await this.saveRun({
          taskType,
          modelName: response.modelName,
          promptVersion: taskConfig.promptVersion,
          relatedEntityType: 'signal',
          relatedEntityId: input.signal_uuid,
          inputPayload: input,
          outputPayload: card,
          tokenIn: response.tokenIn,
          tokenOut: response.tokenOut,
          latencyMs: response.latencyMs,
          status: provider.status,
          errorMessage: errors.length > 0 ? errors.join(' | ') : null,
        });

        return {
          ...card,
          run_status: provider.status,
        };
      } catch (error) {
        errors.push(
          error instanceof Error ? error.message : `${provider.name} provider failed`,
        );
      }
    }

    this.recordFailure(taskType, now);
    await this.saveRun({
      taskType,
      modelName: 'template_fallback',
      promptVersion: taskConfig.promptVersion,
      relatedEntityType: 'signal',
      relatedEntityId: input.signal_uuid,
      inputPayload: input,
      outputPayload: fallback,
      tokenIn: null,
      tokenOut: null,
      latencyMs: 0,
      status: 'degraded',
      errorMessage: errors.join(' | '),
    });

    return fallback;
  }

  async generateNoTradeExplain(
    input: NoTradeExplainInput,
  ): Promise<NoTradeExplainResult> {
    const taskType = 'no_trade_explain';
    const taskConfig = await this.getNoTradeExplainConfig();
    const fallback = this.buildFallbackNoTradeExplain(input);
    const disabled = await this.useDisabledFallback({
      taskType,
      promptVersion: taskConfig.promptVersion,
      relatedEntityType: 'signal',
      relatedEntityId: input.signal_uuid,
      inputPayload: input,
      outputPayload: fallback,
      result: fallback,
    });

    if (disabled) {
      return disabled;
    }

    const now = Date.now();
    const circuit = this.getCircuitState(taskType);

    if (this.isCircuitOpen(circuit, now)) {
      await this.saveRun({
        taskType,
        modelName: 'template_fallback',
        promptVersion: taskConfig.promptVersion,
        relatedEntityType: 'signal',
        relatedEntityId: input.signal_uuid,
        inputPayload: input,
        outputPayload: fallback,
        tokenIn: null,
        tokenOut: null,
        latencyMs: 0,
        status: 'degraded',
        errorMessage: `no_trade_explain circuit breaker is open until ${new Date(circuit.openUntil!).toISOString()}`,
      });

      return fallback;
    }

    const providers = [
      { name: 'primary', config: taskConfig.primary, status: 'success' },
      { name: 'backup', config: taskConfig.backup, status: 'fallback' },
    ] as const;
    const errors: string[] = [];

    for (const provider of providers) {
      if (!provider.config.apiKey) {
        errors.push(`${provider.name} provider is not configured`);
        continue;
      }

      try {
        const prompt = this.buildNoTradeExplainPrompt(input);
        const response = await this.callProvider(
          provider.config,
          taskConfig,
          prompt.system,
          prompt.user,
        );
        const explanation = this.validateNoTradeExplainResponse(
          this.parseStructuredJsonContent(response.content),
        );

        this.resetCircuit(taskType);
        await this.saveRun({
          taskType,
          modelName: response.modelName,
          promptVersion: taskConfig.promptVersion,
          relatedEntityType: 'signal',
          relatedEntityId: input.signal_uuid,
          inputPayload: input,
          outputPayload: explanation,
          tokenIn: response.tokenIn,
          tokenOut: response.tokenOut,
          latencyMs: response.latencyMs,
          status: provider.status,
          errorMessage: errors.length > 0 ? errors.join(' | ') : null,
        });

        return {
          ...explanation,
          run_status: provider.status,
        };
      } catch (error) {
        errors.push(
          error instanceof Error ? error.message : `${provider.name} provider failed`,
        );
      }
    }

    this.recordFailure(taskType, now);
    await this.saveRun({
      taskType,
      modelName: 'template_fallback',
      promptVersion: taskConfig.promptVersion,
      relatedEntityType: 'signal',
      relatedEntityId: input.signal_uuid,
      inputPayload: input,
      outputPayload: fallback,
      tokenIn: null,
      tokenOut: null,
      latencyMs: 0,
      status: 'degraded',
      errorMessage: errors.join(' | '),
    });

    return fallback;
  }

  async generateTradeReview(
    input: TradeReviewInput,
  ): Promise<TradeReviewResult> {
    const taskType = 'trade_review';
    const taskConfig = await this.getTradeReviewConfig();
    const fallback = this.buildFallbackTradeReview(input);
    const disabled = await this.useDisabledFallback({
      taskType,
      promptVersion: taskConfig.promptVersion,
      relatedEntityType: 'trade',
      relatedEntityId: input.trade_uuid,
      inputPayload: input,
      outputPayload: fallback,
      result: fallback,
    });

    if (disabled) {
      return disabled;
    }

    const now = Date.now();
    const circuit = this.getCircuitState(taskType);

    if (this.isCircuitOpen(circuit, now)) {
      await this.saveRun({
        taskType,
        modelName: 'template_fallback',
        promptVersion: taskConfig.promptVersion,
        relatedEntityType: 'trade',
        relatedEntityId: input.trade_uuid,
        inputPayload: input,
        outputPayload: fallback,
        tokenIn: null,
        tokenOut: null,
        latencyMs: 0,
        status: 'degraded',
        errorMessage: `trade_review circuit breaker is open until ${new Date(circuit.openUntil!).toISOString()}`,
      });

      return fallback;
    }

    const providers = [
      { name: 'primary', config: taskConfig.primary, status: 'success' },
      { name: 'backup', config: taskConfig.backup, status: 'fallback' },
    ] as const;
    const errors: string[] = [];

    for (const provider of providers) {
      if (!provider.config.apiKey) {
        errors.push(`${provider.name} provider is not configured`);
        continue;
      }

      try {
        const prompt = this.buildTradeReviewPrompt(input);
        const response = await this.callProvider(
          provider.config,
          taskConfig,
          prompt.system,
          prompt.user,
        );
        const review = this.validateTradeReviewResponse(
          this.parseStructuredJsonContent(response.content),
        );

        this.resetCircuit(taskType);
        await this.saveRun({
          taskType,
          modelName: response.modelName,
          promptVersion: taskConfig.promptVersion,
          relatedEntityType: 'trade',
          relatedEntityId: input.trade_uuid,
          inputPayload: input,
          outputPayload: review,
          tokenIn: response.tokenIn,
          tokenOut: response.tokenOut,
          latencyMs: response.latencyMs,
          status: provider.status,
          errorMessage: errors.length > 0 ? errors.join(' | ') : null,
        });

        return {
          ...review,
          run_status: provider.status,
        };
      } catch (error) {
        errors.push(
          error instanceof Error ? error.message : `${provider.name} provider failed`,
        );
      }
    }

    this.recordFailure(taskType, now);
    await this.saveRun({
      taskType,
      modelName: 'template_fallback',
      promptVersion: taskConfig.promptVersion,
      relatedEntityType: 'trade',
      relatedEntityId: input.trade_uuid,
      inputPayload: input,
      outputPayload: fallback,
      tokenIn: null,
      tokenOut: null,
      latencyMs: 0,
      status: 'degraded',
      errorMessage: errors.join(' | '),
    });

    return fallback;
  }

  async generateKnowledgeDistill(
    input: KnowledgeDistillInput,
  ): Promise<KnowledgeDistillResult> {
    const taskType = 'knowledge_distill';
    const taskConfig = await this.getKnowledgeDistillConfig();
    const fallback = this.buildFallbackKnowledgeDistill(input);
    const disabled = await this.useDisabledFallback({
      taskType,
      promptVersion: taskConfig.promptVersion,
      relatedEntityType: 'period_review',
      relatedEntityId: input.period_review_id,
      inputPayload: input,
      outputPayload: fallback,
      result: fallback,
    });

    if (disabled) {
      return disabled;
    }

    const now = Date.now();
    const circuit = this.getCircuitState(taskType);

    if (this.isCircuitOpen(circuit, now)) {
      await this.saveRun({
        taskType,
        modelName: 'template_fallback',
        promptVersion: taskConfig.promptVersion,
        relatedEntityType: 'period_review',
        relatedEntityId: input.period_review_id,
        inputPayload: input,
        outputPayload: fallback,
        tokenIn: null,
        tokenOut: null,
        latencyMs: 0,
        status: 'degraded',
        errorMessage: `knowledge_distill circuit breaker is open until ${new Date(circuit.openUntil!).toISOString()}`,
      });

      return fallback;
    }

    const providers = [
      { name: 'primary', config: taskConfig.primary, status: 'success' },
      { name: 'backup', config: taskConfig.backup, status: 'fallback' },
    ] as const;
    const errors: string[] = [];

    for (const provider of providers) {
      if (!provider.config.apiKey) {
        errors.push(`${provider.name} provider is not configured`);
        continue;
      }

      try {
        const prompt = this.buildKnowledgeDistillPrompt(input);
        const response = await this.callProvider(
          provider.config,
          taskConfig,
          prompt.system,
          prompt.user,
        );
        const distilled = this.validateKnowledgeDistillResponse(
          this.parseStructuredJsonContent(response.content),
        );

        this.resetCircuit(taskType);
        await this.saveRun({
          taskType,
          modelName: response.modelName,
          promptVersion: taskConfig.promptVersion,
          relatedEntityType: 'period_review',
          relatedEntityId: input.period_review_id,
          inputPayload: input,
          outputPayload: distilled,
          tokenIn: response.tokenIn,
          tokenOut: response.tokenOut,
          latencyMs: response.latencyMs,
          status: provider.status,
          errorMessage: errors.length > 0 ? errors.join(' | ') : null,
        });

        return {
          ...distilled,
          run_status: provider.status,
        };
      } catch (error) {
        errors.push(
          error instanceof Error ? error.message : `${provider.name} provider failed`,
        );
      }
    }

    this.recordFailure(taskType, now);
    await this.saveRun({
      taskType,
      modelName: 'template_fallback',
      promptVersion: taskConfig.promptVersion,
      relatedEntityType: 'period_review',
      relatedEntityId: input.period_review_id,
      inputPayload: input,
      outputPayload: fallback,
      tokenIn: null,
      tokenOut: null,
      latencyMs: 0,
      status: 'degraded',
      errorMessage: errors.join(' | '),
    });

    return fallback;
  }

  async chatWithTools(input: ChatWithToolsInput): Promise<ChatWithToolsOutput> {
    const taskType = input.taskType ?? 'chat_response';
    const taskConfig = await this.getChatResponseConfig();
    const now = Date.now();
    const circuit = this.getCircuitState(taskType);
    const relatedEntityType = input.relatedEntityType ?? 'chat_session';
    const relatedEntityId = input.relatedEntityId ?? null;

    if (!(await this.settingService.isLlmEnabled())) {
      return this.runFallbackChatFlow(
        input,
        taskConfig.promptVersion,
        relatedEntityType,
        relatedEntityId,
        'llm disabled by system settings',
      );
    }

    if (this.isCircuitOpen(circuit, now)) {
      return this.runFallbackChatFlow(
        input,
        taskConfig.promptVersion,
        relatedEntityType,
        relatedEntityId,
        `chat_response circuit breaker is open until ${new Date(circuit.openUntil!).toISOString()}`,
      );
    }

    const providers = [
      { name: 'primary', config: taskConfig.primary, status: 'success' },
      { name: 'backup', config: taskConfig.backup, status: 'fallback' },
    ] as const;
    const errors: string[] = [];

    for (const provider of providers) {
      if (!provider.config.apiKey) {
        errors.push(`${provider.name} provider is not configured`);
        continue;
      }

      try {
        const startedAt = Date.now();
        const workingMessages = [...input.messages];
        const toolCallHistory: ChatToolCall[] = [];
        let totalTokenIn = 0;
        let totalTokenOut = 0;

        for (let loop = 0; loop < 4; loop += 1) {
          const response = await this.callProviderWithMessages(
            provider.config,
            taskConfig,
            workingMessages,
            input.tools ?? [],
          );

          totalTokenIn += response.tokenIn ?? 0;
          totalTokenOut += response.tokenOut ?? 0;

          if (response.toolCalls && response.toolCalls.length > 0) {
            if (!input.toolRunner) {
              throw new Error('tool runner is required for tool calls');
            }

            const assistantToolMessage: ChatConversationMessage = {
              role: 'assistant',
              content: response.content,
              tool_calls: response.toolCalls,
            };
            workingMessages.push(assistantToolMessage);

            for (const toolCall of response.toolCalls) {
              input.onToolCall?.(toolCall);
              toolCallHistory.push(toolCall);
            }

            const toolResults = await input.toolRunner(response.toolCalls);

            for (const toolResult of toolResults) {
              input.onToolResult?.(toolResult);
              workingMessages.push({
                role: 'tool',
                tool_call_id: toolResult.toolCallId,
                content: JSON.stringify(
                  toolResult.success
                    ? {
                        success: true,
                        data: toolResult.result,
                        snapshot_time: toolResult.snapshot_time ?? null,
                      }
                    : {
                        success: false,
                        error: toolResult.error ?? 'tool failed',
                      },
                ),
              });
            }

            continue;
          }

          if (typeof response.content === 'string' && response.content.trim().length > 0) {
            this.resetCircuit(taskType);
            const outputPayload = {
              message: response.content,
              tool_calls: toolCallHistory,
            };
            const runUuid = await this.saveRun({
              taskType,
              modelName: response.modelName,
              promptVersion: taskConfig.promptVersion,
              relatedEntityType,
              relatedEntityId,
              inputPayload: {
                messages: input.messages,
                tools: input.tools ?? [],
              },
              outputPayload,
              tokenIn: totalTokenIn,
              tokenOut: totalTokenOut,
              latencyMs: Date.now() - startedAt,
              status: provider.status,
              errorMessage: errors.length > 0 ? errors.join(' | ') : null,
            });

            return {
              message: {
                role: 'assistant',
                content: response.content,
              },
              toolCallHistory,
              usage: {
                tokenIn: totalTokenIn,
                tokenOut: totalTokenOut,
              },
              latencyMs: Date.now() - startedAt,
              modelName: response.modelName,
              runUuid,
            };
          }
        }

        throw new Error('chat tool loop exceeded maximum iterations');
      } catch (error) {
        errors.push(error instanceof Error ? error.message : 'chat provider failed');
      }
    }

    this.recordFailure(taskType, now);
    return this.runFallbackChatFlow(
      input,
      taskConfig.promptVersion,
      relatedEntityType,
      relatedEntityId,
      errors.join(' | ') || 'chat providers failed',
    );
  }

  async chatWithToolsStream(input: ChatWithToolsStreamInput): Promise<ChatWithToolsOutput> {
    const { onToken, ...rest } = input;
    const result = await this.chatWithTools(rest);

    if (result.message.content && onToken) {
      for (const token of Array.from(result.message.content)) {
        onToken(token);
      }
    }

    return result;
  }

  async getStatusSnapshot(): Promise<DashboardStatusItemDto> {
    const checkedAt = new Date().toISOString();
    const circuit = this.getCircuitState(this.taskName);
    const taskConfig = await this.getMarketSummaryConfig();
    const latestFailureNote = await this.getLatestFailureNote(this.taskName);
    const withFailureNote = (detail: string): string =>
      latestFailureNote ? `${detail} 最近失败原因：${latestFailureNote}` : detail;

    if (!(await this.settingService.isLlmEnabled())) {
      return {
        status: 'degraded',
        detail: withFailureNote(
          `LLM 总开关当前关闭，系统正在使用规则模板降级结果。当前主模型 ${taskConfig.primary.model}，备用模型 ${taskConfig.backup.model}。`,
        ),
        checked_at: checkedAt,
      };
    }

    if (this.isCircuitOpen(circuit, Date.now())) {
      return {
        status: 'degraded',
        detail: withFailureNote(
          `LLM 市场摘要节点熔断中，预计恢复时间 ${this.formatUtcToShanghai(
            new Date(circuit.openUntil!).toISOString(),
          )}。`,
        ),
        checked_at: checkedAt,
      };
    }

    if (!taskConfig.primary.apiKey) {
      return {
        status: 'degraded',
        detail: withFailureNote(
          `未配置 LLM 主模型密钥，当前使用模板降级结果。当前主模型 ${taskConfig.primary.model}，备用模型 ${taskConfig.backup.model}。`,
        ),
        checked_at: checkedAt,
      };
    }

    if (circuit.consecutiveFailures > 0) {
      return {
        status: 'degraded',
        detail: withFailureNote(
          `LLM 适配层最近出现 ${circuit.consecutiveFailures} 次失败，当前正在恢复中。`,
        ),
        checked_at: checkedAt,
      };
    }

    return {
      status: 'normal',
      detail: `LLM 适配层运行正常，可处理市场摘要任务。当前主模型 ${taskConfig.primary.model}，备用模型 ${taskConfig.backup.model}。`,
      checked_at: checkedAt,
    };
  }

  private async getLatestFailureNote(taskType: string): Promise<string | null> {
    const latestFailure = await this.llmRunRepository.findOne({
      where: {
        task_type: taskType,
        status: In(['degraded', 'failed']),
      },
      order: {
        created_at: 'DESC',
      },
    });

    if (!latestFailure?.error_message) {
      return null;
    }

    const timestampPattern =
      /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g;
    const hasTimestamp = timestampPattern.test(latestFailure.error_message);
    const normalized = latestFailure.error_message.replace(timestampPattern, (value) =>
      this.formatUtcToShanghai(value),
    );

    if (normalized.includes('circuit breaker is open until')) {
      return '熔断期间触发（LLM 熔断生效）。';
    }

    if (hasTimestamp) {
      return normalized;
    }

    return `${normalized}（发生时间 ${this.formatUtcToShanghai(
      latestFailure.created_at.toISOString(),
    )}）`;
  }

  private formatUtcToShanghai(value: string): string {
    return new Date(value).toLocaleString('zh-CN', {
      hour12: false,
      timeZone: 'Asia/Shanghai',
    });
  }

  private async useDisabledFallback<TResult>(params: {
    taskType: string;
    promptVersion: string;
    relatedEntityType: string | null;
    relatedEntityId: string | null;
    inputPayload: object;
    outputPayload: object;
    result: TResult;
  }): Promise<TResult | null> {
    if (await this.settingService.isLlmEnabled()) {
      return null;
    }

    await this.saveRun({
      taskType: params.taskType,
      modelName: 'llm_disabled',
      promptVersion: params.promptVersion,
      relatedEntityType: params.relatedEntityType,
      relatedEntityId: params.relatedEntityId,
      inputPayload: params.inputPayload,
      outputPayload: params.outputPayload,
      tokenIn: null,
      tokenOut: null,
      latencyMs: 0,
      status: 'degraded',
      errorMessage: 'llm disabled by system settings',
    });

    return params.result;
  }

  private async getMarketSummaryConfig(): Promise<LlmTaskConfig> {
    return {
      primary: await this.getPrimaryProviderConfig('small'),
      backup: await this.getBackupProviderConfig('small'),
      promptVersion: 'market_summary_v1',
      temperature: 0.2,
      maxTokens: 500,
      timeoutMs: 30_000,
    };
  }

  private async getSignalJudgeConfig(): Promise<LlmTaskConfig> {
    return {
      primary: await this.getPrimaryProviderConfig('strong'),
      backup: await this.getBackupProviderConfig('strong'),
      promptVersion: 'signal_judge_v1',
      temperature: 0.1,
      maxTokens: 500,
      timeoutMs: 30_000,
    };
  }

  private async getSignalCardConfig(): Promise<LlmTaskConfig> {
    return {
      primary: await this.getPrimaryProviderConfig('small'),
      backup: await this.getBackupProviderConfig('small'),
      promptVersion: 'signal_card_v1',
      temperature: 0.2,
      maxTokens: 800,
      timeoutMs: 30_000,
    };
  }

  private async getNoTradeExplainConfig(): Promise<LlmTaskConfig> {
    return {
      primary: await this.getPrimaryProviderConfig('small'),
      backup: await this.getBackupProviderConfig('small'),
      promptVersion: 'no_trade_explain_v1',
      temperature: 0.2,
      maxTokens: 600,
      timeoutMs: 30_000,
    };
  }

  private async getTradeReviewConfig(): Promise<LlmTaskConfig> {
    return {
      primary: await this.getPrimaryProviderConfig('strong'),
      backup: await this.getBackupProviderConfig('strong'),
      promptVersion: 'trade_review_v1',
      temperature: 0.2,
      maxTokens: 600,
      timeoutMs: 30_000,
    };
  }

  private async getKnowledgeDistillConfig(): Promise<LlmTaskConfig> {
    return {
      primary: await this.getPrimaryProviderConfig('strong'),
      backup: await this.getBackupProviderConfig('strong'),
      promptVersion: 'knowledge_distill_v1',
      temperature: 0.2,
      maxTokens: 1000,
      timeoutMs: 30_000,
    };
  }

  private async getChatResponseConfig(): Promise<LlmTaskConfig> {
    return {
      primary: await this.getPrimaryProviderConfig('strong'),
      backup: await this.getBackupProviderConfig('strong'),
      promptVersion: 'chat_response_v1',
      temperature: 0.3,
      maxTokens: 1_500,
      timeoutMs: 30_000,
    };
  }

  private async getPrimaryProviderConfig(
    tier: 'small' | 'strong',
  ): Promise<LlmProviderConfig> {
    const dashscopeApiKey = this.configService.get<string>('DASHSCOPE_API_KEY') ?? null;
    const modelFromSettings = await this.readPrimaryModelFromSettings();

    if (dashscopeApiKey) {
      return {
        apiKey: dashscopeApiKey,
        baseUrl:
          this.configService.get<string>('DASHSCOPE_BASE_URL') ??
          'https://dashscope.aliyuncs.com/compatible-mode/v1',
        model: modelFromSettings ?? this.readDashscopeModel(tier),
      };
    }

    return {
      apiKey: this.configService.get<string>('LLM_API_KEY') ?? null,
      baseUrl:
        this.configService.get<string>('LLM_API_BASE_URL') ??
        'https://api.openai.com/v1',
      model:
        modelFromSettings ??
        (tier === 'strong'
          ? this.configService.get<string>('LLM_MODEL_STRONG') ?? 'gpt-4o'
          : this.configService.get<string>('LLM_MODEL_SMALL') ?? 'gpt-4o-mini'),
    };
  }

  private async getBackupProviderConfig(
    tier: 'small' | 'strong',
  ): Promise<LlmProviderConfig> {
    const modelFromSettings = await this.readBackupModelFromSettings();

    return {
      apiKey: this.configService.get<string>('LLM_BACKUP_API_KEY') ?? null,
      baseUrl:
        this.configService.get<string>('LLM_BACKUP_API_BASE_URL') ??
        'https://api.openai.com/v1',
      model:
        modelFromSettings ??
        (tier === 'strong'
          ? this.configService.get<string>('LLM_BACKUP_MODEL_STRONG') ?? 'gpt-4o-mini'
          : this.configService.get<string>('LLM_BACKUP_MODEL_SMALL') ?? 'gpt-4o-mini'),
    };
  }

  private async readPrimaryModelFromSettings(): Promise<string | null> {
    const model = await this.settingService.getPrimaryModelName();
    return model.trim().length > 0 ? model.trim() : null;
  }

  private async readBackupModelFromSettings(): Promise<string | null> {
    const model = await this.settingService.getBackupModelName();
    return model.trim().length > 0 ? model.trim() : null;
  }

  private readDashscopeModel(tier: 'small' | 'strong'): string {
    if (tier === 'strong') {
      return (
        this.configService.get<string>('DASHSCOPE_MODEL_STRONG') ??
        this.configService.get<string>('LLM_MODEL_STRONG') ??
        'qwen-max'
      );
    }

    return (
      this.configService.get<string>('DASHSCOPE_MODEL_SMALL') ??
      this.configService.get<string>('LLM_MODEL_SMALL') ??
      'qwen-plus'
    );
  }

  private buildMarketSummaryPrompt(input: MarketSummaryInput): {
    system: string;
    user: string;
  } {
    return {
      system:
        'You are a BTC/ETH trading assistant. Output valid JSON only. ' +
        'Do not invent facts, do not alter numbers, stay conservative, and respond in Simplified Chinese.',
      user:
        'Generate a market summary with keys summary_short, summary_long, strategy_hint, risk_note, tradable_summary. ' +
        `Input JSON: ${JSON.stringify(input)}`,
    };
  }

  private buildFallbackMarketSummary(
    input: MarketSummaryInput,
  ): AnalysisSummaryDto {
    return {
      summary_short: `${input.symbol} 当前环境：${input.environment_label}，风险等级：${input.risk_level}`,
      summary_long:
        `4H: ${input.context_4h} | 1H: ${input.context_1h} | ` +
        `15m: ${input.context_15m} | 5m: ${input.context_5m}`,
      strategy_hint: this.mapFallbackStrategyHint(input),
      risk_note: input.trade_permission
        ? `请关注 ${input.key_levels.support[0] ?? '关键支撑'} 是否继续有效。`
        : '当前结构未满足交易条件，请先等待更清晰的周期一致性。',
      tradable_summary: input.trade_permission
        ? '当前允许交易，但仍需等待触发确认。'
        : '当前不建议交易，优先观望。',
    };
  }

  private buildFallbackSignalJudge(
    input: SignalJudgeInput,
  ): SignalJudgeResult {
    return {
      llm_score: Math.max(0, Math.min(100, Math.round(input.rule_score * 0.9))),
      judge_label: 'cautious',
      position_hint_adjustment: 'light',
      key_risk_comment: 'LLM 裁决不可用，当前结果来自规则系统，建议保守处理。',
      final_reasoning: `规则评分 ${input.rule_score}，LLM 暂不可用，当前按保守模式处理该信号。`,
      run_status: 'degraded',
    };
  }

  private buildFallbackSignalCard(
    input: SignalCardInput,
  ): SignalCardResult {
    const setupLabel = this.mapSetupTypeToChinese(input.setup_type);
    const directionLabel = input.direction === 'long' ? '做多' : '做空';
    const entryRange = `${input.entry_zone[0] ?? '-'}-${input.entry_zone[1] ?? '-'}`;
    const riskWarning =
      input.risk_flags.length > 0
        ? `请重点关注这些风险：${input.risk_flags.join('、')}。`
        : '请继续关注结构延续性和触发有效性。';

    return {
      telegram_short_message: this.ensureTelegramReasonLine(
        `${input.symbol} ${directionLabel} | ${setupLabel}\n` +
          `入场 ${entryRange} | 止损 ${input.stop_loss ?? '-'}\n` +
          `${this.mapPositionHintToChinese(input.position_hint)} | ` +
          `${input.do_reason ?? '关注结构是否继续成立'}`,
        input.do_reason,
      ),
      web_detail_message:
        `${input.symbol} 当前环境为 ${input.environment_label ?? '未知环境'}，` +
        `方向为${directionLabel}，模型为${setupLabel}。` +
        `${input.do_reason ?? '当前信号已通过规则与裁决链路，可进一步观察执行条件。'}`,
      risk_warning_text: riskWarning,
      invalidation_explanation: `若价格失守 ${input.stop_loss ?? '止损位'}，当前逻辑应视为失效。`,
      run_status: 'degraded',
    };
  }

  private buildFallbackNoTradeExplain(
    input: NoTradeExplainInput,
  ): NoTradeExplainResult {
    const directionLabel = input.direction === 'long' ? '做多' : '做空';
    const setupLabel = this.mapSetupTypeToChinese(input.setup_type);

    return {
      no_trade_reason:
        `${input.symbol} 当前不建议${directionLabel}，原因是 ${input.key_risk_comment}` +
        ` 当前环境为 ${input.environment_label ?? '未知环境'}，风险等级 ${input.risk_level ?? '未知'}，` +
        `模型 ${setupLabel} 暂时不适合执行。`,
      next_observation:
        '等待更清晰的多周期一致性、风险标记减少，或关键位重新确认后再观察。',
      run_status: 'degraded',
    };
  }

  private buildFallbackTradeReview(
    input: TradeReviewInput,
  ): TradeReviewResult {
    const directionLabel = input.direction === 'long' ? '做多' : '做空';
    const executionQuality = input.followed_plan === true ? 'good' : 'acceptable';
    const outcomeQuality = this.mapFallbackOutcomeQuality(
      input.result_label,
      input.pnl_percent,
      input.rr_realized,
    );

    return {
      review_summary:
        `${input.symbol} 这笔${directionLabel}交易结果为 ${input.result_label}，` +
        `当前复盘为降级模板，核心依据是结果标签、计划执行情况与实际盈亏。`,
      model_effectiveness:
        `${this.mapSetupTypeToChinese(input.setup_type)} 在本次环境中的有效性需要结合更多样本确认，当前先以结构和结果一致性做保守判断。`,
      execution_quality: executionQuality,
      outcome_quality: outcomeQuality,
      key_lesson:
        input.followed_plan === true
          ? '继续保持按计划执行，并在出场后记录触发原因。'
          : '减少临场偏离，先把执行纪律稳定下来。',
      next_time_suggestion:
        input.followed_plan === true
          ? '同类信号继续保留入场与出场截图，便于后续比较模型稳定性。'
          : '下次同类信号优先严格按预设止损止盈执行，避免临盘随意改计划。',
      tags: [
        input.setup_type,
        input.result_label,
        input.followed_plan === true ? 'followed_plan' : 'deviated_plan',
      ],
      run_status: 'degraded',
    };
  }

  private buildFallbackKnowledgeDistill(
    input: KnowledgeDistillInput,
  ): KnowledgeDistillResult {
    const entries: KnowledgeEntryResult[] = [];

    if (input.best_setup_type) {
      entries.push({
        title: `${this.mapSetupTypeToChinese(input.best_setup_type)}在当前周期更稳`,
        knowledge_type: 'success_pattern',
        setup_type: input.best_setup_type,
        market_condition: 'period_review',
        description: `当前周期样本数 ${input.sample_size}，胜率 ${Math.round(input.win_rate * 100)}%，平均 RR ${input.avg_rr.toFixed(2)}。${input.summary.strongest_edge}`,
        success_pattern: '顺着主环境执行，并等待结构确认后再入场。',
        failure_pattern: '环境不一致时提前入场，或在噪音结构里硬做信号。',
        suggested_action: `继续优先保留 ${input.best_setup_type} 在顺势环境下的机会，并持续积累样本。`,
        confidence: this.mapConfidence(input.sample_size),
      });
    }

    if (input.worst_setup_type) {
      entries.push({
        title: `${this.mapSetupTypeToChinese(input.worst_setup_type)}需要提高过滤门槛`,
        knowledge_type: 'high_risk_pattern',
        setup_type: input.worst_setup_type,
        market_condition: 'period_review',
        description: `${input.summary.weakest_edge} 当前周期中与该模型相关的风险需要重点规避。`,
        success_pattern: '只在环境和结构同时清晰时启用该模型。',
        failure_pattern: input.high_risk_patterns[0] ?? '容易在震荡和噪音环境中误触发。',
        suggested_action: `对 ${input.worst_setup_type} 提高启用门槛，必要时只保留高分样本。`,
        confidence: this.mapConfidence(input.sample_size),
      });
    }

    if (input.execution_biases.length > 0) {
      entries.push({
        title: '执行偏差会拖累策略统计质量',
        knowledge_type: 'execution_bias',
        setup_type: null,
        market_condition: 'all',
        description: `当前周期的主要执行偏差包括：${input.execution_biases.join('；')}。这些偏差会降低复盘结论的可信度。`,
        success_pattern: '严格按计划执行并保留入场、出场依据。',
        failure_pattern: input.execution_biases[0],
        suggested_action: '优先减少临盘改计划，并把执行偏差单独记录出来。',
        confidence: this.mapConfidence(input.sample_size),
      });
    }

    return {
      knowledge_entries: entries.slice(0, 5),
      run_status: 'degraded',
    };
  }

  private mapFallbackStrategyHint(input: MarketSummaryInput): string {
    if (!input.trade_permission) {
      return '以观望为主，等待更清晰的结构和一致性。';
    }

    if (input.environment_label.startsWith('uptrend')) {
      return '优先关注顺势回踩或突破后的确认机会。';
    }

    if (input.environment_label.startsWith('downtrend')) {
      return '优先等待反弹后的顺势做空确认，不追单。';
    }

    return '当前更适合等待区间突破后的方向确认。';
  }

  private parseStructuredJsonContent(content: string): Record<string, unknown> {
    const candidates = this.buildStructuredJsonCandidates(content);
    let lastError: Error | null = null;

    for (const candidate of candidates) {
      try {
        const parsed = JSON.parse(candidate) as unknown;

        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          throw new Error('provider returned non-object json');
        }

        return parsed as Record<string, unknown>;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error('invalid provider json');
      }
    }

    throw lastError ?? new Error('invalid provider json');
  }

  private buildStructuredJsonCandidates(content: string): string[] {
    const original = content.trim();
    const withoutFence = this.stripJsonFence(original);
    const extractedObject = this.extractJsonObject(withoutFence);
    const normalizedQuotes = original.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
    const normalizedWithoutFence = this.stripJsonFence(normalizedQuotes);
    const normalizedExtractedObject = this.extractJsonObject(normalizedWithoutFence);
    const candidates = [
      original,
      withoutFence,
      this.escapeRawNewlinesInJsonStrings(withoutFence),
      extractedObject,
      this.escapeRawNewlinesInJsonStrings(extractedObject),
      normalizedQuotes,
      normalizedWithoutFence,
      this.escapeRawNewlinesInJsonStrings(normalizedWithoutFence),
      normalizedExtractedObject,
      this.escapeRawNewlinesInJsonStrings(normalizedExtractedObject),
    ];
    const seen = new Set<string>();

    return candidates.filter((candidate) => {
      const trimmed = candidate.trim();
      if (trimmed.length === 0 || seen.has(trimmed)) {
        return false;
      }

      seen.add(trimmed);
      return true;
    });
  }

  private stripJsonFence(content: string): string {
    const fenced = content.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    return fenced?.[1]?.trim() ?? content;
  }

  private extractJsonObject(content: string): string {
    const start = content.indexOf('{');
    const end = content.lastIndexOf('}');

    if (start === -1 || end === -1 || end <= start) {
      return content;
    }

    return content.slice(start, end + 1).trim();
  }

  private escapeRawNewlinesInJsonStrings(content: string): string {
    let output = '';
    let inString = false;
    let escaping = false;

    for (let index = 0; index < content.length; index += 1) {
      const char = content[index];

      if (escaping) {
        output += char;
        escaping = false;
        continue;
      }

      if (char === '\\') {
        output += char;
        escaping = true;
        continue;
      }

      if (char === '"') {
        output += char;
        inString = !inString;
        continue;
      }

      if (inString && char === '\r') {
        if (content[index + 1] === '\n') {
          index += 1;
        }
        output += '\\n';
        continue;
      }

      if (inString && char === '\n') {
        output += '\\n';
        continue;
      }

      output += char;
    }

    return output;
  }

  private validateMarketSummaryResponse(
    payload: Record<string, unknown>,
  ): AnalysisSummaryDto {
    const summary = {
      summary_short: payload.summary_short,
      summary_long: payload.summary_long,
      strategy_hint: payload.strategy_hint,
      risk_note: payload.risk_note,
      tradable_summary: payload.tradable_summary,
    };

    for (const [key, value] of Object.entries(summary)) {
      if (typeof value !== 'string' || value.trim() === '') {
        throw new Error(`invalid market_summary field: ${key}`);
      }
    }

    return summary as AnalysisSummaryDto;
  }

  private buildSignalJudgePrompt(input: SignalJudgeInput): {
    system: string;
    user: string;
  } {
    return {
      system:
        'You are a BTC/ETH trading signal judge. Output valid JSON only. ' +
        'Do not invent facts, do not alter numeric inputs, stay conservative, and respond in Simplified Chinese.',
      user:
        'Judge the candidate signal and return JSON with keys llm_score, judge_label, ' +
        'position_hint_adjustment, key_risk_comment, final_reasoning. ' +
        'Use exactly one of approve/cautious/reject for judge_label, and exactly one of light/medium/heavy/unchanged for position_hint_adjustment. ' +
        `Input JSON: ${JSON.stringify(input)}`,
    };
  }

  private buildSignalCardPrompt(input: SignalCardInput): {
    system: string;
    user: string;
  } {
    return {
      system:
        'You are a BTC/ETH trading signal card writer. Output valid JSON only. ' +
        'Do not invent facts, do not alter numeric inputs, and respond in Simplified Chinese.',
      user:
        'Generate a signal card with keys telegram_short_message, web_detail_message, ' +
        'risk_warning_text, invalidation_explanation. ' +
        'The telegram_short_message must use Chinese labels for direction and position such as 做多/做空 and 轻仓/中仓/重仓. ' +
        'The telegram_short_message must explicitly include a line starting with "理由:" and use the provided do_reason when available. ' +
        `Input JSON: ${JSON.stringify(input)}`,
    };
  }

  private ensureTelegramReasonLine(message: string, doReason: string | null): string {
    const trimmedMessage = this.normalizeTelegramSignalMessage(message);
    const normalizedReason = doReason?.trim() || '关注结构是否继续成立';

    if (trimmedMessage.includes('理由:') || trimmedMessage.includes('做单理由:')) {
      return trimmedMessage;
    }

    return `${trimmedMessage}\n理由: ${normalizedReason}`;
  }

  private buildNoTradeExplainPrompt(input: NoTradeExplainInput): {
    system: string;
    user: string;
  } {
    return {
      system:
        'You are a BTC/ETH trading assistant explaining why a signal should not be traded. ' +
        'Output valid JSON only. Do not invent facts, do not alter numeric inputs, be conservative, and respond in Simplified Chinese.',
      user:
        'Generate a no-trade explanation with keys no_trade_reason and next_observation. ' +
        `Input JSON: ${JSON.stringify(input)}`,
    };
  }

  private buildTradeReviewPrompt(input: TradeReviewInput): {
    system: string;
    user: string;
  } {
    return {
      system:
        'You are a BTC/ETH trade review assistant. Output valid JSON only. ' +
        'Do not invent facts, do not alter numeric inputs, avoid vague motivational advice, and respond in Simplified Chinese.',
      user:
        'Generate a trade review with keys review_summary, model_effectiveness, execution_quality, ' +
        'outcome_quality, key_lesson, next_time_suggestion, tags. ' +
        `Input JSON: ${JSON.stringify(input)}`,
    };
  }

  private buildKnowledgeDistillPrompt(input: KnowledgeDistillInput): {
    system: string;
    user: string;
  } {
    return {
      system:
        'You are a BTC/ETH trading knowledge distillation assistant. Output valid JSON only. ' +
        'Do not invent facts, do not alter numeric inputs, keep claims grounded in the provided sample, and respond in Simplified Chinese.',
      user:
        'Generate JSON with key knowledge_entries. Each entry must include title, knowledge_type, setup_type, market_condition, description, success_pattern, failure_pattern, suggested_action, confidence. ' +
        `Input JSON: ${JSON.stringify(input)}`,
    };
  }

  private validateSignalJudgeResponse(
    payload: Record<string, unknown>,
  ): Omit<SignalJudgeResult, 'run_status'> {
    const llmScore = payload.llm_score;
    const judgeLabel = this.normalizeJudgeLabel(payload.judge_label);
    const positionHintAdjustment = this.normalizePositionHintAdjustment(
      payload.position_hint_adjustment,
    );
    const keyRiskComment = payload.key_risk_comment;
    const finalReasoning = payload.final_reasoning;

    if (typeof llmScore !== 'number' || Number.isNaN(llmScore)) {
      throw new Error('invalid signal_judge field: llm_score');
    }

    if (!judgeLabel) {
      throw new Error('invalid signal_judge field: judge_label');
    }

    if (!positionHintAdjustment) {
      throw new Error('invalid signal_judge field: position_hint_adjustment');
    }

    if (typeof keyRiskComment !== 'string' || keyRiskComment.trim().length <= 10) {
      throw new Error('invalid signal_judge field: key_risk_comment');
    }

    if (typeof finalReasoning !== 'string' || finalReasoning.trim().length <= 20) {
      throw new Error('invalid signal_judge field: final_reasoning');
    }

    return {
      llm_score: Math.max(0, Math.min(100, Math.round(llmScore))),
      judge_label: judgeLabel,
      position_hint_adjustment: positionHintAdjustment,
      key_risk_comment: keyRiskComment,
      final_reasoning: finalReasoning,
    };
  }

  private normalizeJudgeLabel(value: unknown): SignalJudgeResult['judge_label'] | null {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();

    if (['approve', 'approved', 'pass', 'yes', '通过', '批准', '建议', '可做'].includes(normalized)) {
      return 'approve';
    }

    if (
      ['cautious', 'caution', 'careful', '谨慎', '保守', '观望偏多', '轻仓观察'].includes(
        normalized,
      )
    ) {
      return 'cautious';
    }

    if (['reject', 'rejected', 'no', '否决', '拒绝', '不建议', '不可做'].includes(normalized)) {
      return 'reject';
    }

    return null;
  }

  private normalizePositionHintAdjustment(
    value: unknown,
  ): SignalJudgeResult['position_hint_adjustment'] | null {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();

    if (['light', 'small', '轻仓', '轻'].includes(normalized)) {
      return 'light';
    }

    if (['medium', 'normal', '中仓', '中'].includes(normalized)) {
      return 'medium';
    }

    if (['heavy', 'large', '重仓', '重'].includes(normalized)) {
      return 'heavy';
    }

    if (['unchanged', 'keep', '维持', '不变', '保持不变'].includes(normalized)) {
      return 'unchanged';
    }

    return null;
  }

  private normalizeTelegramSignalMessage(message: string): string {
    return message
      .trim()
      .replace(/方向:\s*long\b/gi, '方向: 做多')
      .replace(/方向:\s*short\b/gi, '方向: 做空')
      .replace(/方向为\s*long\b/gi, '方向为做多')
      .replace(/方向为\s*short\b/gi, '方向为做空')
      .replace(/仓位建议:\s*light\b/gi, '仓位建议: 轻仓')
      .replace(/仓位建议:\s*medium\b/gi, '仓位建议: 中仓')
      .replace(/仓位建议:\s*heavy\b/gi, '仓位建议: 重仓')
      .replace(/仓位建议:\s*unchanged\b/gi, '仓位建议: 保持不变');
  }

  private validateSignalCardResponse(
    payload: Record<string, unknown>,
  ): Omit<SignalCardResult, 'run_status'> {
    const telegramShortMessage = payload.telegram_short_message;
    const webDetailMessage = payload.web_detail_message;
    const riskWarningText = payload.risk_warning_text;
    const invalidationExplanation = payload.invalidation_explanation;

    for (const [key, value] of Object.entries({
      telegram_short_message: telegramShortMessage,
      web_detail_message: webDetailMessage,
      risk_warning_text: riskWarningText,
      invalidation_explanation: invalidationExplanation,
    })) {
      if (typeof value !== 'string' || value.trim() === '') {
        throw new Error(`invalid signal_card field: ${key}`);
      }
    }

    return {
      telegram_short_message: telegramShortMessage as string,
      web_detail_message: webDetailMessage as string,
      risk_warning_text: riskWarningText as string,
      invalidation_explanation: invalidationExplanation as string,
    };
  }

  private validateNoTradeExplainResponse(
    payload: Record<string, unknown>,
  ): Omit<NoTradeExplainResult, 'run_status'> {
    const noTradeReason = payload.no_trade_reason;
    const nextObservation = payload.next_observation;

    if (typeof noTradeReason !== 'string' || noTradeReason.trim().length <= 12) {
      throw new Error('invalid no_trade_explain field: no_trade_reason');
    }

    if (typeof nextObservation !== 'string' || nextObservation.trim().length <= 8) {
      throw new Error('invalid no_trade_explain field: next_observation');
    }

    return {
      no_trade_reason: noTradeReason,
      next_observation: nextObservation,
    };
  }

  private validateTradeReviewResponse(
    payload: Record<string, unknown>,
  ): Omit<TradeReviewResult, 'run_status'> {
    const reviewSummary = payload.review_summary;
    const modelEffectiveness = payload.model_effectiveness;
    const executionQuality = payload.execution_quality;
    const outcomeQuality = payload.outcome_quality;
    const keyLesson = payload.key_lesson;
    const nextTimeSuggestion = payload.next_time_suggestion;
    const tags = payload.tags;

    if (typeof reviewSummary !== 'string' || reviewSummary.trim().length <= 20) {
      throw new Error('invalid trade_review field: review_summary');
    }

    if (typeof modelEffectiveness !== 'string' || modelEffectiveness.trim().length <= 10) {
      throw new Error('invalid trade_review field: model_effectiveness');
    }

    if (!['excellent', 'good', 'acceptable', 'poor'].includes(String(executionQuality))) {
      throw new Error('invalid trade_review field: execution_quality');
    }

    if (!['excellent', 'good', 'acceptable', 'poor'].includes(String(outcomeQuality))) {
      throw new Error('invalid trade_review field: outcome_quality');
    }

    if (typeof keyLesson !== 'string' || keyLesson.trim().length <= 6) {
      throw new Error('invalid trade_review field: key_lesson');
    }

    if (typeof nextTimeSuggestion !== 'string' || nextTimeSuggestion.trim().length <= 8) {
      throw new Error('invalid trade_review field: next_time_suggestion');
    }

    if (
      !Array.isArray(tags) ||
      tags.length === 0 ||
      tags.some((item) => typeof item !== 'string' || item.trim() === '')
    ) {
      throw new Error('invalid trade_review field: tags');
    }

    return {
      review_summary: reviewSummary,
      model_effectiveness: modelEffectiveness,
      execution_quality: executionQuality as TradeReviewResult['execution_quality'],
      outcome_quality: outcomeQuality as TradeReviewResult['outcome_quality'],
      key_lesson: keyLesson,
      next_time_suggestion: nextTimeSuggestion,
      tags: tags as string[],
    };
  }

  private validateKnowledgeDistillResponse(
    payload: Record<string, unknown>,
  ): Omit<KnowledgeDistillResult, 'run_status'> {
    const knowledgeEntries = payload.knowledge_entries;

    if (!Array.isArray(knowledgeEntries) || knowledgeEntries.length === 0) {
      throw new Error('invalid knowledge_distill field: knowledge_entries');
    }

    return {
      knowledge_entries: knowledgeEntries.map((item) => {
        if (typeof item !== 'object' || item === null) {
          throw new Error('invalid knowledge_distill entry');
        }

        const entry = item as Record<string, unknown>;
        const title = entry.title;
        const knowledgeType = entry.knowledge_type;
        const setupType = entry.setup_type;
        const marketCondition = entry.market_condition;
        const description = entry.description;
        const successPattern = entry.success_pattern;
        const failurePattern = entry.failure_pattern;
        const suggestedAction = entry.suggested_action;
        const confidence = entry.confidence;

        if (typeof title !== 'string' || title.trim().length <= 5) {
          throw new Error('invalid knowledge_distill field: title');
        }

        if (
          ![
            'success_pattern',
            'failure_pattern',
            'high_risk_pattern',
            'filter_suggestion',
            'execution_bias',
          ].includes(String(knowledgeType))
        ) {
          throw new Error('invalid knowledge_distill field: knowledge_type');
        }

        for (const [key, value] of Object.entries({
          description,
          success_pattern: successPattern,
          failure_pattern: failurePattern,
          suggested_action: suggestedAction,
        })) {
          if (typeof value !== 'string' || value.trim().length <= 5) {
            throw new Error(`invalid knowledge_distill field: ${key}`);
          }
        }

        if (!['high', 'medium', 'low'].includes(String(confidence))) {
          throw new Error('invalid knowledge_distill field: confidence');
        }

        return {
          title,
          knowledge_type: knowledgeType as KnowledgeEntryResult['knowledge_type'],
          setup_type: typeof setupType === 'string' ? setupType : null,
          market_condition: typeof marketCondition === 'string' ? marketCondition : null,
          description: description as string,
          success_pattern: successPattern as string,
          failure_pattern: failurePattern as string,
          suggested_action: suggestedAction as string,
          confidence: confidence as KnowledgeEntryResult['confidence'],
        };
      }),
    };
  }

  private mapFallbackOutcomeQuality(
    resultLabel: string,
    pnlPercent: string | null,
    rrRealized: string | null,
  ): 'excellent' | 'good' | 'acceptable' | 'poor' {
    const rrValue = Number(rrRealized ?? 0);
    const pnlValue = Number(pnlPercent ?? 0);

    if (resultLabel === 'tp_hit' && rrValue > 2) {
      return 'excellent';
    }

    if (resultLabel === 'tp_hit' || pnlValue > 0) {
      return 'good';
    }

    if (resultLabel === 'breakeven' || pnlValue >= -0.2) {
      return 'acceptable';
    }

    return 'poor';
  }

  private mapConfidence(sampleSize: number): 'high' | 'medium' | 'low' {
    if (sampleSize >= 30) {
      return 'high';
    }

    if (sampleSize >= 15) {
      return 'medium';
    }

    return 'low';
  }

  private mapSetupTypeToChinese(value: string): string {
    if (value === 'trend_pullback') {
      return '趋势回踩确认';
    }

    if (value === 'breakout_confirm') {
      return '结构突破确认';
    }

    if (value === 'fake_break_reversal') {
      return '假突破反转';
    }

    return value;
  }

  private mapPositionHintToChinese(value: string | null): string {
    if (value === 'light') {
      return '轻仓';
    }

    if (value === 'medium') {
      return '中仓';
    }

    if (value === 'heavy') {
      return '重仓';
    }

    return '仓位待定';
  }

  private async runFallbackChatFlow(
    input: ChatWithToolsInput,
    promptVersion: string,
    relatedEntityType: string | null,
    relatedEntityId: string | null,
    errorMessage: string,
  ): Promise<ChatWithToolsOutput> {
    const latestUserMessage = this.extractLatestUserMessage(input.messages);
    const plannedToolCalls = this.planFallbackToolCalls(
      latestUserMessage,
      input.defaultSymbol ?? 'BTCUSDT',
      input.tools ?? [],
    );
    const toolResults =
      input.toolRunner && plannedToolCalls.length > 0
        ? await input.toolRunner(plannedToolCalls)
        : [];

    for (const toolCall of plannedToolCalls) {
      input.onToolCall?.(toolCall);
    }

    for (const toolResult of toolResults) {
      input.onToolResult?.(toolResult);
    }

    const content = this.buildFallbackChatResponse(latestUserMessage, toolResults);
    const runUuid = await this.saveRun({
      taskType: input.taskType ?? 'chat_response',
      modelName: 'chat_fallback',
      promptVersion,
      relatedEntityType,
      relatedEntityId,
      inputPayload: {
        messages: input.messages,
        tools: input.tools ?? [],
      },
      outputPayload: {
        message: content,
        tool_calls: plannedToolCalls,
      },
      tokenIn: 0,
      tokenOut: 0,
      latencyMs: 0,
      status: 'degraded',
      errorMessage,
    });

    return {
      message: {
        role: 'assistant',
        content,
      },
      toolCallHistory: plannedToolCalls,
      usage: {
        tokenIn: 0,
        tokenOut: 0,
      },
      latencyMs: 0,
      modelName: 'chat_fallback',
      runUuid,
    };
  }

  private extractLatestUserMessage(messages: ChatConversationMessage[]): string {
    const latestUserMessage = [...messages].reverse().find((item) => item.role === 'user');
    return latestUserMessage?.content ?? '请基于当前系统数据回答用户问题。';
  }

  private planFallbackToolCalls(
    latestUserMessage: string,
    defaultSymbol: string,
    tools: ChatToolDefinition[],
  ): ChatToolCall[] {
    const text = latestUserMessage.toLowerCase();
    const symbol = text.includes('eth') ? 'ETHUSDT' : defaultSymbol;
    const definitions = new Set(tools.map((tool) => tool.name));
    const calls: Array<{ name: string; args: Record<string, unknown> }> = [];

    if (
      (text.includes('btc') || text.includes('eth')) &&
      text.includes('哪个') &&
      definitions.has('get_market_overview')
    ) {
      calls.push({ name: 'get_market_overview', args: { symbol: 'BTCUSDT' } });
      calls.push({ name: 'get_market_overview', args: { symbol: 'ETHUSDT' } });
    } else if ((text.includes('k线') || text.includes('candles')) && definitions.has('get_candles')) {
      calls.push({ name: 'get_candles', args: { symbol, timeframe: this.inferTimeframe(text), limit: 20 } });
    } else if (
      (text.includes('ema') || text.includes('atr') || text.includes('指标')) &&
      definitions.has('get_indicators')
    ) {
      calls.push({ name: 'get_indicators', args: { symbol, timeframe: this.inferTimeframe(text) } });
    } else if (
      (text.includes('支撑') || text.includes('阻力') || text.includes('结构') || text.includes('突破')) &&
      definitions.has('get_structure')
    ) {
      calls.push({ name: 'get_structure', args: { symbol, timeframe: this.inferTimeframe(text, '15m') } });
    } else if (text.includes('信号') && definitions.has('get_signals')) {
      calls.push({ name: 'get_signals', args: { symbol, limit: 5 } });
    } else if (
      (text.includes('做多') || text.includes('适合做') || text.includes('环境')) &&
      definitions.has('get_environment')
    ) {
      calls.push({ name: 'get_environment', args: { symbol } });
      if (definitions.has('get_signals')) {
        calls.push({ name: 'get_signals', args: { symbol, limit: 5 } });
      }
    } else if (definitions.has('get_market_overview')) {
      calls.push({ name: 'get_market_overview', args: { symbol } });
    }

    return calls.map((item, index) => ({
      id: `toolcall_${index + 1}`,
      function: {
        name: item.name,
        arguments: JSON.stringify(item.args),
      },
    }));
  }

  private inferTimeframe(text: string, fallback = '1h'): string {
    if (text.includes('4h') || text.includes('4小时')) {
      return '4h';
    }
    if (text.includes('1h') || text.includes('1小时')) {
      return '1h';
    }
    if (text.includes('15m') || text.includes('15分钟')) {
      return '15m';
    }
    if (text.includes('5m') || text.includes('5分钟')) {
      return '5m';
    }
    return fallback;
  }

  private buildFallbackChatResponse(
    latestUserMessage: string,
    toolResults: ChatToolExecutionResult[],
  ): string {
    if (toolResults.length === 0) {
      return `已收到你的问题：“${latestUserMessage}”。当前聊天模型或工具链路不可用，请稍后重试。`;
    }

    const sections = toolResults.map((item) => {
      if (!item.success) {
        return `工具 ${item.toolName} 调用失败：${item.error ?? '未知错误'}。`;
      }

      const payload = item.result as Record<string, unknown>;
      const snapshotTime = this.readChatSnapshotTime(item, payload);

      if (item.toolName === 'get_market_overview') {
        return [
          snapshotTime ? `数据时间：${snapshotTime}` : null,
          `标的：${payload.symbol ?? '-'}`,
          `环境：${payload.environment_label ?? '未知'}，风险：${payload.risk_level ?? '未知'}。`,
          `交易许可：${payload.trade_permission ? '允许' : '不建议'}。`,
          `最新价：${payload.latest_price ?? '未知'}。`,
          `支撑位：${Array.isArray(payload.support_zones) ? payload.support_zones.join(' / ') : '暂无'}。`,
          `阻力位：${Array.isArray(payload.resistance_zones) ? payload.resistance_zones.join(' / ') : '暂无'}。`,
          `当前活跃信号数：${payload.active_signal_count ?? 0}，高优先级信号数：${payload.high_priority_signal_count ?? 0}。`,
        ]
          .filter(Boolean)
          .join('\n');
      }

      if (item.toolName === 'get_environment') {
        return [
          snapshotTime ? `数据时间：${snapshotTime}` : null,
          `环境标签：${payload.environment_label ?? '未知'}。`,
          `4H：${payload.context_4h ?? '-'}；1H：${payload.context_1h ?? '-'}；15m：${payload.context_15m ?? '-'}。`,
          `风险等级：${payload.risk_level ?? '未知'}；交易许可：${payload.trade_permission ? '允许' : '不建议'}。`,
          payload.no_trade_reason ? `不做单原因：${payload.no_trade_reason}` : null,
        ]
          .filter(Boolean)
          .join('\n');
      }

      if (item.toolName === 'get_indicators') {
        return [
          snapshotTime ? `数据时间：${snapshotTime}` : null,
          `周期：${payload.timeframe ?? '-'}`,
          `EMA7/21/55/100/200：${payload.ema7 ?? '-'} / ${payload.ema21 ?? '-'} / ${payload.ema55 ?? '-'} / ${payload.ema100 ?? '-'} / ${payload.ema200 ?? '-'}`,
          `ATR：${payload.atr ?? '-'}，波动率分数：${payload.volatility_score ?? '-'}，趋势斜率分数：${payload.trend_slope_score ?? '-'}`,
        ]
          .filter(Boolean)
          .join('\n');
      }

      if (item.toolName === 'get_structure') {
        return [
          snapshotTime ? `数据时间：${snapshotTime}` : null,
          `结构标签：${payload.structure_label ?? '未知'}，结构健康度：${payload.structure_health ?? '未知'}。`,
          `支撑区：${payload.support_zone_low ?? '-'} - ${payload.support_zone_high ?? '-'}`,
          `阻力区：${payload.resistance_zone_low ?? '-'} - ${payload.resistance_zone_high ?? '-'}`,
          `突破状态：${payload.breakout_status ?? '-'}，假突破状态：${payload.fake_break_status ?? '-'}`,
        ]
          .filter(Boolean)
          .join('\n');
      }

      if (item.toolName === 'get_signals') {
        const list = Array.isArray(payload.list) ? payload.list : [];
        if (list.length === 0) {
          return '当前没有符合条件的信号。';
        }
        return `当前信号：${list
          .slice(0, 3)
          .map((signal) => {
            const row = signal as Record<string, unknown>;
            return `${row.symbol} ${row.direction} ${row.setup_type} 分数 ${row.final_score ?? row.rule_score ?? '-'}`;
          })
          .join('；')}`;
      }

      if (item.toolName === 'get_candles') {
        const list = Array.isArray(item.result) ? item.result : [];
        const first = (list[0] ?? {}) as Record<string, unknown>;
        return [
          snapshotTime ? `数据时间：${snapshotTime}` : null,
          `已获取 ${list.length} 根 ${String(first.timeframe ?? '-')} K 线，最新收盘价 ${String(first.close ?? '-')}`,
        ]
          .filter(Boolean)
          .join('\n');
      }

      return JSON.stringify(item.result);
    });

    return [
      `问题：${latestUserMessage}`,
      ...sections,
      '以上回答基于系统当前可用数据生成，仅供交易辅助判断，请自行决策。',
    ].join('\n\n');
  }

  private readChatSnapshotTime(
    item: ChatToolExecutionResult,
    payload: Record<string, unknown>,
  ): string | null {
    const candidate =
      (typeof payload.snapshot_time === 'string' ? payload.snapshot_time : null) ??
      item.snapshot_time ??
      null;

    return candidate ? this.formatUtcToShanghai(candidate) : null;
  }

  private async callProviderWithMessages(
    provider: LlmProviderConfig,
    taskConfig: LlmTaskConfig,
    messages: ChatConversationMessage[],
    tools: ChatToolDefinition[],
  ): Promise<LlmProviderResponse> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), taskConfig.timeoutMs);
    const startedAt = Date.now();

    try {
      const response = await fetch(`${provider.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${provider.apiKey}`,
        },
        body: JSON.stringify({
          model: provider.model,
          temperature: taskConfig.temperature,
          max_tokens: taskConfig.maxTokens,
          messages,
          tools: tools.map((tool) => ({
            type: 'function',
            function: {
              name: tool.name,
              description: tool.description,
              parameters: tool.parameters,
            },
          })),
          tool_choice: tools.length > 0 ? 'auto' : undefined,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`provider returned ${response.status}`);
      }

      const payload = (await response.json()) as {
        choices?: Array<{
          message?: {
            content?: string | null;
            tool_calls?: Array<{
              id?: string;
              function?: {
                name?: string;
                arguments?: string;
              };
            }>;
          };
        }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
        };
      };

      const message = payload.choices?.[0]?.message;
      const toolCalls = (message?.tool_calls ?? [])
        .map((item, index) => {
          const name = item.function?.name;
          const argumentsText = item.function?.arguments;

          if (!name || typeof argumentsText !== 'string') {
            return null;
          }

          return {
            id: item.id ?? `toolcall_${index + 1}`,
            function: {
              name,
              arguments: argumentsText,
            },
          };
        })
        .filter((item): item is ChatToolCall => item !== null);

      const content = typeof message?.content === 'string' ? message.content : '';

      if (!content && toolCalls.length === 0) {
        throw new Error('provider returned empty chat response');
      }

      return {
        content,
        toolCalls,
        tokenIn: payload.usage?.prompt_tokens ?? null,
        tokenOut: payload.usage?.completion_tokens ?? null,
        latencyMs: Date.now() - startedAt,
        modelName: provider.model,
      };
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('provider timeout');
      }

      throw error instanceof Error ? error : new Error('provider failed');
    } finally {
      clearTimeout(timeout);
    }
  }

  private async callProvider(
    provider: LlmProviderConfig,
    taskConfig: LlmTaskConfig,
    systemPrompt: string,
    userPrompt: string,
  ): Promise<LlmProviderResponse> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), taskConfig.timeoutMs);
    const startedAt = Date.now();

    try {
      const response = await fetch(
        `${provider.baseUrl.replace(/\/$/, '')}/chat/completions`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${provider.apiKey}`,
          },
          body: JSON.stringify({
            model: provider.model,
            temperature: taskConfig.temperature,
            max_tokens: taskConfig.maxTokens,
            response_format: {
              type: 'json_object',
            },
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          }),
          signal: controller.signal,
        },
      );
      if (!response.ok) {
        throw new Error(`provider returned ${response.status}`);
      }

      const payload = (await response.json()) as {
        choices?: Array<{
          message?: {
            content?: string;
          };
        }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
        };
      };
      const content = payload.choices?.[0]?.message?.content;

      if (typeof content !== 'string' || content.trim() === '') {
        throw new Error('provider returned empty content');
      }

      return {
        content,
        tokenIn: payload.usage?.prompt_tokens ?? null,
        tokenOut: payload.usage?.completion_tokens ?? null,
        latencyMs: Date.now() - startedAt,
        modelName: provider.model,
      };
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('provider timeout');
      }

      throw error instanceof Error ? error : new Error('provider failed');
    } finally {
      clearTimeout(timeout);
    }
  }

  private getCircuitState(taskType: string): CircuitState {
    if (!this.circuitState.has(taskType)) {
      this.circuitState.set(taskType, {
        consecutiveFailures: 0,
        openUntil: null,
      });
    }

    return this.circuitState.get(taskType)!;
  }

  private isCircuitOpen(circuit: CircuitState, now: number): boolean {
    if (circuit.openUntil === null) {
      return false;
    }

    if (circuit.openUntil <= now) {
      circuit.openUntil = null;
      return false;
    }

    return true;
  }

  private recordFailure(taskType: string, now: number): void {
    const circuit = this.getCircuitState(taskType);
    circuit.consecutiveFailures += 1;

    if (circuit.consecutiveFailures >= 3) {
      circuit.openUntil = now + this.circuitOpenMs;
    }
  }

  private resetCircuit(taskType: string): void {
    const circuit = this.getCircuitState(taskType);
    circuit.consecutiveFailures = 0;
    circuit.openUntil = null;
  }

  private async saveRun(input: {
    taskType: string;
    modelName: string;
    promptVersion: string;
    relatedEntityType: string | null;
    relatedEntityId: string | null;
    inputPayload: object;
    outputPayload: object;
    tokenIn: number | null;
    tokenOut: number | null;
    latencyMs: number;
    status: string;
    errorMessage: string | null;
  }): Promise<string> {
    const run = this.llmRunRepository.create({
      run_uuid: `llm_${randomUUID().replace(/-/g, '')}`,
      task_type: input.taskType,
      related_entity_type: input.relatedEntityType,
      related_entity_id: input.relatedEntityId,
      model_name: input.modelName,
      prompt_version: input.promptVersion,
      input_payload: input.inputPayload,
      output_payload: input.outputPayload,
      token_in: input.tokenIn,
      token_out: input.tokenOut,
      latency_ms: input.latencyMs,
      status: input.status,
      error_message: input.errorMessage,
    });

    await this.llmRunRepository.save(run);
    return run.run_uuid;
  }
}
