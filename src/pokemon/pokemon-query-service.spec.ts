import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  PokemonCache,
  PokemonCacheEntry,
  PokemonTranslationCacheState,
} from '../cache/pokemon-cache';
import { RateLimitExceededError } from '../rate-limit/rate-limit-exceeded.error';
import { RateLimitedProvider } from '../rate-limit/rate-limited-provider';
import {
  PokeApiClient,
  PokeApiPokemonLookupResult,
  PokeApiPokemonSpeciesResult,
} from './poke-api-client';
import { PokeApiPokemonNotFoundError } from './poke-api-pokemon-not-found.error';
import { PokeApiRateLimitedError } from './poke-api-rate-limited.error';
import { PokeApiUnavailableError } from './poke-api-unavailable.error';
import { InFlightRequestCoordinator } from './in-flight-request-coordinator';
import { PokemonQueryService } from './pokemon-query-service';
import {
  TranslationResult,
  TranslationService,
} from '../translation/translation-service';
import { TranslationStatus } from '../translation/translation-status';

describe('PokemonQueryService', () => {
  let pokemonCache: jest.Mocked<PokemonCache>;
  let pokeApiClient: {
    lookupPokemon: jest.MockedFunction<PokeApiClient['lookupPokemon']>;
    fetchPokemonSpecies: jest.MockedFunction<PokeApiClient['fetchPokemonSpecies']>;
  };
  let translationService: {
    translateDescription: jest.MockedFunction<
      TranslationService['translateDescription']
    >;
  };
  let inFlightRequestCoordinator: {
    run: jest.MockedFunction<InFlightRequestCoordinator['run']>;
  };
  let service: PokemonQueryService;

  beforeEach(() => {
    pokemonCache = {
      get: jest.fn<PokemonCache['get']>(),
      set: jest.fn<PokemonCache['set']>().mockResolvedValue(undefined),
    };

    pokeApiClient = {
      lookupPokemon: jest.fn<PokeApiClient['lookupPokemon']>(),
      fetchPokemonSpecies: jest.fn<PokeApiClient['fetchPokemonSpecies']>(),
    };

    translationService = {
      translateDescription:
        jest.fn<TranslationService['translateDescription']>(),
    };

    inFlightRequestCoordinator = {
      run: jest
        .fn<InFlightRequestCoordinator['run']>()
        .mockImplementation(async ({ operation }) => operation()),
    };

    service = new PokemonQueryService(
      pokemonCache,
      pokeApiClient as unknown as PokeApiClient,
      translationService as unknown as TranslationService,
      inFlightRequestCoordinator as unknown as InFlightRequestCoordinator,
    );
  });

  describe('getPokemon', () => {
    it('returns the basic pokemon data from cache when the entry is already complete', async () => {
      pokemonCache.get.mockResolvedValue(
        createPokemonCacheEntry({
          originalDescription: 'Original description',
          translatedDescription: {
            status: PokemonTranslationCacheState.NotRequested,
            text: null,
          },
        }),
      );

      await expect(service.getPokemon('mewtwo')).resolves.toEqual({
        name: 'mewtwo',
        description: 'Original description',
        habitat: 'rare',
        isLegendary: true,
      });

      expect(inFlightRequestCoordinator.run).not.toHaveBeenCalled();
      expect(pokeApiClient.lookupPokemon).not.toHaveBeenCalled();
      expect(pokeApiClient.fetchPokemonSpecies).not.toHaveBeenCalled();
    });

    it('on total cache miss saves a partial entry after lookup, then saves the completed entry after species hydration', async () => {
      pokemonCache.get.mockResolvedValue(null);
      pokeApiClient.lookupPokemon.mockResolvedValue(createLookupResult());
      pokeApiClient.fetchPokemonSpecies.mockResolvedValue(createSpeciesResult());

      await expect(service.getPokemon('mewtwo')).resolves.toEqual({
        name: 'mewtwo',
        description: 'Original description',
        habitat: 'rare',
        isLegendary: true,
      });

      expect(inFlightRequestCoordinator.run).toHaveBeenCalledWith({
        key: 'pokemon:mewtwo:base',
        operation: expect.any(Function),
      });
      expect(pokeApiClient.lookupPokemon).toHaveBeenCalledWith({ name: 'mewtwo' });
      expect(pokemonCache.set).toHaveBeenNthCalledWith(
        1,
        'pokemon:mewtwo',
        {
          name: 'mewtwo',
          speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          habitat: null,
          isLegendary: null,
          originalDescription: null,
          translatedDescription: null,
        },
      );
      expect(pokeApiClient.fetchPokemonSpecies).toHaveBeenCalledWith({
        speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
      });
      expect(pokemonCache.set).toHaveBeenNthCalledWith(
        2,
        'pokemon:mewtwo',
        {
          name: 'mewtwo',
          speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          habitat: 'rare',
          isLegendary: true,
          originalDescription: 'Original description',
          translatedDescription: {
            status: PokemonTranslationCacheState.NotRequested,
            text: null,
          },
        },
      );
    });

    it('when cache already contains the species url, skips lookup and hydrates only the missing species details', async () => {
      pokemonCache.get.mockResolvedValue(
        createPokemonCacheEntry({
          habitat: null,
          isLegendary: null,
          originalDescription: null,
          translatedDescription: null,
        }),
      );
      pokeApiClient.fetchPokemonSpecies.mockResolvedValue(createSpeciesResult());

      await expect(service.getPokemon('mewtwo')).resolves.toEqual({
        name: 'mewtwo',
        description: 'Original description',
        habitat: 'rare',
        isLegendary: true,
      });

      expect(inFlightRequestCoordinator.run).toHaveBeenCalledWith({
        key: 'pokemon:mewtwo:base',
        operation: expect.any(Function),
      });
      expect(pokeApiClient.lookupPokemon).not.toHaveBeenCalled();
      expect(pokeApiClient.fetchPokemonSpecies).toHaveBeenCalledWith({
        speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
      });
      expect(pokemonCache.set).toHaveBeenCalledWith(
        'pokemon:mewtwo',
        {
          name: 'mewtwo',
          speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          habitat: 'rare',
          isLegendary: true,
          originalDescription: 'Original description',
          translatedDescription: {
            status: PokemonTranslationCacheState.NotRequested,
            text: null,
          },
        },
      );
    });

    it('deduplicates concurrent species hydration when the cache already contains only a partial base entry', async () => {
      const inFlightOperations = new Map<string, Promise<unknown>>();
      const speciesDeferred = createDeferred<PokeApiPokemonSpeciesResult>();

      inFlightRequestCoordinator.run.mockImplementation(
        async ({ key, operation }) => {
          const existingOperation = inFlightOperations.get(key);

          if (existingOperation) {
            return existingOperation;
          }

          const startedOperation = operation().finally(() => {
            inFlightOperations.delete(key);
          });

          inFlightOperations.set(key, startedOperation);

          return startedOperation;
        },
      );

      pokemonCache.get.mockResolvedValue(
        createPokemonCacheEntry({
          habitat: null,
          isLegendary: null,
          originalDescription: null,
          translatedDescription: null,
        }),
      );
      pokeApiClient.fetchPokemonSpecies.mockImplementation(
        async () => speciesDeferred.promise,
      );

      const firstRequest = service.getPokemon('mewtwo');
      const secondRequest = service.getPokemon('mewtwo');

      speciesDeferred.resolve(createSpeciesResult());

      await expect(firstRequest).resolves.toEqual({
        name: 'mewtwo',
        description: 'Original description',
        habitat: 'rare',
        isLegendary: true,
      });
      await expect(secondRequest).resolves.toEqual({
        name: 'mewtwo',
        description: 'Original description',
        habitat: 'rare',
        isLegendary: true,
      });

      expect(inFlightRequestCoordinator.run).toHaveBeenCalledTimes(2);
      expect(inFlightRequestCoordinator.run).toHaveBeenNthCalledWith(1, {
        key: 'pokemon:mewtwo:base',
        operation: expect.any(Function),
      });
      expect(inFlightRequestCoordinator.run).toHaveBeenNthCalledWith(2, {
        key: 'pokemon:mewtwo:base',
        operation: expect.any(Function),
      });
      expect(pokeApiClient.lookupPokemon).not.toHaveBeenCalled();
      expect(pokeApiClient.fetchPokemonSpecies).toHaveBeenCalledTimes(1);
      expect(pokemonCache.set).toHaveBeenCalledTimes(1);
      expect(pokemonCache.set).toHaveBeenCalledWith(
        'pokemon:mewtwo',
        {
          name: 'mewtwo',
          speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          habitat: 'rare',
          isLegendary: true,
          originalDescription: 'Original description',
          translatedDescription: {
            status: PokemonTranslationCacheState.NotRequested,
            text: null,
          },
        },
      );
    });

    it('returns description null and keeps translatedDescription null when the species has no description', async () => {
      pokemonCache.get.mockResolvedValue(null);
      pokeApiClient.lookupPokemon.mockResolvedValue(createLookupResult());
      pokeApiClient.fetchPokemonSpecies.mockResolvedValue(
        createSpeciesResult({
          description: null,
        }),
      );

      await expect(service.getPokemon('mewtwo')).resolves.toEqual({
        name: 'mewtwo',
        description: null,
        habitat: 'rare',
        isLegendary: true,
      });

      expect(pokemonCache.set).toHaveBeenNthCalledWith(
        2,
        'pokemon:mewtwo',
        {
          name: 'mewtwo',
          speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          habitat: 'rare',
          isLegendary: true,
          originalDescription: null,
          translatedDescription: null,
        },
      );
    });

    it('propagates PokeApiPokemonNotFoundError', async () => {
      pokemonCache.get.mockResolvedValue(null);
      pokeApiClient.lookupPokemon.mockRejectedValue(new PokeApiPokemonNotFoundError());

      await expect(service.getPokemon('missingno')).rejects.toBeInstanceOf(
        PokeApiPokemonNotFoundError,
      );
    });

    it('propagates PokeApiRateLimitedError', async () => {
      pokemonCache.get.mockResolvedValue(null);
      pokeApiClient.lookupPokemon.mockRejectedValue(new PokeApiRateLimitedError());

      await expect(service.getPokemon('mewtwo')).rejects.toBeInstanceOf(
        PokeApiRateLimitedError,
      );
    });

    it('propagates PokeApiUnavailableError', async () => {
      pokemonCache.get.mockResolvedValue(null);
      pokeApiClient.lookupPokemon.mockRejectedValue(new PokeApiUnavailableError());

      await expect(service.getPokemon('mewtwo')).rejects.toBeInstanceOf(
        PokeApiUnavailableError,
      );
    });

    it('propagates RateLimitExceededError', async () => {
      pokemonCache.get.mockResolvedValue(null);
      pokeApiClient.lookupPokemon.mockRejectedValue(
        new RateLimitExceededError(RateLimitedProvider.PokeApi),
      );

      await expect(service.getPokemon('mewtwo')).rejects.toBeInstanceOf(
        RateLimitExceededError,
      );
    });

    it('uses a stable cache key based on the requested pokemon name', async () => {
      pokemonCache.get.mockResolvedValue(
        createPokemonCacheEntry({
          originalDescription: 'Original description',
          translatedDescription: {
            status: PokemonTranslationCacheState.NotRequested,
            text: null,
          },
        }),
      );

      await service.getPokemon('mewtwo');

      expect(pokemonCache.get).toHaveBeenCalledWith('pokemon:mewtwo');
    });

    it('normalizes the pokemon name when building the cache key', async () => {
      pokemonCache.get.mockResolvedValue(
        createPokemonCacheEntry({
          originalDescription: 'Original description',
          translatedDescription: {
            status: PokemonTranslationCacheState.NotRequested,
            text: null,
          },
        }),
      );

      await service.getPokemon('Mewtwo');

      expect(pokemonCache.get).toHaveBeenCalledWith('pokemon:mewtwo');
    });

    it('reuses the same cached base entry for names that differ only by casing', async () => {
      pokemonCache.get
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(
          createPokemonCacheEntry({
            originalDescription: 'Original description',
            translatedDescription: {
              status: PokemonTranslationCacheState.NotRequested,
              text: null,
            },
          }),
        );
      pokeApiClient.lookupPokemon.mockResolvedValue(createLookupResult());
      pokeApiClient.fetchPokemonSpecies.mockResolvedValue(createSpeciesResult());

      await expect(service.getPokemon('Mewtwo')).resolves.toEqual({
        name: 'mewtwo',
        description: 'Original description',
        habitat: 'rare',
        isLegendary: true,
      });

      await expect(service.getPokemon('mewtwo')).resolves.toEqual({
        name: 'mewtwo',
        description: 'Original description',
        habitat: 'rare',
        isLegendary: true,
      });

      expect(pokemonCache.get).toHaveBeenNthCalledWith(1, 'pokemon:mewtwo');
      expect(pokemonCache.get).toHaveBeenNthCalledWith(2, 'pokemon:mewtwo');
      expect(pokeApiClient.lookupPokemon).toHaveBeenCalledTimes(1);
      expect(pokeApiClient.fetchPokemonSpecies).toHaveBeenCalledTimes(1);
    });

    it('fails with an explicit invariant error when asked to build a basic view from incomplete base data', async () => {
      pokemonCache.get.mockResolvedValue(
        createPokemonCacheEntry({
          isLegendary: null,
          originalDescription: 'Original description',
          translatedDescription: {
            status: PokemonTranslationCacheState.NotRequested,
            text: null,
          },
        }),
      );
      pokeApiClient.fetchPokemonSpecies.mockResolvedValue(
        createSpeciesResult({
          isLegendary: null as unknown as boolean,
        }),
      );

      await expect(service.getPokemon('mewtwo')).rejects.toThrow(
        'Pokemon base data is incomplete',
      );
    });
  });

  describe('getTranslatedPokemon', () => {
    it('returns the cached translated description without calling translation or PokeAPI when translation is already available', async () => {
      pokemonCache.get.mockResolvedValue(
        createPokemonCacheEntry({
          originalDescription: 'Original description',
          translatedDescription: {
            status: PokemonTranslationCacheState.Translated,
            text: 'Translated description',
          },
        }),
      );

      await expect(service.getTranslatedPokemon('mewtwo')).resolves.toEqual({
        name: 'mewtwo',
        description: 'Translated description',
        habitat: 'rare',
        isLegendary: true,
        translationStatus: TranslationStatus.Translated,
      });

      expect(inFlightRequestCoordinator.run).not.toHaveBeenCalled();
      expect(translationService.translateDescription).not.toHaveBeenCalled();
      expect(pokeApiClient.lookupPokemon).not.toHaveBeenCalled();
      expect(pokeApiClient.fetchPokemonSpecies).not.toHaveBeenCalled();
    });

    it('reuses the same normalized base cache entry when basic and translated calls use different casing', async () => {
      pokemonCache.get
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(
          createPokemonCacheEntry({
            originalDescription: 'Original description',
            translatedDescription: {
              status: PokemonTranslationCacheState.NotRequested,
              text: null,
            },
          }),
        )
        .mockResolvedValueOnce(
          createPokemonCacheEntry({
            originalDescription: 'Original description',
            translatedDescription: {
              status: PokemonTranslationCacheState.NotRequested,
              text: null,
            },
          }),
        )
        .mockResolvedValueOnce(
          createPokemonCacheEntry({
            originalDescription: 'Original description',
            translatedDescription: {
              status: PokemonTranslationCacheState.NotRequested,
              text: null,
            },
          }),
        );
      pokeApiClient.lookupPokemon.mockResolvedValue(createLookupResult());
      pokeApiClient.fetchPokemonSpecies.mockResolvedValue(createSpeciesResult());
      translationService.translateDescription.mockResolvedValue(
        createTranslationResult(),
      );

      await expect(service.getPokemon('Mewtwo')).resolves.toEqual({
        name: 'mewtwo',
        description: 'Original description',
        habitat: 'rare',
        isLegendary: true,
      });

      await expect(service.getTranslatedPokemon('mewtwo')).resolves.toEqual({
        name: 'mewtwo',
        description: 'Translated description',
        habitat: 'rare',
        isLegendary: true,
        translationStatus: TranslationStatus.Translated,
      });

      expect(pokemonCache.get).toHaveBeenNthCalledWith(1, 'pokemon:mewtwo');
      expect(pokemonCache.get).toHaveBeenNthCalledWith(2, 'pokemon:mewtwo');
      expect(pokemonCache.get).toHaveBeenNthCalledWith(3, 'pokemon:mewtwo');
      expect(pokeApiClient.lookupPokemon).toHaveBeenCalledTimes(1);
      expect(pokeApiClient.fetchPokemonSpecies).toHaveBeenCalledTimes(1);
    });

    it('translates and updates only the translated description when base data is cached and translation was not requested yet', async () => {
      pokemonCache.get.mockResolvedValue(
        createPokemonCacheEntry({
          originalDescription: 'Original description',
          translatedDescription: {
            status: PokemonTranslationCacheState.NotRequested,
            text: null,
          },
        }),
      );
      translationService.translateDescription.mockResolvedValue(
        createTranslationResult(),
      );

      await expect(service.getTranslatedPokemon('mewtwo')).resolves.toEqual({
        name: 'mewtwo',
        description: 'Translated description',
        habitat: 'rare',
        isLegendary: true,
        translationStatus: TranslationStatus.Translated,
      });

      expect(inFlightRequestCoordinator.run).toHaveBeenCalledWith({
        key: 'pokemon:mewtwo:translation',
        operation: expect.any(Function),
      });
      expect(translationService.translateDescription).toHaveBeenCalledWith({
        description: 'Original description',
        habitat: 'rare',
        isLegendary: true,
      });
      expect(pokemonCache.set).toHaveBeenCalledWith(
        'pokemon:mewtwo',
        {
          name: 'mewtwo',
          speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          habitat: 'rare',
          isLegendary: true,
          originalDescription: 'Original description',
          translatedDescription: {
            status: PokemonTranslationCacheState.Translated,
            text: 'Translated description',
          },
        },
      );
    });

    it('retries translation when the cached translated description is temporarily unavailable', async () => {
      pokemonCache.get.mockResolvedValue(
        createPokemonCacheEntry({
          originalDescription: 'Original description',
          translatedDescription: {
            status: PokemonTranslationCacheState.TemporarilyUnavailable,
            text: 'Original description',
          },
        }),
      );
      translationService.translateDescription.mockResolvedValue(
        createTranslationResult(),
      );

      await expect(service.getTranslatedPokemon('mewtwo')).resolves.toEqual({
        name: 'mewtwo',
        description: 'Translated description',
        habitat: 'rare',
        isLegendary: true,
        translationStatus: TranslationStatus.Translated,
      });

      expect(translationService.translateDescription).toHaveBeenCalledTimes(1);
    });

    it('returns description_missing and skips translation when the base description is absent', async () => {
      pokemonCache.get.mockResolvedValue(
        createPokemonCacheEntry({
          originalDescription: null,
          translatedDescription: null,
        }),
      );

      await expect(service.getTranslatedPokemon('mewtwo')).resolves.toEqual({
        name: 'mewtwo',
        description: null,
        habitat: 'rare',
        isLegendary: true,
        translationStatus: TranslationStatus.DescriptionMissing,
      });

      expect(translationService.translateDescription).not.toHaveBeenCalled();
    });

    it('persists the temporary fallback when translation is temporarily unavailable', async () => {
      pokemonCache.get.mockResolvedValue(
        createPokemonCacheEntry({
          originalDescription: 'Original description',
          translatedDescription: {
            status: PokemonTranslationCacheState.NotRequested,
            text: null,
          },
        }),
      );
      translationService.translateDescription.mockResolvedValue(
        createTranslationResult({
          description: 'Original description',
          translationStatus: TranslationStatus.TemporarilyUnavailable,
        }),
      );

      await expect(service.getTranslatedPokemon('mewtwo')).resolves.toEqual({
        name: 'mewtwo',
        description: 'Original description',
        habitat: 'rare',
        isLegendary: true,
        translationStatus: TranslationStatus.TemporarilyUnavailable,
      });

      expect(pokemonCache.set).toHaveBeenCalledWith(
        'pokemon:mewtwo',
        {
          name: 'mewtwo',
          speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          habitat: 'rare',
          isLegendary: true,
          originalDescription: 'Original description',
          translatedDescription: {
            status: PokemonTranslationCacheState.TemporarilyUnavailable,
            text: 'Original description',
          },
        },
      );
    });

    it('reuses getPokemon for base hydration before attempting translation when no translated cache hit is available', async () => {
      const getPokemonSpy = jest
        .spyOn(service, 'getPokemon')
        .mockResolvedValue({
          name: 'mewtwo',
          description: 'Original description',
          habitat: 'rare',
          isLegendary: true,
        });
      pokemonCache.get.mockResolvedValue(
        createPokemonCacheEntry({
          originalDescription: 'Original description',
          translatedDescription: {
            status: PokemonTranslationCacheState.NotRequested,
            text: null,
          },
        }),
      );
      translationService.translateDescription.mockResolvedValue(
        createTranslationResult(),
      );

      await service.getTranslatedPokemon('mewtwo');

      expect(getPokemonSpy).toHaveBeenCalledWith('mewtwo');
      expect(inFlightRequestCoordinator.run).toHaveBeenCalledWith({
        key: 'pokemon:mewtwo:translation',
        operation: expect.any(Function),
      });
      expect(pokeApiClient.lookupPokemon).not.toHaveBeenCalled();
      expect(pokeApiClient.fetchPokemonSpecies).not.toHaveBeenCalled();
    });

    it('fails with an explicit invariant error when base data is still incomplete after reusing getPokemon', async () => {
      const getPokemonSpy = jest
        .spyOn(service, 'getPokemon')
        .mockResolvedValue({
          name: 'mewtwo',
          description: 'Original description',
          habitat: 'rare',
          isLegendary: true,
        });

      pokemonCache.get
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(
          createPokemonCacheEntry({
            habitat: null,
            isLegendary: null,
            originalDescription: null,
            translatedDescription: null,
          }),
        );

      await expect(service.getTranslatedPokemon('mewtwo')).rejects.toThrow(
        'Pokemon base data should be available after base hydration',
      );

      expect(getPokemonSpy).toHaveBeenCalledWith('mewtwo');
      expect(translationService.translateDescription).not.toHaveBeenCalled();
    });

    it('uses a distinct translation coordination key after base hydration on translated cache miss', async () => {
      const getPokemonSpy = jest
        .spyOn(service, 'getPokemon')
        .mockResolvedValue({
          name: 'mewtwo',
          description: 'Original description',
          habitat: 'rare',
          isLegendary: true,
        });

      pokemonCache.get
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(
          createPokemonCacheEntry({
            originalDescription: 'Original description',
            translatedDescription: {
              status: PokemonTranslationCacheState.NotRequested,
              text: null,
            },
          }),
        );
      translationService.translateDescription.mockResolvedValue(
        createTranslationResult(),
      );

      await service.getTranslatedPokemon('mewtwo');

      expect(getPokemonSpy).toHaveBeenCalledWith('mewtwo');
      expect(inFlightRequestCoordinator.run).toHaveBeenNthCalledWith(1, {
        key: 'pokemon:mewtwo:translation',
        operation: expect.any(Function),
      });
    });
  });
});

function createLookupResult(
  overrides: Partial<PokeApiPokemonLookupResult> = {},
): PokeApiPokemonLookupResult {
  return {
    name: 'mewtwo',
    speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
    ...overrides,
  };
}

function createSpeciesResult(
  overrides: Partial<PokeApiPokemonSpeciesResult> = {},
): PokeApiPokemonSpeciesResult {
  return {
    description: 'Original description',
    habitat: 'rare',
    isLegendary: true,
    ...overrides,
  };
}

function createTranslationResult(
  overrides: Partial<TranslationResult> = {},
): TranslationResult {
  return {
    description: 'Translated description',
    translationStatus: TranslationStatus.Translated,
    ...overrides,
  };
}

function createPokemonCacheEntry(
  overrides: Partial<PokemonCacheEntry> = {},
): PokemonCacheEntry {
  return {
    name: 'mewtwo',
    speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
    habitat: 'rare',
    isLegendary: true,
    originalDescription: 'Original description',
    translatedDescription: {
      status: PokemonTranslationCacheState.NotRequested,
      text: null,
    },
    ...overrides,
  };
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;

  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });

  return {
    promise,
    resolve,
    reject,
  };
}
