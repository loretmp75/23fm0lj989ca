export type PokemonCacheSetOptions = {
  ttlSeconds?: number;
};

export interface Cache<T> {
  get(key: string): Promise<T | null>;
  set(key: string, entry: T, options?: PokemonCacheSetOptions): Promise<void>;
}

export enum PokemonDescriptionCacheState {
  NotTranslated = 'not_translated',
  Translated = 'translated',
  TemporarilyUnavailable = 'temporarily_unavailable',
  DescriptionMissing = 'description_missing',
}

export type PokemonCacheEntry = {
  name: string;
  habitat: string | null;
  isLegendary: boolean;
  description: {
    status: PokemonDescriptionCacheState;
    text: string | null;
  };
};

export interface PokemonCache extends Cache<PokemonCacheEntry> {}
