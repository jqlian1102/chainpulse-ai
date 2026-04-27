import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';

import { SystemSettingsDto } from './dto/system-settings.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { SettingEntity } from './setting.entity';

type SettingKey = keyof SystemSettingsDto;

@Injectable()
export class SettingService {
  private readonly cacheTtlMs = 5_000;
  private cachedSettings: SystemSettingsDto | null = null;
  private cacheExpiresAt = 0;

  constructor(
    @InjectRepository(SettingEntity)
    private readonly settingRepository: Repository<SettingEntity>,
    private readonly configService: ConfigService,
  ) {}

  async getSettings(): Promise<SystemSettingsDto> {
    const now = Date.now();

    if (this.cachedSettings && now < this.cacheExpiresAt) {
      return this.cachedSettings;
    }

    const defaults = this.getDefaultSettings();
    const rows = await this.settingRepository.find({
      where: {
        key: In(Object.keys(defaults)),
      },
    });
    const values = new Map(rows.map((row) => [row.key, row.value]));

    const settings = {
      active_symbols: this.readStringArray(values.get('active_symbols'), defaults.active_symbols),
      active_timeframes: this.readStringArray(
        values.get('active_timeframes'),
        defaults.active_timeframes,
      ),
      min_rr: this.readNumber(values.get('min_rr'), defaults.min_rr),
      score_threshold_push: this.readNumber(
        values.get('score_threshold_push'),
        defaults.score_threshold_push,
      ),
      signal_expire_hours: this.readNumber(
        values.get('signal_expire_hours'),
        defaults.signal_expire_hours,
      ),
      telegram_enabled: this.readBoolean(
        values.get('telegram_enabled'),
        defaults.telegram_enabled,
      ),
      llm_enabled: this.readBoolean(values.get('llm_enabled'), defaults.llm_enabled),
      llm_primary_model: this.readString(
        values.get('llm_primary_model'),
        defaults.llm_primary_model,
      ),
      llm_backup_model: this.readString(
        values.get('llm_backup_model'),
        defaults.llm_backup_model,
      ),
    };

    this.cachedSettings = settings;
    this.cacheExpiresAt = now + this.cacheTtlMs;

    return settings;
  }

  async updateSettings(input: UpdateSettingsDto): Promise<SystemSettingsDto> {
    const current = await this.getSettings();
    const next: SystemSettingsDto = {
      ...current,
      ...input,
    };
    const descriptions = this.getDescriptions();
    const keys = Object.keys(input) as SettingKey[];
    const existing = keys.length
      ? await this.settingRepository.find({
          where: {
            key: In(keys),
          },
        })
      : [];
    const byKey = new Map(existing.map((row) => [row.key, row]));

    // We persist only known keys so the settings table remains a predictable source for the UI.
    const rows = keys.map((key) =>
      this.settingRepository.create({
        id: byKey.get(key)?.id,
        key,
        value: next[key],
        description: descriptions[key],
      }),
    );

    if (rows.length > 0) {
      await this.settingRepository.save(rows);
    }

    this.invalidateCache();
    return this.getSettings();
  }

  async isLlmEnabled(): Promise<boolean> {
    const settings = await this.getSettings();
    return settings.llm_enabled;
  }

  async isTelegramEnabled(): Promise<boolean> {
    const settings = await this.getSettings();
    return settings.telegram_enabled;
  }

  async getMinRr(): Promise<number> {
    const settings = await this.getSettings();
    return settings.min_rr;
  }

  async getPushThreshold(): Promise<number> {
    const settings = await this.getSettings();
    return settings.score_threshold_push;
  }

  async getSignalExpireHours(): Promise<number> {
    const settings = await this.getSettings();
    return settings.signal_expire_hours;
  }

  async getActiveSymbols(): Promise<string[]> {
    const settings = await this.getSettings();
    return settings.active_symbols;
  }

  async getActiveTimeframes(): Promise<string[]> {
    const settings = await this.getSettings();
    return settings.active_timeframes;
  }

  async getPrimaryModelName(): Promise<string> {
    const settings = await this.getSettings();
    return settings.llm_primary_model;
  }

  async getBackupModelName(): Promise<string> {
    const settings = await this.getSettings();
    return settings.llm_backup_model;
  }

  private getDefaultSettings(): SystemSettingsDto {
    const activeSymbols =
      this.configService.get<string>('ACTIVE_SYMBOLS') ??
      this.configService.get<string>('ANALYSIS_SYMBOLS') ??
      'BTCUSDT,ETHUSDT';
    const activeTimeframes =
      this.configService.get<string>('ACTIVE_TIMEFRAMES') ??
      this.configService.get<string>('ANALYSIS_TIMEFRAMES') ??
      '4h,1h,15m,5m';
    const llmEnabled = this.readEnvBoolean(
      this.configService.get<string>('LLM_ENABLED'),
      Boolean(
        this.configService.get<string>('DASHSCOPE_API_KEY') ??
          this.configService.get<string>('LLM_API_KEY') ??
          this.configService.get<string>('LLM_BACKUP_API_KEY'),
      ),
    );

    return {
      active_symbols: activeSymbols
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      active_timeframes: activeTimeframes
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      min_rr: Number(this.configService.get<string>('MIN_RR') ?? '1.5'),
      score_threshold_push: Number(
        this.configService.get<string>('SCORE_THRESHOLD_PUSH') ?? '65',
      ),
      signal_expire_hours: Number(
        this.configService.get<string>('SIGNAL_EXPIRE_HOURS') ?? '4',
      ),
      telegram_enabled: this.readEnvBoolean(
        this.configService.get<string>('TELEGRAM_ENABLED'),
        false,
      ),
      llm_enabled: llmEnabled,
      llm_primary_model:
        this.configService.get<string>('LLM_MODEL_STRONG') ??
        this.configService.get<string>('LLM_MODEL_SMALL') ??
        'gpt-4o',
      llm_backup_model:
        this.configService.get<string>('LLM_BACKUP_MODEL_STRONG') ??
        this.configService.get<string>('LLM_BACKUP_MODEL_SMALL') ??
        'gpt-4o-mini',
    };
  }

  private getDescriptions(): Record<SettingKey, string> {
    return {
      active_symbols: '激活标的列表',
      active_timeframes: '激活周期列表',
      min_rr: '最低 RR 要求',
      score_threshold_push: '推送最低分数',
      signal_expire_hours: '信号有效时间（小时）',
      telegram_enabled: 'Telegram 开关',
      llm_enabled: 'LLM 总开关',
      llm_primary_model: '主模型',
      llm_backup_model: '备用模型',
    };
  }

  private readStringArray(value: unknown, fallback: string[]): string[] {
    return Array.isArray(value)
      ? value.filter((item): item is string => typeof item === 'string' && item.length > 0)
      : fallback;
  }

  private readString(value: unknown, fallback: string): string {
    return typeof value === 'string' && value.trim().length > 0 ? value : fallback;
  }

  private readNumber(value: unknown, fallback: number): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  }

  private readBoolean(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
  }

  private readEnvBoolean(value: string | undefined, fallback: boolean): boolean {
    if (value === undefined) {
      return fallback;
    }

    return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
  }

  private invalidateCache(): void {
    this.cachedSettings = null;
    this.cacheExpiresAt = 0;
  }
}
