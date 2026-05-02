import { Logger } from '@nestjs/common';
import { RateLimitControl } from '../rate-limit/rate-limit-control';
import { RateLimitedProvider } from '../rate-limit/rate-limited-provider';
import { PokeApiPokemonNotFoundError } from './poke-api-pokemon-not-found.error';
import { PokeApiRateLimitedError } from './poke-api-rate-limited.error';
import { PokeApiUnavailableError } from './poke-api-unavailable.error';

type PokeApiClientOptions = {
  fetch?: typeof fetch;
};

export type PokeApiPokemonLookupRequest = {
  name: string;
};

export type PokeApiPokemonLookupResult = {
  name: string;
  speciesUrl: string;
};

export type PokeApiPokemonSpeciesRequest = {
  speciesUrl: string;
};

export type PokeApiPokemonSpeciesResult = {
  description: string | null;
  habitat: string | null;
  isLegendary: boolean;
};

type PokemonResponse = {
  name: string;
  species?: {
    url?: string;
  };
};

type PokemonSpeciesResponse = {
  habitat?: {
    name?: string;
  } | null;
  is_legendary: boolean;
  flavor_text_entries?: Array<{
    flavor_text?: string;
    language?: {
      name?: string;
    };
  }>;
};

export class PokeApiClient {
  private static readonly baseUrl = 'https://pokeapi.co/api/v2';
  private static readonly maxPokemonNameLength = 100;
  private static readonly pokemonNamePattern = /^[A-Za-z0-9_-]+$/;
  private readonly logger = new Logger(PokeApiClient.name);

  /**
   * Creates a client dedicated to the PokeAPI REST endpoints used by the app.
   *
   * `RateLimitControl` is injected so outbound fair-use capacity is reserved
   * before each upstream call. `fetch` remains injectable to keep the client
   * easy to test without patching global runtime state.
   */
  constructor(
    private readonly rateLimitControl: RateLimitControl,
    private readonly options: PokeApiClientOptions = {},
  ) {}

  async lookupPokemon(
    request: PokeApiPokemonLookupRequest,
  ): Promise<PokeApiPokemonLookupResult> {
    this.assertPokemonName(request.name);

    this.logger.debug({
      event: 'pokeapi.lookup.start',
      operation: 'lookupPokemon',
      provider: RateLimitedProvider.PokeApi,
      pokemonName: request.name,
    });

    await this.rateLimitControl.reserve({
      provider: RateLimitedProvider.PokeApi,
    });

    const pokemon = await this.fetchPokemonResource(request.name, 'lookupPokemon');

    if (!pokemon) {
      this.logger.warn({
        event: 'pokeapi.lookup.not_found',
        operation: 'lookupPokemon',
        provider: RateLimitedProvider.PokeApi,
        pokemonName: request.name,
        outcome: 'not_found',
        errorType: PokeApiPokemonNotFoundError.name,
      });

      throw new PokeApiPokemonNotFoundError();
    }

    const speciesUrl = pokemon.species?.url;

    if (!speciesUrl) {
      this.logger.warn({
        event: 'pokeapi.lookup.missing_species_url',
        operation: 'lookupPokemon',
        provider: RateLimitedProvider.PokeApi,
        pokemonName: request.name,
        resolvedPokemonName: pokemon.name,
        outcome: 'unavailable',
        errorType: PokeApiUnavailableError.name,
      });

      throw new PokeApiUnavailableError();
    }

    this.logger.debug({
      event: 'pokeapi.lookup.success',
      operation: 'lookupPokemon',
      provider: RateLimitedProvider.PokeApi,
      pokemonName: request.name,
      resolvedPokemonName: pokemon.name,
    });

    return {
      name: pokemon.name,
      speciesUrl,
    };
  }

  async fetchPokemonSpecies(
    request: PokeApiPokemonSpeciesRequest,
  ): Promise<PokeApiPokemonSpeciesResult> {
    this.assertSpeciesUrl(request.speciesUrl);

    this.logger.debug({
      event: 'pokeapi.species.start',
      operation: 'fetchPokemonSpecies',
      provider: RateLimitedProvider.PokeApi,
      speciesUrl: request.speciesUrl,
    });

    await this.rateLimitControl.reserve({
      provider: RateLimitedProvider.PokeApi,
    });

    const species = await this.fetchSpeciesResource(
      request.speciesUrl,
      'fetchPokemonSpecies',
    );

    if (!species) {
      this.logger.warn({
        event: 'pokeapi.species.not_found',
        operation: 'fetchPokemonSpecies',
        provider: RateLimitedProvider.PokeApi,
        speciesUrl: request.speciesUrl,
        outcome: 'unavailable',
        errorType: PokeApiUnavailableError.name,
      });

      throw new PokeApiUnavailableError();
    }

    const result = {
      description: this.readDescription(species),
      habitat: species.habitat?.name ?? null,
      isLegendary: species.is_legendary,
    };

    this.logger.debug({
      event: 'pokeapi.species.success',
      operation: 'fetchPokemonSpecies',
      provider: RateLimitedProvider.PokeApi,
      speciesUrl: request.speciesUrl,
      hasDescription: result.description !== null,
      habitat: result.habitat,
      isLegendary: result.isLegendary,
    });

    return result;
  }

  private async fetchPokemonResource(
    name: string,
    operation: 'lookupPokemon',
  ): Promise<PokemonResponse | null> {
    return this.fetchJson<PokemonResponse>(
      `${PokeApiClient.baseUrl}/pokemon/${encodeURIComponent(name)}`,
      operation,
    );
  }

  private async fetchSpeciesResource(
    url: string,
    operation: 'fetchPokemonSpecies',
  ): Promise<PokemonSpeciesResponse | null> {
    return this.fetchJson<PokemonSpeciesResponse>(url, operation);
  }

  /**
   * Fetches a PokeAPI resource and maps transport or non-404 upstream failures
   * to application errors. A `404` is returned as `null` so the caller can
   * decide its business meaning based on which resource was being followed.
   *
   * @throws {PokeApiRateLimitedError}
   * Thrown when PokeAPI responds with `429 Too Many Requests`.
   *
   * @throws {PokeApiUnavailableError}
   * Thrown when PokeAPI is temporarily unavailable, returns an unexpected
   * non-404 failure, or the HTTP request itself fails.
   */
  private async fetchJson<T>(
    url: string,
    operation: 'lookupPokemon' | 'fetchPokemonSpecies',
  ): Promise<T | null> {
    const fetchFn = this.options.fetch ?? fetch;

    try {
      const response = await fetchFn(url, {
        method: 'GET',
      });

      if (response.status === 404) {
        return null;
      }

      if (response.status === 429) {
        this.logger.warn({
          event: 'pokeapi.request.rate_limited',
          operation,
          provider: RateLimitedProvider.PokeApi,
          url,
          statusCode: 429,
          errorType: PokeApiRateLimitedError.name,
        });

        throw new PokeApiRateLimitedError();
      }

      if (!response.ok) {
        this.logger.warn({
          event: 'pokeapi.request.unavailable',
          operation,
          provider: RateLimitedProvider.PokeApi,
          url,
          statusCode: response.status,
          errorType: PokeApiUnavailableError.name,
        });

        throw new PokeApiUnavailableError();
      }

      return (await response.json()) as T;
    } catch (error) {
      if (
        error instanceof PokeApiRateLimitedError ||
        error instanceof PokeApiUnavailableError
      ) {
        throw error;
      }

      this.logger.error({
        event: 'pokeapi.request.failed',
        operation,
        provider: RateLimitedProvider.PokeApi,
        url,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      });

      throw new PokeApiUnavailableError();
    }
  }

  private readDescription(species: PokemonSpeciesResponse): string | null {
    const englishFlavorText = species.flavor_text_entries?.find(
      (entry) => entry.language?.name === 'en',
    );

    if (!englishFlavorText?.flavor_text) {
      return null;
    }

    const normalizedDescription = englishFlavorText.flavor_text
      .replace(/[\n\f\r]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    return normalizedDescription.length > 0 ? normalizedDescription : null;
  }

  private assertPokemonName(name: string): void {
    if (
      typeof name !== 'string' ||
      name.trim().length === 0 ||
      name.length > PokeApiClient.maxPokemonNameLength ||
      !PokeApiClient.pokemonNamePattern.test(name)
    ) {
      throw new Error(
        'Pokemon name must be a non-empty string up to 100 characters long and contain only letters, numbers, "-" or "_"',
      );
    }
  }

  private assertSpeciesUrl(speciesUrl: string): void {
    if (typeof speciesUrl !== 'string' || speciesUrl.trim().length === 0) {
      throw new Error('Species URL must be a non-empty string when provided');
    }
  }
}
