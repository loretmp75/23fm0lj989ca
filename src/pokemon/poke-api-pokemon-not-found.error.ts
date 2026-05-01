export class PokeApiPokemonNotFoundError extends Error {
  constructor() {
    super('Pokemon not found on PokeAPI');
    this.name = 'PokeApiPokemonNotFoundError';
  }
}
