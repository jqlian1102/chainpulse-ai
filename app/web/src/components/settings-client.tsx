'use client';

import { useEffect, useState } from 'react';

import { SelectField } from '@/components/ui/select-field';
import { fetchSettings, updateSettings } from '@/lib/api';
import { buildModelOptions } from '@/lib/settings-model-options';
import { SystemSettings } from '@/lib/types';

const PRIMARY_MODEL_OPTIONS = ['qwen3.5-122b-a10b', 'glm-5'];
const BACKUP_MODEL_OPTIONS = ['qwen3.5-122b-a10b', 'glm-5'];

const EMPTY_SETTINGS: SystemSettings = {
  active_symbols: [],
  active_timeframes: [],
  min_rr: 1.5,
  score_threshold_push: 65,
  signal_expire_hours: 4,
  telegram_enabled: false,
  llm_enabled: false,
  llm_primary_model: '',
  llm_backup_model: '',
};

export function SettingsClient(): React.JSX.Element {
  const [settings, setSettings] = useState<SystemSettings>(EMPTY_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load(): Promise<void> {
      try {
        const result = await fetchSettings();

        if (!cancelled) {
          setSettings(result);
          setError(null);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : '加载系统设置失败。');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSave(): Promise<void> {
    try {
      setSaving(true);
      setSuccess(null);
      const next = await updateSettings(settings);
      setSettings(next);
      setError(null);
      setSuccess('系统设置已保存，关键开关会立即作用于后续任务。');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : '保存系统设置失败。');
      setSuccess(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-6">
      <div className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
        <p className="text-xs uppercase tracking-[0.3em] text-[var(--muted)]">系统设置</p>
        <h2 className="mt-2 text-3xl font-semibold">运行参数与服务开关</h2>
        <p className="mt-2 max-w-3xl text-sm text-[var(--muted)]">
          这里用于管理分析参数、Telegram 推送开关与 LLM 配置。当前版本会让 Telegram 和
          LLM 总开关即时生效，其他参数先用于统一配置管理。
        </p>
      </div>

      {error ? (
        <div className="rounded-[24px] border border-rose-400/20 bg-rose-400/10 px-5 py-4 text-sm text-rose-100">
          {error}
        </div>
      ) : null}

      {success ? (
        <div className="rounded-[24px] border border-emerald-400/20 bg-emerald-400/10 px-5 py-4 text-sm text-emerald-100">
          {success}
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-[24px] border border-[var(--line)] bg-[var(--panel)] px-5 py-10 text-center text-[var(--muted)]">
          正在加载系统设置...
        </div>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <SettingsGroup
              title="分析参数"
              description="控制当前启用的标的、周期以及基础阈值。"
            >
              <TextField
                label="激活标的列表"
                value={settings.active_symbols.join(', ')}
                onChange={(value) => {
                  setSettings((current) => ({
                    ...current,
                    active_symbols: parseCsvList(value),
                  }));
                }}
                placeholder="BTCUSDT, ETHUSDT"
              />
              <TextField
                label="激活周期列表"
                value={settings.active_timeframes.join(', ')}
                onChange={(value) => {
                  setSettings((current) => ({
                    ...current,
                    active_timeframes: parseCsvList(value),
                  }));
                }}
                placeholder="4h, 1h, 15m, 5m"
              />
              <NumberField
                label="最低 RR 要求"
                value={settings.min_rr}
                step="0.1"
                onChange={(value) => {
                  setSettings((current) => ({
                    ...current,
                    min_rr: value,
                  }));
                }}
              />
              <NumberField
                label="推送最低分数"
                value={settings.score_threshold_push}
                step="1"
                onChange={(value) => {
                  setSettings((current) => ({
                    ...current,
                    score_threshold_push: value,
                  }));
                }}
              />
              <NumberField
                label="信号有效时间（小时）"
                value={settings.signal_expire_hours}
                step="1"
                onChange={(value) => {
                  setSettings((current) => ({
                    ...current,
                    signal_expire_hours: value,
                  }));
                }}
              />
            </SettingsGroup>

            <div className="space-y-4">
              <SettingsGroup title="推送设置" description="控制 Telegram 提醒链路是否启用。">
                <ToggleField
                  label="Telegram 开关"
                  checked={settings.telegram_enabled}
                  onChange={(checked) => {
                    setSettings((current) => ({
                      ...current,
                      telegram_enabled: checked,
                    }));
                  }}
                />
              </SettingsGroup>

              <SettingsGroup title="LLM 设置" description="控制裁决、摘要、复盘与知识提炼。">
                <ToggleField
                  label="LLM 总开关"
                  checked={settings.llm_enabled}
                  onChange={(checked) => {
                    setSettings((current) => ({
                      ...current,
                      llm_enabled: checked,
                    }));
                  }}
                />
                <ModelField
                  label="主模型"
                  value={settings.llm_primary_model}
                  onChange={(value) => {
                    setSettings((current) => ({
                      ...current,
                      llm_primary_model: value,
                    }));
                  }}
                  options={PRIMARY_MODEL_OPTIONS}
                />
                <ModelField
                  label="备用模型"
                  value={settings.llm_backup_model}
                  onChange={(value) => {
                    setSettings((current) => ({
                      ...current,
                      llm_backup_model: value,
                    }));
                  }}
                  options={BACKUP_MODEL_OPTIONS}
                />
                <p className="rounded-[18px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-3 text-sm leading-6 text-[var(--muted)]">
                  保存后，后端会直接读取这里的主模型与备用模型，作为当前实际运行模型。
                </p>
              </SettingsGroup>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                void handleSave();
              }}
              disabled={saving}
              className="rounded-full border border-[var(--bull)] bg-[var(--bull)]/12 px-5 py-3 text-sm font-medium text-white transition disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? '保存中...' : '保存设置'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function SettingsGroup({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <section className="rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-5">
      <p className="text-xs uppercase tracking-[0.26em] text-[var(--muted)]">{title}</p>
      <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{description}</p>
      <div className="mt-5 space-y-4">{children}</div>
    </section>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}): React.JSX.Element {
  return (
    <label className="block">
      <span className="text-xs uppercase tracking-[0.22em] text-[var(--muted)]">{label}</span>
      <input
        className="mt-2 w-full rounded-[18px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-3 text-sm text-white outline-none transition focus:border-[var(--bull)]"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        placeholder={placeholder}
      />
    </label>
  );
}

function ModelField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}): React.JSX.Element {
  const normalizedValue = value.trim();
  const mergedOptions = buildModelOptions(value, options);
  const isCustomValue =
    normalizedValue.length > 0 && !buildModelOptions('', options).includes(normalizedValue);

  return (
    <label className="block">
      <span className="text-xs uppercase tracking-[0.22em] text-[var(--muted)]">{label}</span>
      <SelectField
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="mt-2"
      >
        {mergedOptions.map((option) => (
          <option key={option} value={option}>
            {option.length === 0
              ? '请选择模型'
              : option === normalizedValue && isCustomValue
                ? `当前值：${option}`
                : option}
          </option>
        ))}
      </SelectField>
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
  step,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step: string;
}): React.JSX.Element {
  return (
    <label className="block">
      <span className="text-xs uppercase tracking-[0.22em] text-[var(--muted)]">{label}</span>
      <input
        type="number"
        step={step}
        className="mt-2 w-full rounded-[18px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-3 text-sm text-white outline-none transition focus:border-[var(--bull)]"
        value={value}
        onChange={(event) => {
          onChange(Number(event.target.value));
        }}
      />
    </label>
  );
}

function ToggleField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}): React.JSX.Element {
  return (
    <label className="flex items-center justify-between rounded-[18px] border border-[var(--line)] bg-[var(--panel-strong)] px-4 py-4">
      <span className="text-sm text-white">{label}</span>
      <button
        type="button"
        onClick={() => {
          onChange(!checked);
        }}
        className={`rounded-full px-4 py-2 text-xs font-medium transition ${
          checked
            ? 'border border-emerald-400/30 bg-emerald-400/15 text-emerald-100'
            : 'border border-[var(--line)] bg-transparent text-[var(--muted)]'
        }`}
      >
        {checked ? '已启用' : '已关闭'}
      </button>
    </label>
  );
}

function parseCsvList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}
