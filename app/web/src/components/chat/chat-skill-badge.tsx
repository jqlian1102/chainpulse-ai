'use client';

export function ChatSkillBadge({
  skillName,
  refs,
}: {
  skillName: string;
  refs: string[];
}): React.JSX.Element {
  return (
    <div className="mt-3 flex flex-wrap gap-2 text-xs text-[var(--bull)]">
      <span className="rounded-full border border-[var(--bull)]/30 bg-[var(--bull)]/10 px-3 py-1">
        Skill: {skillName}
      </span>
      {refs.map((ref) => (
        <span
          key={ref}
          className="rounded-full border border-[var(--line)] bg-[var(--panel-strong)] px-3 py-1 text-[var(--muted)]"
        >
          Ref: {ref}
        </span>
      ))}
    </div>
  );
}
