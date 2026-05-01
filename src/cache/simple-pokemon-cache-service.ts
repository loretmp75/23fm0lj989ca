import { PokemonCache } from './pokemon-cache';

export type SimplePokemonCacheServiceOptions = {
  ttlMs: number;
  maxEntries?: number;
  now?: () => number;
};

export class SimplePokemonCacheService implements PokemonCache {
  constructor(private readonly options: SimplePokemonCacheServiceOptions) {
    void this.options;
  }

  async get<T>(key: string): Promise<T | null> {
    void key;

    throw new Error('Not implemented yet');
  }

  async set<T>(key: string, entry: T): Promise<void> {
    void key;
    void entry;

    throw new Error('Not implemented yet');
  }
}
