export function buildModelOptions(value: string, options: string[]): string[] {
  const normalizedValue = value.trim();
  const dedupedOptions = deduplicateOptions(options);

  if (normalizedValue.length === 0) {
    return ['', ...dedupedOptions];
  }

  if (dedupedOptions.includes(normalizedValue)) {
    return dedupedOptions;
  }

  return [normalizedValue, ...dedupedOptions];
}

function deduplicateOptions(options: string[]): string[] {
  const seen = new Set<string>();

  return options.filter((option) => {
    if (seen.has(option)) {
      return false;
    }

    seen.add(option);
    return true;
  });
}
