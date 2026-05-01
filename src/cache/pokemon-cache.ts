export type PokemonCacheSetOptions = {
  ttlSeconds?: number;
};

export interface PokemonCache {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, entry: T, options?: PokemonCacheSetOptions): Promise<void>;
}
