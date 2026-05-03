import { Logger } from '@nestjs/common';
import { PokemonCache } from '../cache/pokemon-cache';
import { PokeApiClient } from './poke-api-client';
import { TranslationStatus } from '../translation/translation-status';
import { TranslationService } from '../translation/translation-service';
import { InFlightRequestCoordinator } from './in-flight-request-coordinator';
import {
  PokemonCacheEntry,
  PokemonTranslationCacheState,
} from '../cache/pokemon-cache';

export type BasicPokemonView = {
  name: string;
  description: string | null;
  habitat: string | null;
  isLegendary: boolean;
};

export type TranslatedPokemonView = BasicPokemonView & {
  translationStatus: TranslationStatus;
};

export class PokemonQueryService {
  private readonly logger = new Logger(PokemonQueryService.name);

  constructor(
    private readonly pokemonCache: PokemonCache,
    private readonly pokeApiClient: PokeApiClient,
    private readonly translationService: TranslationService,
    private readonly inFlightRequestCoordinator: InFlightRequestCoordinator,
  ) {}

  async getPokemon(name: string): Promise<BasicPokemonView> {
    const cacheKey = this.getCacheKey(name);
    const cachedEntry = await this.pokemonCache.get(cacheKey);

    if (this.hasCompleteBaseData(cachedEntry)) {
      this.logger.debug({
        event: 'pokemon_query.basic.cache_hit',
        operation: 'getPokemon',
        pokemonName: name,
        outcome: 'served_from_cache',
      });

      return this.toBasicPokemonView(cachedEntry);
    }

    if (cachedEntry?.speciesUrl) {
      this.logger.debug({
        event: 'pokemon_query.basic.partial_cache_hit',
        operation: 'getPokemon',
        pokemonName: name,
        outcome: 'hydrate_species_only',
      });

      return this.inFlightRequestCoordinator.run({
        key: this.getBaseCoordinationKey(name),
        operation: () => this.hydrateFromSpecies(name, cacheKey, cachedEntry),
      });
    }

    this.logger.debug({
      event: 'pokemon_query.basic.cache_miss',
      operation: 'getPokemon',
      pokemonName: name,
      outcome: 'lookup_and_hydrate',
    });

    return this.inFlightRequestCoordinator.run({
      key: this.getBaseCoordinationKey(name),
      operation: async () => {
        const lookup = await this.pokeApiClient.lookupPokemon({ name });
        const partialEntry: PokemonCacheEntry = {
          name: lookup.name,
          speciesUrl: lookup.speciesUrl,
          habitat: null,
          isLegendary: null,
          originalDescription: null,
          translatedDescription: null,
        };

        await this.pokemonCache.set(cacheKey, partialEntry);

        return this.hydrateFromSpecies(name, cacheKey, partialEntry);
      },
    });
  }

  async getTranslatedPokemon(name: string): Promise<TranslatedPokemonView> {
    const cacheKey = this.getCacheKey(name);
    const cachedEntry = await this.pokemonCache.get(cacheKey);

    if (
      this.hasCompleteBaseData(cachedEntry) &&
      cachedEntry.translatedDescription?.status ===
        PokemonTranslationCacheState.Translated
    ) {
      this.logger.debug({
        event: 'pokemon_query.translated.cache_hit',
        operation: 'getTranslatedPokemon',
        pokemonName: name,
        outcome: 'served_translated_from_cache',
      });

      return {
        ...this.toBasicPokemonView(cachedEntry),
        description: cachedEntry.translatedDescription.text,
        translationStatus: TranslationStatus.Translated,
      };
    }

    this.logger.debug({
      event: 'pokemon_query.translated.ensure_base',
      operation: 'getTranslatedPokemon',
      pokemonName: name,
      outcome: 'reuse_basic_flow',
    });

    await this.getPokemon(name);

    const hydratedEntry = await this.pokemonCache.get(cacheKey);

    if (!this.hasCompleteBaseData(hydratedEntry)) {
      throw new Error('Pokemon base data should be available after base hydration');
    }

    if (hydratedEntry.originalDescription === null) {
      this.logger.debug({
        event: 'pokemon_query.translated.description_missing',
        operation: 'getTranslatedPokemon',
        pokemonName: name,
        outcome: 'description_missing',
      });

      return {
        ...this.toBasicPokemonView(hydratedEntry),
        translationStatus: TranslationStatus.DescriptionMissing,
      };
    }

    const originalDescription = hydratedEntry.originalDescription;

    return this.inFlightRequestCoordinator.run({
      key: this.getTranslationCoordinationKey(name),
      operation: async () => {
        this.logger.debug({
          event: 'pokemon_query.translated.translate_attempt',
          operation: 'getTranslatedPokemon',
          pokemonName: name,
          outcome: 'translate',
        });

        const translation = await this.translationService.translateDescription({
          description: originalDescription,
          habitat: hydratedEntry.habitat,
          isLegendary: hydratedEntry.isLegendary,
        });

        const updatedEntry: PokemonCacheEntry = {
          ...hydratedEntry,
          translatedDescription: {
            status:
              translation.translationStatus === TranslationStatus.Translated
                ? PokemonTranslationCacheState.Translated
                : PokemonTranslationCacheState.TemporarilyUnavailable,
            text: translation.description,
          },
        };

        await this.pokemonCache.set(cacheKey, updatedEntry);

        if (
          translation.translationStatus ===
          TranslationStatus.TemporarilyUnavailable
        ) {
          this.logger.warn({
            event: 'pokemon_query.translated.fallback',
            operation: 'getTranslatedPokemon',
            pokemonName: name,
            outcome: 'temporarily_unavailable',
          });
        }

        return {
          ...this.toBasicPokemonView(updatedEntry),
          description: translation.description,
          translationStatus: translation.translationStatus,
        };
      },
    });
  }

  private async hydrateFromSpecies(
    name: string,
    cacheKey: string,
    entry: PokemonCacheEntry,
  ): Promise<BasicPokemonView> {
    const species = await this.pokeApiClient.fetchPokemonSpecies({
      speciesUrl: entry.speciesUrl as string,
    });

    const completedEntry: PokemonCacheEntry = {
      ...entry,
      habitat: species.habitat,
      isLegendary: species.isLegendary,
      originalDescription: species.description,
      translatedDescription:
        species.description === null
          ? null
          : {
              status: PokemonTranslationCacheState.NotRequested,
              text: null,
            },
    };

    await this.pokemonCache.set(cacheKey, completedEntry);

    this.logger.debug({
      event: 'pokemon_query.basic.cache_updated',
      operation: 'getPokemon',
      pokemonName: name,
      hasDescription: species.description !== null,
      outcome: 'base_data_cached',
    });

    return this.toBasicPokemonView(completedEntry);
  }

  private hasCompleteBaseData(
    entry: PokemonCacheEntry | null,
  ): entry is PokemonCacheEntry & { speciesUrl: string; isLegendary: boolean } {
    return entry !== null && entry.speciesUrl !== null && entry.isLegendary !== null;
  }

  private toBasicPokemonView(entry: PokemonCacheEntry): BasicPokemonView {
    if (entry.isLegendary === null) {
      throw new Error('Pokemon base data is incomplete');
    }

    return {
      name: entry.name,
      description: entry.originalDescription,
      habitat: entry.habitat,
      isLegendary: entry.isLegendary,
    };
  }

  private getCacheKey(name: string): string {
    return `pokemon:${name.toLowerCase()}`;
  }

  private getBaseCoordinationKey(name: string): string {
    return `${this.getCacheKey(name)}:base`;
  }

  private getTranslationCoordinationKey(name: string): string {
    return `${this.getCacheKey(name)}:translation`;
  }
}
