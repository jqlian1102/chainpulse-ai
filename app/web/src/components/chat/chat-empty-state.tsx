'use client';

const QUICK_QUESTIONS = [
  'BTC 现在什么情况？',
  'ETH 当前有高分信号吗？',
  'BTC 和 ETH 哪个更适合做？',
  '最近交易表现怎么样？',
  'BTC 这段走势像吸筹还是派发？',
];

export function ChatEmptyState({
  onPick,
}: {
  onPick: (question: string) => void;
}): React.JSX.Element {
  return (
    <div className="flex h-full min-h-[300px] flex-col justify-center rounded-[24px] border border-dashed border-[var(--line)]/70 bg-[rgba(8,17,31,0.48)] px-5 py-8">
      <p className="text-xs uppercase tracking-[0.28em] text-[var(--bull)]/80">AI 对话</p>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight">从一个问题开始</h2>
      <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--muted)]">
        这里会把行情、结构、信号和已有知识串成一条自然语言分析链路。你可以直接问当前市场，也可以做带框架的问题。
      </p>
      <div className="mt-6 flex flex-wrap gap-2.5">
        {QUICK_QUESTIONS.map((question) => (
          <button
            key={question}
            type="button"
            onClick={() => onPick(question)}
            className="rounded-full border border-[var(--line)]/80 bg-[rgba(15,28,49,0.82)] px-4 py-2 text-sm text-[var(--muted)] transition hover:border-[var(--bull)] hover:text-[var(--text)]"
          >
            {question}
          </button>
        ))}
      </div>
    </div>
  );
}
