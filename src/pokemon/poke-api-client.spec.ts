import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { RateLimitExceededError } from '../rate-limit/rate-limit-exceeded.error';
import { RateLimitControl } from '../rate-limit/rate-limit-control';
import { RateLimitedProvider } from '../rate-limit/rate-limited-provider';
import { PokeApiClient } from './poke-api-client';
import { PokeApiPokemonNotFoundError } from './poke-api-pokemon-not-found.error';
import { PokeApiRateLimitedError } from './poke-api-rate-limited.error';
import { PokeApiUnavailableError } from './poke-api-unavailable.error';

describe('PokeApiClient', () => {
  let rateLimitControl: jest.Mocked<RateLimitControl>;
  let fetchMock: jest.MockedFunction<typeof fetch>;
  let client: PokeApiClient;

  beforeEach(() => {
    rateLimitControl = {
      registerCooldown: jest
        .fn<RateLimitControl['registerCooldown']>()
        .mockResolvedValue(undefined),
      reserve: jest.fn<RateLimitControl['reserve']>().mockResolvedValue(undefined),
    };
    fetchMock = jest.fn<typeof fetch>();

    client = new PokeApiClient(rateLimitControl, {
      fetch: fetchMock as typeof fetch,
    });
  });

  it('reserves outbound capacity before calling the pokemon endpoint', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          name: 'mewtwo',
          species: {
            name: 'mewtwo',
            url: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          habitat: {
            name: 'rare',
          },
          is_legendary: true,
          flavor_text_entries: [
            {
              flavor_text:
                'It was created by\na scientist after\nyears of horrific\fgene splicing and\nDNA engineering\nexperiments.',
              language: {
                name: 'en',
              },
            },
          ],
        }),
      } as Response);

    await client.fetchPokemon({ name: 'mewtwo' });

    expect(rateLimitControl.reserve).toHaveBeenNthCalledWith(1, {
      provider: RateLimitedProvider.PokeApi,
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://pokeapi.co/api/v2/pokemon/mewtwo',
      expect.any(Object),
    );
  });

  it('reserves outbound capacity again before calling the species endpoint', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          name: 'mewtwo',
          species: {
            name: 'mewtwo',
            url: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          habitat: {
            name: 'rare',
          },
          is_legendary: true,
          flavor_text_entries: [],
        }),
      } as Response);

    await client.fetchPokemon({ name: 'mewtwo' });

    expect(rateLimitControl.reserve).toHaveBeenNthCalledWith(2, {
      provider: RateLimitedProvider.PokeApi,
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://pokeapi.co/api/v2/pokemon-species/150/',
      expect.any(Object),
    );
  });

  it('uses the species url returned by the pokemon payload for the second call', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          name: 'mewtwo-mega-x',
          species: {
            name: 'mewtwo',
            url: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          habitat: {
            name: 'rare',
          },
          is_legendary: true,
          flavor_text_entries: [],
        }),
      } as Response);

    await client.fetchPokemon({ name: 'mewtwo-mega-x' });

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://pokeapi.co/api/v2/pokemon-species/150/',
      expect.any(Object),
    );
  });

  it('maps a missing species url to PokeApiUnavailableError without starting the second call', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        name: 'mewtwo',
        species: {
          name: 'mewtwo',
        },
      }),
    } as Response);

    await expect(client.fetchPokemon({ name: 'mewtwo' })).rejects.toBeInstanceOf(
      PokeApiUnavailableError,
    );

    expect(rateLimitControl.reserve).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns the normalized pokemon information derived from the two payloads', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          name: 'mewtwo',
          species: {
            name: 'mewtwo',
            url: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          habitat: {
            name: 'rare',
          },
          is_legendary: true,
          flavor_text_entries: [
            {
              flavor_text:
                'It was created by\na scientist after\nyears of horrific\fgene splicing and\nDNA engineering\nexperiments.',
              language: {
                name: 'en',
              },
            },
          ],
        }),
      } as Response);

    await expect(client.fetchPokemon({ name: 'mewtwo' })).resolves.toEqual({
      name: 'mewtwo',
      description:
        'It was created by a scientist after years of horrific gene splicing and DNA engineering experiments.',
      habitat: 'rare',
      isLegendary: true,
    });
  });

  it('returns null habitat when the species payload omits habitat', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          name: 'mewtwo',
          species: {
            name: 'mewtwo',
            url: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          habitat: null,
          is_legendary: true,
          flavor_text_entries: [
            {
              flavor_text:
                'It was created by\na scientist after\nyears of horrific\fgene splicing and\nDNA engineering\nexperiments.',
              language: {
                name: 'en',
              },
            },
          ],
        }),
      } as Response);

    await expect(client.fetchPokemon({ name: 'mewtwo' })).resolves.toEqual({
      name: 'mewtwo',
      description:
        'It was created by a scientist after years of horrific gene splicing and DNA engineering experiments.',
      habitat: null,
      isLegendary: true,
    });
  });

  it('returns null description when no english flavor text exists', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          name: 'mewtwo',
          species: {
            name: 'mewtwo',
            url: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          habitat: {
            name: 'rare',
          },
          is_legendary: true,
          flavor_text_entries: [
            {
              flavor_text: 'Un Pokemon tres feroce.',
              language: {
                name: 'it',
              },
            },
          ],
        }),
      } as Response);

    await expect(client.fetchPokemon({ name: 'mewtwo' })).resolves.toEqual({
      name: 'mewtwo',
      description: null,
      habitat: 'rare',
      isLegendary: true,
    });
  });

  it('propagates local rate limit exhaustion before any HTTP call starts', async () => {
    const rateLimitExceededError = new RateLimitExceededError(RateLimitedProvider.PokeApi);

    rateLimitControl.reserve.mockRejectedValueOnce(rateLimitExceededError);

    await expect(client.fetchPokemon({ name: 'mewtwo' })).rejects.toBe(rateLimitExceededError);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fails without partial data when the second reservation is rejected', async () => {
    const rateLimitExceededError = new RateLimitExceededError(RateLimitedProvider.PokeApi);

    rateLimitControl.reserve
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(rateLimitExceededError);
    fetchMock.mockResolvedValueOnce({
      ok: true,
        json: async () => ({
          name: 'mewtwo',
          species: {
            name: 'mewtwo',
            url: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          },
        }),
      } as Response);

    await expect(client.fetchPokemon({ name: 'mewtwo' })).rejects.toBe(rateLimitExceededError);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('maps a 404 from the pokemon endpoint to PokeApiPokemonNotFoundError', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 404,
    } as Response);

    await expect(client.fetchPokemon({ name: 'missingno' })).rejects.toBeInstanceOf(
      PokeApiPokemonNotFoundError,
    );
  });

  it('maps a 404 from the species endpoint to PokeApiUnavailableError', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          name: 'mewtwo',
          species: {
            name: 'mewtwo',
            url: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
      } as Response);

    await expect(client.fetchPokemon({ name: 'mewtwo' })).rejects.toBeInstanceOf(
      PokeApiUnavailableError,
    );
  });

  it('maps a 429 from the pokemon endpoint to PokeApiRateLimitedError', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 429,
    } as Response);

    await expect(client.fetchPokemon({ name: 'mewtwo' })).rejects.toBeInstanceOf(
      PokeApiRateLimitedError,
    );

    expect(rateLimitControl.registerCooldown).not.toHaveBeenCalled();
  });

  it('maps a 429 from the species endpoint to PokeApiRateLimitedError', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          name: 'mewtwo',
          species: {
            name: 'mewtwo',
            url: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
      } as Response);

    await expect(client.fetchPokemon({ name: 'mewtwo' })).rejects.toBeInstanceOf(
      PokeApiRateLimitedError,
    );

    expect(rateLimitControl.registerCooldown).not.toHaveBeenCalled();
  });

  it('maps a non-404 and non-429 unsuccessful pokemon response to PokeApiUnavailableError', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 500,
    } as Response);

    await expect(client.fetchPokemon({ name: 'mewtwo' })).rejects.toBeInstanceOf(
      PokeApiUnavailableError,
    );
  });

  it('maps network failures to PokeApiUnavailableError', async () => {
    fetchMock.mockRejectedValue(new Error('socket hang up'));

    await expect(client.fetchPokemon({ name: 'mewtwo' })).rejects.toBeInstanceOf(
      PokeApiUnavailableError,
    );
  });

  it('rejects blank names before reserving outbound capacity', async () => {
    await expect(client.fetchPokemon({ name: '   ' })).rejects.toThrow(
      'Pokemon name must be a non-empty string up to 100 characters long and contain only letters, numbers, "-" or "_"',
    );

    expect(rateLimitControl.reserve).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects names longer than 100 characters before reserving outbound capacity', async () => {
    await expect(client.fetchPokemon({ name: 'm'.repeat(101) })).rejects.toThrow(
      'Pokemon name must be a non-empty string up to 100 characters long and contain only letters, numbers, "-" or "_"',
    );

    expect(rateLimitControl.reserve).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects names with unsupported characters before reserving outbound capacity', async () => {
    await expect(client.fetchPokemon({ name: 'mr. mime' })).rejects.toThrow(
      'Pokemon name must be a non-empty string up to 100 characters long and contain only letters, numbers, "-" or "_"',
    );

    expect(rateLimitControl.reserve).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
