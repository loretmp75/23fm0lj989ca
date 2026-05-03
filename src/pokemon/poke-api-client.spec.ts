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

  describe('lookupPokemon', () => {
    it('reserves outbound capacity before calling the pokemon endpoint', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          name: 'mewtwo',
          species: {
            url: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          },
        }),
      } as Response);

      await client.lookupPokemon({ name: 'mewtwo' });

      expect(rateLimitControl.reserve).toHaveBeenCalledWith({
        provider: RateLimitedProvider.PokeApi,
      });
      expect(fetchMock).toHaveBeenCalledWith(
        'https://pokeapi.co/api/v2/pokemon/mewtwo',
        expect.any(Object),
      );
    });

    it('returns the resolved pokemon name and species url from the pokemon payload', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          name: 'mewtwo',
          species: {
            url: 'https://pokeapi.co/api/v2/pokemon-species/150/',
          },
        }),
      } as Response);

      await expect(client.lookupPokemon({ name: 'mewtwo' })).resolves.toEqual({
        name: 'mewtwo',
        speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
      });
    });

    it('maps a missing species url to PokeApiUnavailableError', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          name: 'mewtwo',
          species: {},
        }),
      } as Response);

      await expect(client.lookupPokemon({ name: 'mewtwo' })).rejects.toBeInstanceOf(
        PokeApiUnavailableError,
      );
    });

    it('propagates a local rate-limit rejection before any HTTP call is attempted', async () => {
      const rateLimitExceededError = new RateLimitExceededError(
        RateLimitedProvider.PokeApi,
      );

      rateLimitControl.reserve.mockRejectedValueOnce(rateLimitExceededError);

      await expect(client.lookupPokemon({ name: 'mewtwo' })).rejects.toBe(
        rateLimitExceededError,
      );

      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('maps a missing pokemon to PokeApiPokemonNotFoundError', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 404,
      } as Response);

      await expect(client.lookupPokemon({ name: 'missingno' })).rejects.toBeInstanceOf(
        PokeApiPokemonNotFoundError,
      );
    });

    it('maps a pokemon 429 response to PokeApiRateLimitedError', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 429,
      } as Response);

      await expect(client.lookupPokemon({ name: 'mewtwo' })).rejects.toBeInstanceOf(
        PokeApiRateLimitedError,
      );
    });

    it('maps an unexpected pokemon response status to PokeApiUnavailableError', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 500,
      } as Response);

      await expect(client.lookupPokemon({ name: 'mewtwo' })).rejects.toBeInstanceOf(
        PokeApiUnavailableError,
      );
    });

    it('maps a pokemon fetch failure to PokeApiUnavailableError', async () => {
      fetchMock.mockRejectedValueOnce(new Error('socket hang up'));

      await expect(client.lookupPokemon({ name: 'mewtwo' })).rejects.toBeInstanceOf(
        PokeApiUnavailableError,
      );
    });

    it('rejects when name contains only whitespace', async () => {
      await expect(client.lookupPokemon({ name: '   ' })).rejects.toThrow(
        'Pokemon name must be a non-empty string up to 100 characters long and contain only letters, numbers, "-" or "_"',
      );

      expect(rateLimitControl.reserve).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects when name is longer than 100 characters', async () => {
      await expect(client.lookupPokemon({ name: 'm'.repeat(101) })).rejects.toThrow(
        'Pokemon name must be a non-empty string up to 100 characters long and contain only letters, numbers, "-" or "_"',
      );

      expect(rateLimitControl.reserve).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects when name contains unsupported characters', async () => {
      await expect(client.lookupPokemon({ name: 'mr. mime' })).rejects.toThrow(
        'Pokemon name must be a non-empty string up to 100 characters long and contain only letters, numbers, "-" or "_"',
      );

      expect(rateLimitControl.reserve).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('fetchPokemonSpecies', () => {
    it('reserves outbound capacity before calling the species endpoint', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          habitat: {
            name: 'rare',
          },
          is_legendary: true,
          flavor_text_entries: [],
        }),
      } as Response);

      await client.fetchPokemonSpecies({
        speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
      });

      expect(rateLimitControl.reserve).toHaveBeenCalledWith({
        provider: RateLimitedProvider.PokeApi,
      });
      expect(fetchMock).toHaveBeenCalledWith(
        'https://pokeapi.co/api/v2/pokemon-species/150/',
        expect.any(Object),
      );
    });

    it('returns normalized species information from the species payload', async () => {
      fetchMock.mockResolvedValueOnce({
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

      await expect(
        client.fetchPokemonSpecies({
          speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
        }),
      ).resolves.toEqual({
        description:
          'It was created by a scientist after years of horrific gene splicing and DNA engineering experiments.',
        habitat: 'rare',
        isLegendary: true,
      });
    });

    it('returns null description when no english flavor text exists', async () => {
      fetchMock.mockResolvedValueOnce({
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

      await expect(
        client.fetchPokemonSpecies({
          speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
        }),
      ).resolves.toEqual({
        description: null,
        habitat: 'rare',
        isLegendary: true,
      });
    });

    it('returns null description when english flavor text normalizes to an empty string', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          habitat: {
            name: 'rare',
          },
          is_legendary: true,
          flavor_text_entries: [
            {
              flavor_text: '\n \f \r  ',
              language: {
                name: 'en',
              },
            },
          ],
        }),
      } as Response);

      await expect(
        client.fetchPokemonSpecies({
          speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
        }),
      ).resolves.toEqual({
        description: null,
        habitat: 'rare',
        isLegendary: true,
      });
    });

    it('returns null habitat when the species payload omits habitat', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          habitat: null,
          is_legendary: true,
          flavor_text_entries: [],
        }),
      } as Response);

      await expect(
        client.fetchPokemonSpecies({
          speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
        }),
      ).resolves.toEqual({
        description: null,
        habitat: null,
        isLegendary: true,
      });
    });

    it('maps a species 429 response to PokeApiRateLimitedError', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 429,
      } as Response);

      await expect(
        client.fetchPokemonSpecies({
          speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
        }),
      ).rejects.toBeInstanceOf(PokeApiRateLimitedError);
    });

    it('maps a missing species resource to PokeApiUnavailableError', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 404,
      } as Response);

      await expect(
        client.fetchPokemonSpecies({
          speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
        }),
      ).rejects.toBeInstanceOf(PokeApiUnavailableError);
    });

    it('maps an unexpected species response status to PokeApiUnavailableError', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 500,
      } as Response);

      await expect(
        client.fetchPokemonSpecies({
          speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
        }),
      ).rejects.toBeInstanceOf(PokeApiUnavailableError);
    });

    it('maps a species fetch failure to PokeApiUnavailableError', async () => {
      fetchMock.mockRejectedValueOnce(new Error('socket hang up'));

      await expect(
        client.fetchPokemonSpecies({
          speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
        }),
      ).rejects.toBeInstanceOf(PokeApiUnavailableError);
    });

    it('rejects when speciesUrl is an empty string', async () => {
      await expect(client.fetchPokemonSpecies({ speciesUrl: '' })).rejects.toThrow(
        'Species URL must be a non-empty string when provided',
      );

      expect(rateLimitControl.reserve).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects when speciesUrl contains only whitespace', async () => {
      await expect(client.fetchPokemonSpecies({ speciesUrl: '   ' })).rejects.toThrow(
        'Species URL must be a non-empty string when provided',
      );

      expect(rateLimitControl.reserve).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
