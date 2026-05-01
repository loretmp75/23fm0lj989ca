export class FunTranslationsUnavailableError extends Error {
  constructor() {
    super('FunTranslations is temporarily unavailable');
    this.name = 'FunTranslationsUnavailableError';
  }
}
