'use client';

export function SelectField({
  value,
  onChange,
  className = '',
  selectClassName = '',
  children,
}: {
  value: string;
  onChange: (event: React.ChangeEvent<HTMLSelectElement>) => void;
  className?: string;
  selectClassName?: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className={`relative ${className}`.trim()}>
      <select
        value={value}
        onChange={onChange}
        className={`min-h-[48px] w-full appearance-none rounded-2xl border border-[var(--line)] bg-[var(--panel-strong)] px-4 pr-14 text-sm text-white outline-none transition focus:border-[var(--bull)] ${selectClassName}`.trim()}
      >
        {children}
      </select>
      <span className="pointer-events-none absolute inset-y-0 right-0 flex w-12 items-center justify-center border-l border-white/8 text-[11px] text-[var(--muted)]">
        ▾
      </span>
    </div>
  );
}
