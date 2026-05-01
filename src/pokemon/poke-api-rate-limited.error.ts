export class PokeApiRateLimitedError extends Error {
  constructor() {
    super('PokeAPI rate limit exceeded');
    this.name = 'PokeApiRateLimitedError';
  }
}
