'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV_ITEMS = [
  { href: '/', label: '总览' },
  { href: '/terminal', label: '图表终端' },
  { href: '/chat', label: 'AI 对话' },
  { href: '/signals', label: '信号中心' },
  { href: '/diagnostics', label: '运行诊断' },
  { href: '/settings', label: '系统设置' },
];

export function NavLinks(): React.JSX.Element {
  const pathname = usePathname();

  return (
    <nav className="flex flex-wrap gap-2 text-sm text-[var(--muted)]">
      {NAV_ITEMS.map((item) => {
        const active =
          item.href === '/'
            ? pathname === '/'
            : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`rounded-full border px-3.5 py-1.5 transition ${
              active
                ? 'border-[var(--bull)] bg-[var(--bull)]/12 text-white'
                : 'border-[var(--line)] hover:border-[var(--bull)] hover:text-white'
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
