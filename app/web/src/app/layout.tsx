import type { Metadata } from 'next';

import { NavLinks } from '@/components/nav-links';

import './globals.css';

export const metadata: Metadata = {
  title: 'ChainPulse AI 决策台',
  description: 'BTC / ETH 行情分析、信号识别与裁决控制台。',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>): React.JSX.Element {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen text-[var(--text)] [font-family:var(--font-display)]">
        <div className="mx-auto flex min-h-screen w-full max-w-[1500px] flex-col px-4 py-3 sm:px-5 lg:px-6">
          <header className="mb-4 flex flex-col gap-3 rounded-[22px] border border-[var(--line)] bg-[rgba(15,28,49,0.86)] px-4 py-3 shadow-[0_18px_48px_rgba(2,8,23,0.34)] backdrop-blur md:flex-row md:items-center md:justify-between">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-[2rem]">
              ChainPulse AI 市场决策控制台
            </h1>
            <NavLinks />
          </header>
          <main className="flex min-h-0 flex-1 flex-col">{children}</main>
        </div>
      </body>
    </html>
  );
}
