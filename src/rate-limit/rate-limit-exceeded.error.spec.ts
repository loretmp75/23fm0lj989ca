import { describe, expect, it } from '@jest/globals';
import { RateLimitExceededError } from './rate-limit-exceeded.error';
import { RateLimitedProvider } from './rate-limited-provider';

describe('RateLimitExceededError', () => {
  it('exposes the provider and includes it in the error message', () => {
    const error = new RateLimitExceededError(RateLimitedProvider.PokeApi);

    expect(error.name).toBe('RateLimitExceededError');
    expect(error.provider).toBe(RateLimitedProvider.PokeApi);
    expect(error.message).toBe(
      'Rate limit exceeded for provider "pokeapi"',
    );
  });
});
