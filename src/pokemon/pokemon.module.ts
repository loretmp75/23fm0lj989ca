import { Module } from '@nestjs/common';

import {
  PokemonCache,
  PokemonCacheEntry,
} from '../cache/pokemon-cache';
import { SimplePokemonCacheService } from '../cache/simple-pokemon-cache-service';
import { RateLimitControl } from '../rate-limit/rate-limit-control';
import { RateLimitedProvider } from '../rate-limit/rate-limited-provider';
import { SimpleRateLimitControl } from '../rate-limit/simple-rate-limit-control';
import { FunTranslationsClient } from '../translation/fun-translations-client';
import { TranslationService } from '../translation/translation-service';
import { InFlightRequestCoordinator } from './in-flight-request-coordinator';
import { PokeApiClient } from './poke-api-client';
import { PokemonController } from './pokemon.controller';
import { PokemonQueryService } from './pokemon-query-service';

const POKEMON_CACHE = 'POKEMON_CACHE';
const RATE_LIMIT_CONTROL = 'RATE_LIMIT_CONTROL';

@Module({
  controllers: [PokemonController],
  providers: [
    {
      provide: POKEMON_CACHE,
      useFactory: (): PokemonCache =>
        new SimplePokemonCacheService<PokemonCacheEntry>({
          ttlSeconds: 60*60*24,
        }),
    },
    {
      provide: RATE_LIMIT_CONTROL,
      useFactory: (): RateLimitControl =>
        new SimpleRateLimitControl({
          providers: {
            [RateLimitedProvider.PokeApi]: {
              limit: 60,
              windowMs: 60_000,
            },
            [RateLimitedProvider.FunTranslations]: {
              limit: 5,
              windowMs: 60_000,
            },
          },
        }),
    },
    {
      provide: PokeApiClient,
      inject: [RATE_LIMIT_CONTROL],
      useFactory: (rateLimitControl: RateLimitControl) =>
        new PokeApiClient(rateLimitControl),
    },
    {
      provide: FunTranslationsClient,
      inject: [RATE_LIMIT_CONTROL],
      useFactory: (rateLimitControl: RateLimitControl) =>
        new FunTranslationsClient(rateLimitControl),
    },
    {
      provide: TranslationService,
      inject: [FunTranslationsClient],
      useFactory: (funTranslationsClient: FunTranslationsClient) =>
        new TranslationService(funTranslationsClient),
    },
    {
      provide: InFlightRequestCoordinator,
      useFactory: () => new InFlightRequestCoordinator(),
    },
    {
      provide: PokemonQueryService,
      inject: [
        POKEMON_CACHE,
        PokeApiClient,
        TranslationService,
        InFlightRequestCoordinator,
      ],
      useFactory: (
        pokemonCache: PokemonCache,
        pokeApiClient: PokeApiClient,
        translationService: TranslationService,
        inFlightRequestCoordinator: InFlightRequestCoordinator,
      ) =>
        new PokemonQueryService(
          pokemonCache,
          pokeApiClient,
          translationService,
          inFlightRequestCoordinator,
        ),
    },
  ],
})
export class PokemonModule {}
