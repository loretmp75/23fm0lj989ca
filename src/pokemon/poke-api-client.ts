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

export type PokeApiPokemonRequest = {
  name: string;
};

export type PokeApiPokemonResult = {
  name: string;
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
    _request: PokeApiPokemonLookupRequest,
  ): Promise<PokeApiPokemonLookupResult> {
    throw new Error('Not implemented yet');
  }

  async fetchPokemonSpecies(
    _request: PokeApiPokemonSpeciesRequest,
  ): Promise<PokeApiPokemonSpeciesResult> {
    throw new Error('Not implemented yet');
  }

  /**
   * Resolves the requested Pokemon through PokeAPI and returns the normalized
   * data needed by the application.
   *
   * The lookup is performed in two steps: first `/pokemon/{name}` is used to
   * resolve the public identifier, then the returned `species.url` is followed
   * to read species-level fields such as habitat, legendary status, and flavor
   * text. The client maps provider and transport failures to application
   * exceptions and leaves business recovery or HTTP translation to the caller.
   *
   * @throws {Error}
   * Thrown when `request.name` is blank, longer than `100` characters, or
   * contains characters outside `[A-Za-z0-9_-]`.
   *
   * @throws {RateLimitExceededError}
   * Thrown when local outbound capacity toward `PokeAPI` is exhausted before
   * one of the required upstream calls can start.
   *
   * @throws {PokeApiPokemonNotFoundError}
   * Thrown when the initial `/pokemon/{name}` lookup returns `404`.
   *
   * @throws {PokeApiRateLimitedError}
   * Thrown when PokeAPI responds with `429 Too Many Requests`.
   *
   * @throws {PokeApiUnavailableError}
   * Thrown when a required dependent resource is missing, when PokeAPI returns
   * an unexpected non-404 failure, or when the HTTP request itself fails.
   */
  async fetchPokemon(request: PokeApiPokemonRequest): Promise<PokeApiPokemonResult> {
    this.assertPokemonName(request.name);

    await this.rateLimitControl.reserve({
      provider: RateLimitedProvider.PokeApi,
    });

    const pokemon = await this.fetchPokemonResource(request.name);

    if (!pokemon) {
      throw new PokeApiPokemonNotFoundError();
    }

    const speciesUrl = pokemon.species?.url;

    if (!speciesUrl) {
      throw new PokeApiUnavailableError();
    }

    await this.rateLimitControl.reserve({
      provider: RateLimitedProvider.PokeApi,
    });

    const species = await this.fetchSpeciesResource(speciesUrl);

    if (!species) {
      throw new PokeApiUnavailableError();
    }

    return {
      name: pokemon.name,
      description: this.readDescription(species),
      habitat: species.habitat?.name ?? null,
      isLegendary: species.is_legendary,
    };
  }

  private async fetchPokemonResource(name: string): Promise<PokemonResponse | null> {
    return this.fetchJson<PokemonResponse>(
      `${PokeApiClient.baseUrl}/pokemon/${encodeURIComponent(name)}`,
    );
  }

  private async fetchSpeciesResource(url: string): Promise<PokemonSpeciesResponse | null> {
    return this.fetchJson<PokemonSpeciesResponse>(url);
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
  private async fetchJson<T>(url: string): Promise<T | null> {
    const fetchFn = this.options.fetch ?? fetch;

    try {
      const response = await fetchFn(url, {
        method: 'GET',
      });

      if (response.status === 404) {
        return null;
      }

      if (response.status === 429) {
        throw new PokeApiRateLimitedError();
      }

      if (!response.ok) {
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
}
