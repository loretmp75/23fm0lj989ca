import { PokemonCache, PokemonCacheSetOptions } from './pokemon-cache';

export type SimplePokemonCacheServiceOptions = {
  ttlSeconds: number;
  maxEntries?: number;
  now?: () => number;
};

type CacheEntry = {
  expiresAt: number;
  value: unknown;
};

export class SimplePokemonCacheService implements PokemonCache {
  private static readonly defaultMaxEntries = 1_000;
  private readonly ttlSeconds: number;
  private readonly maxEntries: number;
  private readonly now: () => number;
  private readonly entries = new Map<string, CacheEntry>();

  constructor(options: SimplePokemonCacheServiceOptions) {
    this.ttlSeconds = options.ttlSeconds;
    this.maxEntries = options.maxEntries ?? SimplePokemonCacheService.defaultMaxEntries;
    this.now = options.now ?? Date.now;
  }

  async get<T>(key: string): Promise<T | null> {
    this.assertKey(key);

    const entry = this.entries.get(key);

    if (!entry) {
      return null;
    }

    if (this.now() > entry.expiresAt) {
      this.entries.delete(key);

      return null;
    }

    return entry.value as T;
  }

  async set<T>(key: string, entry: T, options?: PokemonCacheSetOptions): Promise<void> {
    this.assertKey(key);
    const ttlSeconds = options?.ttlSeconds ?? this.ttlSeconds;
    this.assertTtlSeconds(ttlSeconds);

    const alreadyExists = this.entries.has(key);

    if (!alreadyExists && this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;

      if (oldestKey) {
        this.entries.delete(oldestKey);
      }
    }

    this.entries.set(key, {
      expiresAt: this.now() + ttlSeconds * 1_000,
      value: entry,
    });
  }

  private assertKey(key: string): void {
    if (typeof key !== 'string' || key.trim().length === 0) {
      throw new Error('Cache key must be a non-empty string when provided');
    }
  }

  private assertTtlSeconds(ttlSeconds: number): void {
    if (!Number.isInteger(ttlSeconds) || ttlSeconds <= 0) {
      throw new Error('ttlSeconds must be a positive integer when provided');
    }
  }
}
