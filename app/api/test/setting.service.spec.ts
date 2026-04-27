import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';

import { SettingEntity } from '../src/modules/setting/setting.entity';
import { SettingService } from '../src/modules/setting/setting.service';

describe('SettingService', () => {
  function createService(options?: {
    repository?: Partial<Repository<SettingEntity>>;
    config?: Record<string, string | boolean | number>;
  }): SettingService {
    return new SettingService(
      options?.repository as Repository<SettingEntity>,
      new ConfigService(options?.config),
    );
  }

  it('returns defaults when settings table is empty', async () => {
    const service = createService({
      repository: {
        find: jest.fn().mockResolvedValue([]),
      },
      config: {
        ACTIVE_SYMBOLS: 'BTCUSDT,ETHUSDT',
        ACTIVE_TIMEFRAMES: '4h,1h,15m,5m',
        MIN_RR: '1.8',
        SCORE_THRESHOLD_PUSH: '68',
        SIGNAL_EXPIRE_HOURS: '6',
        TELEGRAM_ENABLED: 'true',
        LLM_ENABLED: 'false',
        LLM_MODEL_STRONG: 'gpt-4.1',
        LLM_BACKUP_MODEL_STRONG: 'gpt-4.1-mini',
      },
    });

    const result = await service.getSettings();

    expect(result.active_symbols).toEqual(['BTCUSDT', 'ETHUSDT']);
    expect(result.min_rr).toBe(1.8);
    expect(result.telegram_enabled).toBe(true);
    expect(result.llm_enabled).toBe(false);
  });

  it('treats dashscope credentials as a valid llm default source', async () => {
    const service = createService({
      repository: {
        find: jest.fn().mockResolvedValue([]),
      },
      config: {
        ACTIVE_SYMBOLS: 'BTCUSDT,ETHUSDT',
        ACTIVE_TIMEFRAMES: '4h,1h,15m,5m',
        DASHSCOPE_API_KEY: 'dashscope-key',
      },
    });

    const result = await service.getSettings();

    expect(result.llm_enabled).toBe(true);
  });

  it('persists updates for known settings keys', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const find = jest
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { id: '1', key: 'telegram_enabled', value: false },
        { id: '2', key: 'min_rr', value: 1.5 },
      ])
      .mockResolvedValueOnce([
        { id: '1', key: 'telegram_enabled', value: true },
        { id: '2', key: 'min_rr', value: 1.9 },
      ]);
    const service = createService({
      repository: {
        find: find as never,
        create: jest.fn().mockImplementation((value) => value),
        save: save as never,
      },
    });

    const result = await service.updateSettings({
      telegram_enabled: true,
      min_rr: 1.9,
    });

    expect(save).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ key: 'telegram_enabled', value: true }),
        expect.objectContaining({ key: 'min_rr', value: 1.9 }),
      ]),
    );
    expect(result.telegram_enabled).toBe(true);
    expect(result.min_rr).toBe(1.9);
  });

  it('reuses a fresh in-memory settings snapshot between repeated reads', async () => {
    const find = jest.fn().mockResolvedValue([]);
    const service = createService({
      repository: {
        find: find as never,
      },
      config: {
        ACTIVE_SYMBOLS: 'BTCUSDT,ETHUSDT',
        ACTIVE_TIMEFRAMES: '4h,1h,15m,5m',
      },
    });

    const first = await service.getSettings();
    const second = await service.getSettings();

    expect(first.active_symbols).toEqual(['BTCUSDT', 'ETHUSDT']);
    expect(second.active_symbols).toEqual(['BTCUSDT', 'ETHUSDT']);
    expect(find).toHaveBeenCalledTimes(1);
  });

  it('invalidates the cache after updates so subsequent reads see new values', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const find = jest
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: '9', key: 'min_rr', value: 2.1 }]);
    const service = createService({
      repository: {
        find: find as never,
        create: jest.fn().mockImplementation((value) => value),
        save: save as never,
      },
    });

    const before = await service.getSettings();
    const updated = await service.updateSettings({
      min_rr: 2.1,
    });
    const after = await service.getSettings();

    expect(before.min_rr).toBe(1.5);
    expect(updated.min_rr).toBe(2.1);
    expect(after.min_rr).toBe(2.1);
    expect(find).toHaveBeenCalledTimes(3);
  });
});
