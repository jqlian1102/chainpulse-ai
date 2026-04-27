import type { HighPrioritySignal } from './types';

export type HighPrioritySignalLayout = 'wide' | 'compact';

interface HighPrioritySignalsViewOptions {
  expanded: boolean;
  previewCount: number;
}

interface HighPrioritySignalsView {
  visibleItems: HighPrioritySignal[];
  hiddenCount: number;
  canToggle: boolean;
}

export function getHighPrioritySignalGridClasses(
  layout: HighPrioritySignalLayout,
): string {
  if (layout === 'compact') {
    return 'grid gap-4 md:grid-cols-2';
  }

  return 'grid gap-4 md:grid-cols-2 xl:grid-cols-3';
}

export function getHighPrioritySignalsView(
  items: HighPrioritySignal[],
  options: HighPrioritySignalsViewOptions,
): HighPrioritySignalsView {
  const previewCount = Math.max(1, options.previewCount);
  const canToggle = items.length > previewCount;

  if (options.expanded || !canToggle) {
    return {
      visibleItems: items,
      hiddenCount: 0,
      canToggle,
    };
  }

  return {
    visibleItems: items.slice(0, previewCount),
    hiddenCount: items.length - previewCount,
    canToggle,
  };
}
