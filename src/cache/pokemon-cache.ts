export type PokemonCacheSetOptions = {
  ttlSeconds?: number;
};

export interface Cache<T> {
  get(key: string): Promise<T | null>;
  set(key: string, entry: T, options?: PokemonCacheSetOptions): Promise<void>;
}

export enum PokemonTranslationCacheState {
  // Base Pokemon data is known, but no translation attempt has been made yet.
  NotRequested = 'not_requested',
  Translated = 'translated',
  TemporarilyUnavailable = 'temporarily_unavailable',
}

/**
 * Incremental cache entry used by the application query flow.
 *
 * The entry can be populated in stages as upstream information becomes
 * available. `speciesUrl` may be known before species details are hydrated,
 * and the original description is kept separate from the translated one so
 * the basic endpoint can always return the standard text without being
 * affected by later translation writes.
 *
 * `translatedDescription` is `null` when translation is not applicable yet
 * because the original description is still unknown. Once the original
 * description is available, translation state is tracked explicitly through
 * `PokemonTranslationCacheState`.
 */
export type PokemonCacheEntry = {
  name: string;
  speciesUrl: string | null;
  habitat: string | null;
  isLegendary: boolean | null;
  originalDescription: string | null;
  translatedDescription: {
    status: PokemonTranslationCacheState;
    text: string | null;
  } | null;
};

export type PokemonCache = Cache<PokemonCacheEntry>;
