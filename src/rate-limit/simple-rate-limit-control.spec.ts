import { describe, expect, it } from '@jest/globals';
import { RateLimitExceededError } from './rate-limit-exceeded.error';
import { RateLimitControl } from './rate-limit-control';
import { SimpleRateLimitControl } from './simple-rate-limit-control';

describe('SimpleRateLimitControl', () => {
  let control: RateLimitControl;

  describe('reserve', () => {
    it('resolves when capacity is available for the provider', async () => {
      control = new SimpleRateLimitControl({
        providers: {
          pokeapi: {
            limit: 2,
            windowMs: 60_000,
          },
        },
        now: () => 1_000,
      });

      await expect(control.reserve({ provider: 'pokeapi' })).resolves.toBeUndefined();

      await expect(control.reserve({ provider: 'pokeapi' })).resolves.toBeUndefined();
    });

    it('rejects with RateLimitExceededError when the rolling window is exhausted', async () => {
      control = new SimpleRateLimitControl({
        providers: {
          pokeapi: {
            limit: 1,
            windowMs: 60_000,
          },
        },
        now: () => 1_000,
      });

      await control.reserve({ provider: 'pokeapi' });

      await expect(control.reserve({ provider: 'pokeapi' })).rejects.toBeInstanceOf(
        RateLimitExceededError,
      );
    });

    it('keeps provider budgets isolated from each other', async () => {
      control = new SimpleRateLimitControl({
        providers: {
          pokeapi: {
            limit: 1,
            windowMs: 60_000,
          },
          funtranslations: {
            limit: 1,
            windowMs: 60_000,
          },
        },
        now: () => 1_000,
      });

      await control.reserve({ provider: 'pokeapi' });

      await expect(control.reserve({ provider: 'funtranslations' })).resolves.toBeUndefined();
    });

    it('restores capacity once reservations fall outside the rolling window', async () => {
      let now = 1_000;

      control = new SimpleRateLimitControl({
        providers: {
          pokeapi: {
            limit: 1,
            windowMs: 10_000,
          },
        },
        now: () => now,
      });

      await control.reserve({ provider: 'pokeapi' });

      now = 10_999;

      await expect(control.reserve({ provider: 'pokeapi' })).rejects.toBeInstanceOf(
        RateLimitExceededError,
      );

      now = 11_001;

      await expect(control.reserve({ provider: 'pokeapi' })).resolves.toBeUndefined();
    });

    it('counts only reservations performed inside the current rolling window', async () => {
      let now = 1_000;

      control = new SimpleRateLimitControl({
        providers: {
          pokeapi: {
            limit: 2,
            windowMs: 10_000,
          },
        },
        now: () => now,
      });

      await control.reserve({ provider: 'pokeapi' });

      now = 6_000;

      await control.reserve({ provider: 'pokeapi' });

      now = 11_001;

      await expect(control.reserve({ provider: 'pokeapi' })).resolves.toBeUndefined();
    });

    it('uses Date.now when no custom clock is provided', async () => {
      control = new SimpleRateLimitControl({
        providers: {
          pokeapi: {
            limit: 1,
            windowMs: 60_000,
          },
        },
      });

      await expect(control.reserve({ provider: 'pokeapi' })).resolves.toBeUndefined();

      await expect(control.reserve({ provider: 'pokeapi' })).rejects.toBeInstanceOf(
        RateLimitExceededError,
      );
    });

    it('rejects when the provider is not configured', async () => {
      control = new SimpleRateLimitControl({
        providers: {
          pokeapi: {
            limit: 2,
            windowMs: 60_000,
          },
        },
        now: () => 1_000,
      });

      await expect(control.reserve({ provider: 'funtranslations' })).rejects.toThrow(
        'Rate limit policy not configured for provider "funtranslations"',
      );
    });

    it('never grants more reservations than the configured limit under concurrent calls', async () => {
      control = new SimpleRateLimitControl({
        providers: {
          pokeapi: {
            limit: 2,
            windowMs: 60_000,
          },
        },
        now: () => 1_000,
      });

      const attempts = await Promise.allSettled([
        control.reserve({ provider: 'pokeapi' }),
        control.reserve({ provider: 'pokeapi' }),
        control.reserve({ provider: 'pokeapi' }),
      ]);

      expect(attempts.filter((attempt) => attempt.status === 'fulfilled')).toHaveLength(2);
      expect(attempts.filter((attempt) => attempt.status === 'rejected')).toHaveLength(1);

      const rejection = attempts.find(
        (attempt): attempt is PromiseRejectedResult => attempt.status === 'rejected',
      );

      expect(rejection?.reason).toBeInstanceOf(RateLimitExceededError);
    });

    it('rejects when provider is blank', async () => {
      control = new SimpleRateLimitControl({
        providers: {
          pokeapi: {
            limit: 1,
            windowMs: 60_000,
          },
        },
        now: () => 1_000,
      });

      await expect(control.reserve({ provider: '' })).rejects.toThrow(
        'Provider must be a non-empty string up to 100 characters long',
      );
    });

    it('rejects when provider exceeds 100 characters', async () => {
      control = new SimpleRateLimitControl({
        providers: {
          pokeapi: {
            limit: 1,
            windowMs: 60_000,
          },
        },
        now: () => 1_000,
      });

      await expect(control.reserve({ provider: 'p'.repeat(101) })).rejects.toThrow(
        'Provider must be a non-empty string up to 100 characters long',
      );
    });
  });

  describe('registerCooldown', () => {
    it('rejects reserve calls while a provider cooldown is active', async () => {
      let now = 1_000;

      control = new SimpleRateLimitControl({
        providers: {
          funtranslations: {
            limit: 5,
            windowMs: 60_000,
          },
        },
        now: () => now,
      });

      await control.registerCooldown({
        provider: 'funtranslations',
        retryAfterSeconds: 30,
      });

      await expect(control.reserve({ provider: 'funtranslations' })).rejects.toBeInstanceOf(
        RateLimitExceededError,
      );

      now = 31_001;

      await expect(control.reserve({ provider: 'funtranslations' })).resolves.toBeUndefined();
    });

    it('keeps provider cooldowns isolated from other providers', async () => {
      control = new SimpleRateLimitControl({
        providers: {
          funtranslations: {
            limit: 5,
            windowMs: 60_000,
          },
          pokeapi: {
            limit: 5,
            windowMs: 60_000,
          },
        },
        now: () => 1_000,
      });

      await control.registerCooldown({
        provider: 'funtranslations',
        retryAfterSeconds: 30,
      });

      await expect(control.reserve({ provider: 'pokeapi' })).resolves.toBeUndefined();
    });

    it('rejects when cooldown provider is not configured', async () => {
      control = new SimpleRateLimitControl({
        providers: {
          pokeapi: {
            limit: 5,
            windowMs: 60_000,
          },
        },
        now: () => 1_000,
      });

      await expect(
        control.registerCooldown({
          provider: 'funtranslations',
          retryAfterSeconds: 30,
        }),
      ).rejects.toThrow('Rate limit policy not configured for provider "funtranslations"');
    });

    it('rejects when cooldown provider is blank', async () => {
      control = new SimpleRateLimitControl({
        providers: {
          pokeapi: {
            limit: 5,
            windowMs: 60_000,
          },
        },
        now: () => 1_000,
      });

      await expect(
        control.registerCooldown({
          provider: '',
          retryAfterSeconds: 30,
        }),
      ).rejects.toThrow('Provider must be a non-empty string up to 100 characters long');
    });

    it('rejects when retryAfterSeconds is not a positive integer', async () => {
      control = new SimpleRateLimitControl({
        providers: {
          funtranslations: {
            limit: 5,
            windowMs: 60_000,
          },
        },
        now: () => 1_000,
      });

      await expect(
        control.registerCooldown({
          provider: 'funtranslations',
          retryAfterSeconds: 0,
        }),
      ).rejects.toThrow('retryAfterSeconds must be a positive integer');

      await expect(
        control.registerCooldown({
          provider: 'funtranslations',
          retryAfterSeconds: 2.5,
        }),
      ).rejects.toThrow('retryAfterSeconds must be a positive integer');
    });
  });
});
