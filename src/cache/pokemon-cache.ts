export interface PokemonCache {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, entry: T): Promise<void>;
}
