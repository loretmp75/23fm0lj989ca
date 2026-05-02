import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { configureOpenApi } from '../src/openapi';
import { PokeApiClient } from '../src/pokemon/poke-api-client';
import { PokeApiPokemonNotFoundError } from '../src/pokemon/poke-api-pokemon-not-found.error';
import { PokeApiPokemonSpeciesResult } from '../src/pokemon/poke-api-client';
import { PokeApiPokemonLookupResult } from '../src/pokemon/poke-api-client';
import { PokeApiRateLimitedError } from '../src/pokemon/poke-api-rate-limited.error';
import { PokeApiUnavailableError } from '../src/pokemon/poke-api-unavailable.error';
import { PokemonQueryService } from '../src/pokemon/pokemon-query-service';
import { RateLimitExceededError } from '../src/rate-limit/rate-limit-exceeded.error';
import { RateLimitedProvider } from '../src/rate-limit/rate-limited-provider';
import { FunTranslationsClient } from '../src/translation/fun-translations-client';
import { FunTranslationsRateLimitedError } from '../src/translation/fun-translations-rate-limited.error';
import { FunTranslationsUnavailableError } from '../src/translation/fun-translations-unavailable.error';
import { TranslationStatus } from '../src/translation/translation-status';
import { TranslatorType } from '../src/translation/translator-type';

describe('Pokemon HTTP API (e2e)', () => {
  let app: INestApplication;
  let pokeApiClient: PokeApiClient;
  let funTranslationsClient: FunTranslationsClient;
  let pokemonQueryService: PokemonQueryService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureOpenApi(app);
    await app.init();

    pokeApiClient = moduleRef.get(PokeApiClient);
    funTranslationsClient = moduleRef.get(FunTranslationsClient);
    pokemonQueryService = moduleRef.get(PokemonQueryService);
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('GET /pokemon/:name', () => {
    it.each(['mewtwo', '150', 'test_mon', 'test-mon'])(
      'returns 200 and the minimum basic pokemon payload for a valid pokemon identifier: %s',
      async (name) => {
        jest
          .spyOn(pokeApiClient, 'lookupPokemon')
          .mockResolvedValue(createPokemonLookupResult({ name }));
        jest
          .spyOn(pokeApiClient, 'fetchPokemonSpecies')
          .mockResolvedValue(createPokemonSpeciesResult());

        await request(app.getHttpServer())
          .get(`/pokemon/${name}`)
          .expect(200)
          .expect({
            name,
            description: 'Original description',
            habitat: 'rare',
            isLegendary: true,
          });

        expect(pokeApiClient.lookupPokemon).toHaveBeenCalledWith({
          name,
        });
        expect(pokeApiClient.fetchPokemonSpecies).toHaveBeenCalledWith({
          speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
        });
      },
    );

    it.each([
      '/pokemon/mew%20two',
      '/pokemon/mr%20mine',
      '/pokemon/mr.mime',
      `/pokemon/${'a'.repeat(101)}`,
    ])(
      'returns 400 for an invalid pokemon identifier without calling PokeAPI: %s',
      async (path) => {
        const lookupPokemonSpy = jest.spyOn(pokeApiClient, 'lookupPokemon');

        await request(app.getHttpServer()).get(path).expect(400);

        expect(lookupPokemonSpy).not.toHaveBeenCalled();
      },
    );

    it('returns 400 without calling the pokemon query service for an invalid identifier', async () => {
      const getPokemonSpy = jest.spyOn(pokemonQueryService, 'getPokemon');

      await request(app.getHttpServer()).get('/pokemon/mr%20mine').expect(400);

      expect(getPokemonSpy).not.toHaveBeenCalled();
    });

    it('returns 404 when the pokemon is unknown', async () => {
      jest
        .spyOn(pokeApiClient, 'lookupPokemon')
        .mockRejectedValue(new PokeApiPokemonNotFoundError());

      await request(app.getHttpServer()).get('/pokemon/missingno').expect(404);
    });

    it.each([
      new PokeApiRateLimitedError(),
      new RateLimitExceededError(RateLimitedProvider.PokeApi),
    ])('returns 429 when the upstream provider is throttling', async (error) => {
      jest.spyOn(pokeApiClient, 'lookupPokemon').mockRejectedValue(error);

      await request(app.getHttpServer()).get('/pokemon/mewtwo').expect(429);
    });

    it.each([
      {
        arrange: () =>
          jest
            .spyOn(pokeApiClient, 'lookupPokemon')
            .mockRejectedValue(new PokeApiUnavailableError()),
      },
      {
        arrange: () => {
          jest
            .spyOn(pokeApiClient, 'lookupPokemon')
            .mockResolvedValue(createPokemonLookupResult());
          jest
            .spyOn(pokeApiClient, 'fetchPokemonSpecies')
            .mockRejectedValue(new PokeApiUnavailableError());
        },
      },
    ])(
      'returns 503 when the upstream provider is temporarily unavailable',
      async ({ arrange }) => {
        arrange();

        await request(app.getHttpServer()).get('/pokemon/mewtwo').expect(503);
      },
    );

    it('documents GET /pokemon/{name} in OpenAPI with the expected summary and status codes', async () => {
      const response = await request(app.getHttpServer())
        .get('/docs-json')
        .expect(200);

      expect(response.body.paths['/pokemon/{name}'].get).toEqual(
        expect.objectContaining({
          summary: 'Returns the basic information for a Pokemon',
          responses: expect.objectContaining({
            '200': expect.any(Object),
            '400': expect.any(Object),
            '404': expect.any(Object),
            '429': expect.any(Object),
            '503': expect.any(Object),
          }),
          parameters: expect.arrayContaining([
            expect.objectContaining({
              in: 'path',
              name: 'name',
            }),
          ]),
        }),
      );
    });

    it('documents the GET /pokemon/{name} 200 response schema in OpenAPI', async () => {
      const response = await request(app.getHttpServer())
        .get('/docs-json')
        .expect(200);

      expect(
        response.body.paths['/pokemon/{name}'].get.responses['200'].content[
          'application/json'
        ].schema,
      ).toEqual({
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string', nullable: true },
          habitat: { type: 'string', nullable: true },
          isLegendary: { type: 'boolean' },
        },
        required: ['name', 'description', 'habitat', 'isLegendary'],
      });
    });
  });

  describe('GET /pokemon/translated/:name', () => {
    it('returns 200 and the translated pokemon payload for a valid pokemon name', async () => {
      jest
        .spyOn(pokeApiClient, 'lookupPokemon')
        .mockResolvedValue(createPokemonLookupResult());
      jest
        .spyOn(pokeApiClient, 'fetchPokemonSpecies')
        .mockResolvedValue(createPokemonSpeciesResult());
      jest.spyOn(funTranslationsClient, 'translate').mockResolvedValue({
        translatedText: 'Translated description',
      });

      await request(app.getHttpServer())
        .get('/pokemon/translated/mewtwo')
        .expect(200)
        .expect({
          name: 'mewtwo',
          description: 'Translated description',
          habitat: 'rare',
          isLegendary: true,
          translationStatus: TranslationStatus.Translated,
        });

      expect(funTranslationsClient.translate).toHaveBeenCalledWith({
        text: 'Original description',
        translator: TranslatorType.Yoda,
      });
    });

    it.each([
      '/pokemon/translated/mew%20two',
      `/pokemon/translated/${'a'.repeat(101)}`,
    ])(
      'returns 400 for an invalid pokemon identifier without calling PokeAPI: %s',
      async (path) => {
        const lookupPokemonSpy = jest.spyOn(pokeApiClient, 'lookupPokemon');

        await request(app.getHttpServer()).get(path).expect(400);

        expect(lookupPokemonSpy).not.toHaveBeenCalled();
      },
    );

    it('returns 400 for /pokemon/translated without treating translated as the basic endpoint name', async () => {
      const basicEndpointSpy = jest.spyOn(pokemonQueryService, 'getPokemon');
      const translatedEndpointSpy = jest.spyOn(
        pokemonQueryService,
        'getTranslatedPokemon',
      );

      await request(app.getHttpServer()).get('/pokemon/translated').expect(400);

      expect(basicEndpointSpy).not.toHaveBeenCalled();
      expect(translatedEndpointSpy).not.toHaveBeenCalled();
    });

    it('returns 404 when the translated endpoint receives an unknown pokemon', async () => {
      jest
        .spyOn(pokeApiClient, 'lookupPokemon')
        .mockRejectedValue(new PokeApiPokemonNotFoundError());

      await request(app.getHttpServer())
        .get('/pokemon/translated/missingno')
        .expect(404);
    });

    it.each([
      new PokeApiRateLimitedError(),
      new RateLimitExceededError(RateLimitedProvider.PokeApi),
    ])('returns 429 when the translated endpoint is throttled upstream', async (error) => {
      jest.spyOn(pokeApiClient, 'lookupPokemon').mockRejectedValue(error);

      await request(app.getHttpServer())
        .get('/pokemon/translated/mewtwo')
        .expect(429);
    });

    it.each([
      new PokeApiRateLimitedError(),
      new RateLimitExceededError(RateLimitedProvider.PokeApi),
    ])(
      'returns 429 when fetchPokemonSpecies is rate-limited on the translated endpoint',
      async (error) => {
        jest
          .spyOn(pokeApiClient, 'lookupPokemon')
          .mockResolvedValue(createPokemonLookupResult());
        jest.spyOn(pokeApiClient, 'fetchPokemonSpecies').mockRejectedValue(error);

        await request(app.getHttpServer())
          .get('/pokemon/translated/mewtwo')
          .expect(429);
      },
    );

    it('returns 503 when the translated endpoint hits a temporary upstream failure', async () => {
      jest
        .spyOn(pokeApiClient, 'lookupPokemon')
        .mockRejectedValue(new PokeApiUnavailableError());

      await request(app.getHttpServer())
        .get('/pokemon/translated/mewtwo')
        .expect(503);
    });

    it('returns 503 when fetchPokemonSpecies fails temporarily on the translated endpoint', async () => {
      jest
        .spyOn(pokeApiClient, 'lookupPokemon')
        .mockResolvedValue(createPokemonLookupResult());
      jest
        .spyOn(pokeApiClient, 'fetchPokemonSpecies')
        .mockRejectedValue(new PokeApiUnavailableError());

      await request(app.getHttpServer())
        .get('/pokemon/translated/mewtwo')
        .expect(503);
    });

    it.each([
      new FunTranslationsRateLimitedError(),
      new FunTranslationsUnavailableError(),
      new RateLimitExceededError(RateLimitedProvider.FunTranslations),
    ])(
      'returns 200 with the original description when translation is temporarily unavailable',
      async (error) => {
        jest
          .spyOn(pokeApiClient, 'lookupPokemon')
          .mockResolvedValue(createPokemonLookupResult());
        jest
          .spyOn(pokeApiClient, 'fetchPokemonSpecies')
          .mockResolvedValue(createPokemonSpeciesResult());
        jest.spyOn(funTranslationsClient, 'translate').mockRejectedValue(error);

        await request(app.getHttpServer())
          .get('/pokemon/translated/mewtwo')
          .expect(200)
          .expect({
            name: 'mewtwo',
            description: 'Original description',
            habitat: 'rare',
            isLegendary: true,
            translationStatus: TranslationStatus.TemporarilyUnavailable,
          });
      },
    );

    it('returns 200 with description null and DescriptionMissing when no English description is available', async () => {
      jest
        .spyOn(pokeApiClient, 'lookupPokemon')
        .mockResolvedValue(createPokemonLookupResult());
      jest
        .spyOn(pokeApiClient, 'fetchPokemonSpecies')
        .mockResolvedValue(
          createPokemonSpeciesResult({
            description: null,
          }),
        );
      const translateSpy = jest.spyOn(funTranslationsClient, 'translate');

      await request(app.getHttpServer())
        .get('/pokemon/translated/mewtwo')
        .expect(200)
        .expect({
          name: 'mewtwo',
          description: null,
          habitat: 'rare',
          isLegendary: true,
          translationStatus: TranslationStatus.DescriptionMissing,
        });

      expect(translateSpy).not.toHaveBeenCalled();
    });

    it('documents GET /pokemon/translated/{name} in OpenAPI with the expected summary and status codes', async () => {
      const response = await request(app.getHttpServer())
        .get('/docs-json')
        .expect(200);

      expect(response.body.paths['/pokemon/translated/{name}'].get).toEqual(
        expect.objectContaining({
          summary: 'Returns the translated information for a Pokemon',
          responses: expect.objectContaining({
            '200': expect.any(Object),
            '400': expect.any(Object),
            '404': expect.any(Object),
            '429': expect.any(Object),
            '503': expect.any(Object),
          }),
          parameters: expect.arrayContaining([
            expect.objectContaining({
              in: 'path',
              name: 'name',
            }),
          ]),
        }),
      );
    });

    it('documents the GET /pokemon/translated/{name} 200 response schema in OpenAPI', async () => {
      const response = await request(app.getHttpServer())
        .get('/docs-json')
        .expect(200);

      expect(
        response.body.paths['/pokemon/translated/{name}'].get.responses['200']
          .content['application/json'].schema,
      ).toEqual({
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string', nullable: true },
          habitat: { type: 'string', nullable: true },
          isLegendary: { type: 'boolean' },
          translationStatus: {
            type: 'string',
            enum: Object.values(TranslationStatus),
          },
        },
        required: [
          'name',
          'description',
          'habitat',
          'isLegendary',
          'translationStatus',
        ],
      });
    });
  });
});

function createPokemonLookupResult(
  overrides: Partial<PokeApiPokemonLookupResult> = {},
): PokeApiPokemonLookupResult {
  return {
    name: 'mewtwo',
    speciesUrl: 'https://pokeapi.co/api/v2/pokemon-species/150/',
    ...overrides,
  };
}

function createPokemonSpeciesResult(
  overrides: Partial<PokeApiPokemonSpeciesResult> = {},
): PokeApiPokemonSpeciesResult {
  return {
    description: 'Original description',
    habitat: 'rare',
    isLegendary: true,
    ...overrides,
  };
}
