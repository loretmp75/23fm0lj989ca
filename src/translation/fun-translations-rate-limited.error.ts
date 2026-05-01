export class FunTranslationsRateLimitedError extends Error {
  constructor() {
    super('FunTranslations rate limit exceeded');
    this.name = 'FunTranslationsRateLimitedError';
  }
}
