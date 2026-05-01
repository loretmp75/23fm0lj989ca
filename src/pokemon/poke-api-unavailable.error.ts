export class PokeApiUnavailableError extends Error {
  constructor() {
    super('PokeAPI is temporarily unavailable');
    this.name = 'PokeApiUnavailableError';
  }
}
