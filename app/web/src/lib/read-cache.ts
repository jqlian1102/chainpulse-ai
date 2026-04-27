interface ReadCacheOptions {
  fresh?: boolean;
}

interface ReadCacheStore {
  get: <T>(
    key: string,
    loader: () => Promise<T>,
    options?: ReadCacheOptions,
  ) => Promise<T>;
  invalidate: (key: string) => void;
  invalidateByPrefix: (prefix: string) => void;
}

export function createReadCache(defaultTtlMs = 5_000): ReadCacheStore {
  const readCache = new Map<string, { expiresAt: number; value: unknown }>();
  const inflightReadCache = new Map<string, Promise<unknown>>();

  return {
    async get<T>(
      key: string,
      loader: () => Promise<T>,
      options?: ReadCacheOptions,
    ): Promise<T> {
      if (options?.fresh) {
        readCache.delete(key);
        inflightReadCache.delete(key);
      }

      const cached = readCache.get(key);

      if (cached && cached.expiresAt > Date.now()) {
        return cached.value as T;
      }

      const inflight = inflightReadCache.get(key);

      if (inflight) {
        return inflight as Promise<T>;
      }

      const request = loader()
        .then((value) => {
          readCache.set(key, {
            expiresAt: Date.now() + defaultTtlMs,
            value,
          });
          return value;
        })
        .finally(() => {
          inflightReadCache.delete(key);
        });

      inflightReadCache.set(key, request);

      return request;
    },
    invalidate(key: string): void {
      readCache.delete(key);
      inflightReadCache.delete(key);
    },
    invalidateByPrefix(prefix: string): void {
      for (const key of readCache.keys()) {
        if (key.startsWith(prefix)) {
          readCache.delete(key);
        }
      }

      for (const key of inflightReadCache.keys()) {
        if (key.startsWith(prefix)) {
          inflightReadCache.delete(key);
        }
      }
    },
  };
}

export const sharedReadCache = createReadCache();

export function buildReadCacheKey(
  resource: string,
  params?: string | Record<string, string | number | boolean | undefined | null>,
): string {
  if (params === undefined) {
    return resource;
  }

  if (typeof params === 'string') {
    return `${resource}:${params}`;
  }

  const serialized = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${String(value)}`)
    .join('&');

  return serialized.length > 0 ? `${resource}:${serialized}` : resource;
}
