export class RateLimitExceededError extends Error {
  constructor(provider: string) {
    super(`Rate limit exceeded for provider "${provider}"`);
    this.name = 'RateLimitExceededError';
  }
}
