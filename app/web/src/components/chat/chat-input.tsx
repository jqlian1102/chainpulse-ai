'use client';

import { FormEvent, KeyboardEvent, useState } from 'react';

export function ChatInput({
  disabled,
  onSubmit,
}: {
  disabled: boolean;
  onSubmit: (message: string) => Promise<void>;
}): React.JSX.Element {
  const [value, setValue] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const message = value.trim();
    if (!message) {
      return;
    }

    setValue('');
    await onSubmit(message);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key !== 'Enter' || event.shiftKey) {
      return;
    }

    if (event.nativeEvent.isComposing) {
      return;
    }

    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  return (
    <form
      onSubmit={(event) => {
        void handleSubmit(event);
      }}
      className="rounded-[22px] border border-[var(--line)]/80 bg-[rgba(15,28,49,0.68)] p-3.5"
    >
      <textarea
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        rows={3}
        placeholder="问一个关于行情、结构、信号或威科夫框架的问题..."
        className="min-h-[104px] w-full resize-none rounded-[18px] border border-[var(--line)]/80 bg-[rgba(8,17,31,0.82)] px-4 py-3 text-sm leading-7 text-[var(--text)] outline-none placeholder:text-[var(--muted)]"
      />
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-xs text-[var(--muted)]">Enter 发送，Shift+Enter 换行。</p>
        <button
          type="submit"
          disabled={disabled}
          className="rounded-full bg-[var(--bull)] px-5 py-2 text-sm font-semibold text-slate-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {disabled ? '发送中...' : '发送'}
        </button>
      </div>
    </form>
  );
}
