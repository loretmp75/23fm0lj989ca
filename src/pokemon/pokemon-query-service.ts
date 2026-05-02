import { PokemonCache } from '../cache/pokemon-cache';
import { PokeApiClient } from './poke-api-client';
import { TranslationStatus } from '../translation/translation-status';
import { TranslationService } from '../translation/translation-service';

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
  constructor(
    private readonly pokemonCache: PokemonCache,
    private readonly pokeApiClient: PokeApiClient,
    private readonly translationService: TranslationService,
  ) {}

  async getPokemon(_name: string): Promise<BasicPokemonView> {
    throw new Error('Not implemented yet');
  }

  async getTranslatedPokemon(_name: string): Promise<TranslatedPokemonView> {
    throw new Error('Not implemented yet');
  }
}
