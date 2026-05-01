import { RateLimitControl } from '../rate-limit/rate-limit-control';

type PokeApiClientOptions = {
  fetch?: typeof fetch;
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

export class PokeApiClient {
  constructor(
    private readonly rateLimitControl: RateLimitControl,
    private readonly options: PokeApiClientOptions = {},
  ) {
    void this.rateLimitControl;
    void this.options;
  }

  async fetchPokemon(_request: PokeApiPokemonRequest): Promise<PokeApiPokemonResult> {
    throw new Error('Not implemented yet');
  }
}
