export class RateLimitExceededError extends Error {
  readonly provider: string;

  constructor(provider: string) {
    super(`Rate limit exceeded for provider "${provider}"`);
    this.name = 'RateLimitExceededError';
    this.provider = provider;
  }
}
