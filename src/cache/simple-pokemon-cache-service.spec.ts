import { describe, expect, it } from '@jest/globals';
import {
  Cache,
  PokemonCache,
  PokemonCacheEntry,
  PokemonTranslationCacheState,
} from './pokemon-cache';
import { SimplePokemonCacheService } from './simple-pokemon-cache-service';

describe('SimplePokemonCacheService', () => {
  let cache: Cache<unknown>;

  describe('get', () => {
    it('returns null when the key does not exist', async () => {
      cache = new SimplePokemonCacheService<unknown>({
        ttlSeconds: 60,
        now: () => 1_000,
      });

      await expect(cache.get('missing-key')).resolves.toBeNull();
    });

    it('returns the stored value when the key exists and the entry is not expired', async () => {
      cache = new SimplePokemonCacheService<unknown>({
        ttlSeconds: 60,
        now: () => 1_000,
      });

      const entry = {
        name: 'mewtwo',
        translatedDescription:
          'Created by a scientist after years of horrific gene splicing and dna engineering experiments, it was.',
      };

      await cache.set('mewtwo', entry);

      await expect(cache.get('mewtwo')).resolves.toEqual(entry);
    });

    it('treats an expired entry as a cache miss', async () => {
      let now = 1_000;

      cache = new SimplePokemonCacheService<unknown>({
        ttlSeconds: 10,
        now: () => now,
      });

      await cache.set('mewtwo', {
        name: 'mewtwo',
      });

      now = 11_001;

      await expect(cache.get('mewtwo')).resolves.toBeNull();
    });

    it('removes an expired entry after reading it', async () => {
      let now = 1_000;

      cache = new SimplePokemonCacheService<unknown>({
        ttlSeconds: 10,
        now: () => now,
      });

      await cache.set('mewtwo', {
        name: 'mewtwo',
      });

      now = 11_001;

      await expect(cache.get('mewtwo')).resolves.toBeNull();

      now = 11_002;

      await expect(cache.get('mewtwo')).resolves.toBeNull();
    });

    it('rejects when key is an empty string', async () => {
      cache = new SimplePokemonCacheService<unknown>({
        ttlSeconds: 60,
        now: () => 1_000,
      });

      await expect(cache.get('')).rejects.toThrow(
        'Cache key must be a non-empty string when provided',
      );
    });

    it('rejects when key contains only whitespace', async () => {
      cache = new SimplePokemonCacheService<unknown>({
        ttlSeconds: 60,
        now: () => 1_000,
      });

      await expect(cache.get('   ')).rejects.toThrow(
        'Cache key must be a non-empty string when provided',
      );
    });
  });

  describe('set', () => {
    it('stores and retrieves string values', async () => {
      cache = new SimplePokemonCacheService<string>({
        ttlSeconds: 60,
        now: () => 1_000,
      });

      await cache.set('translation:mewtwo', 'Much to learn, you still have.');

      await expect(cache.get('translation:mewtwo')).resolves.toBe(
        'Much to learn, you still have.',
      );
    });

    it('overwrites the previous value for the same key', async () => {
      cache = new SimplePokemonCacheService<{ description: string }>({
        ttlSeconds: 60,
        now: () => 1_000,
      });

      await cache.set('pokemon:mewtwo', {
        description: 'Original description',
      });
      await cache.set('pokemon:mewtwo', {
        description: 'Updated description',
      });

      await expect(cache.get('pokemon:mewtwo')).resolves.toEqual({
        description: 'Updated description',
      });
    });

    it('stores and retrieves object values', async () => {
      cache = new SimplePokemonCacheService<{
        name: string;
        habitat: string;
        isLegendary: boolean;
      }>({
        ttlSeconds: 60,
        now: () => 1_000,
      });

      const entry = {
        name: 'mewtwo',
        habitat: 'rare',
        isLegendary: true,
      };

      await cache.set('pokemon:mewtwo', entry);

      await expect(cache.get('pokemon:mewtwo')).resolves.toEqual(entry);
    });

    it('uses the entry ttl override expressed in seconds when provided', async () => {
      let now = 1_000;

      cache = new SimplePokemonCacheService<{ name: string }>({
        ttlSeconds: 60,
        now: () => now,
      });

      await cache.set('pokemon:mewtwo', { name: 'mewtwo' }, { ttlSeconds: 1 });

      now = 1_999;

      await expect(cache.get('pokemon:mewtwo')).resolves.toEqual({ name: 'mewtwo' });

      now = 2_001;

      await expect(cache.get('pokemon:mewtwo')).resolves.toBeNull();
    });

    it('evicts the oldest entry when adding a new key beyond maxEntries', async () => {
      cache = new SimplePokemonCacheService<{ name: string }>({
        ttlSeconds: 60,
        maxEntries: 2,
        now: () => 1_000,
      });

      await cache.set('pokemon:mew', { name: 'mew' });
      await cache.set('pokemon:mewtwo', { name: 'mewtwo' });
      await cache.set('pokemon:pikachu', { name: 'pikachu' });

      await expect(cache.get('pokemon:mew')).resolves.toBeNull();
      await expect(cache.get('pokemon:mewtwo')).resolves.toEqual({ name: 'mewtwo' });
      await expect(cache.get('pokemon:pikachu')).resolves.toEqual({ name: 'pikachu' });
    });

    it('does not evict another entry when overwriting an existing key at maxEntries', async () => {
      cache = new SimplePokemonCacheService<{ name: string }>({
        ttlSeconds: 60,
        maxEntries: 2,
        now: () => 1_000,
      });

      await cache.set('pokemon:mew', { name: 'mew' });
      await cache.set('pokemon:mewtwo', { name: 'mewtwo' });
      await cache.set('pokemon:mewtwo', { name: 'mewtwo-updated' });

      await expect(cache.get('pokemon:mew')).resolves.toEqual({ name: 'mew' });
      await expect(cache.get('pokemon:mewtwo')).resolves.toEqual({
        name: 'mewtwo-updated',
      });
    });

    it('uses 1000 as the default maxEntries limit', async () => {
      cache = new SimplePokemonCacheService<{ index: number }>({
        ttlSeconds: 60,
        now: () => 1_000,
      });

      for (let index = 0; index < 1000; index += 1) {
        await cache.set(`pokemon:${index}`, { index });
      }

      await cache.set('pokemon:1000', { index: 1000 });

      await expect(cache.get('pokemon:0')).resolves.toBeNull();
      await expect(cache.get('pokemon:1')).resolves.toEqual({ index: 1 });
      await expect(cache.get('pokemon:1000')).resolves.toEqual({ index: 1000 });
    });

    it('rejects when key is an empty string', async () => {
      cache = new SimplePokemonCacheService<string>({
        ttlSeconds: 60,
        now: () => 1_000,
      });

      await expect(cache.set('', 'value')).rejects.toThrow(
        'Cache key must be a non-empty string when provided',
      );
    });

    it('rejects when key contains only whitespace', async () => {
      cache = new SimplePokemonCacheService<string>({
        ttlSeconds: 60,
        now: () => 1_000,
      });

      await expect(cache.set('   ', 'value')).rejects.toThrow(
        'Cache key must be a non-empty string when provided',
      );
    });

    it('rejects when ttlSeconds is zero', async () => {
      cache = new SimplePokemonCacheService<{ name: string }>({
        ttlSeconds: 60,
        now: () => 1_000,
      });

      await expect(
        cache.set('pokemon:mewtwo', { name: 'mewtwo' }, { ttlSeconds: 0 }),
      ).rejects.toThrow('ttlSeconds must be a positive integer when provided');
    });

    it('rejects when ttlSeconds is negative', async () => {
      cache = new SimplePokemonCacheService<{ name: string }>({
        ttlSeconds: 60,
        now: () => 1_000,
      });

      await expect(
        cache.set('pokemon:mewtwo', { name: 'mewtwo' }, { ttlSeconds: -1 }),
      ).rejects.toThrow('ttlSeconds must be a positive integer when provided');
    });

    it('rejects when ttlSeconds is not an integer', async () => {
      cache = new SimplePokemonCacheService<{ name: string }>({
        ttlSeconds: 60,
        now: () => 1_000,
      });

      await expect(
        cache.set('pokemon:mewtwo', { name: 'mewtwo' }, { ttlSeconds: 1.5 }),
      ).rejects.toThrow('ttlSeconds must be a positive integer when provided');
    });
  });

  describe('pokemon cache contract', () => {
    it('stores and retrieves a partial pokemon cache entry for incremental hydration', async () => {
      const pokemonCache: PokemonCache = new SimplePokemonCacheService<PokemonCacheEntry>({
        ttlSeconds: 60,
        now: () => 1_000,
      });

      const entry: PokemonCacheEntry = {
        name: 'mewtwo',
        speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
        habitat: null,
        isLegendary: null,
        originalDescription: null,
        translatedDescription: null,
      };

      await pokemonCache.set('pokemon:mewtwo', entry);

      await expect(pokemonCache.get('pokemon:mewtwo')).resolves.toEqual(entry);
    });

    it('stores and retrieves a base pokemon cache entry whose translation has not been requested yet', async () => {
      const pokemonCache: PokemonCache = new SimplePokemonCacheService<PokemonCacheEntry>({
        ttlSeconds: 60,
        now: () => 1_000,
      });

      const entry: PokemonCacheEntry = {
        name: 'mewtwo',
        speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
        habitat: 'rare',
        isLegendary: true,
        originalDescription:
          'It was created by a scientist after years of horrific gene splicing.',
        translatedDescription: {
          status: PokemonTranslationCacheState.NotRequested,
          text: null,
        },
      };

      await pokemonCache.set('pokemon:mewtwo', entry);

      await expect(pokemonCache.get('pokemon:mewtwo')).resolves.toEqual(entry);
    });
  });
});
