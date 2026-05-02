import { Logger } from '@nestjs/common';
import { RateLimitExceededError } from './rate-limit-exceeded.error';
import {
  RateLimitControl,
  RateLimitCooldownRegistration,
  RateLimitProviderName,
  RateLimitReservation,
} from './rate-limit-control';

// Provider policies define how many reservations can be granted inside a time window.
// In this implementation, each reservation represents one real outbound call.
// `windowMs` is evaluated as a rolling window over past reservations. The
// `RateLimitControl` interface stays agnostic about that strategy, so a different
// implementation could enforce the same contract with a different algorithm or backing store.
// TODO: If future flows need multi-step reservations with partial refund semantics,
// introduce an explicit reservation token instead of overloading this simple contract.
type ProviderPolicy = {
  limit: number;
  windowMs: number;
};

type SimpleRateLimitControlOptions = {
  providers: Record<RateLimitProviderName, ProviderPolicy>;
  // Override the clock when deterministic time control is needed, for example in tests.
  now?: () => number;
};

export class SimpleRateLimitControl implements RateLimitControl {
  private static readonly maxProviderLength = 100;
  private readonly logger = new Logger(SimpleRateLimitControl.name);
  private readonly providers: Record<RateLimitProviderName, ProviderPolicy>;
  private readonly reservationsByProvider = new Map<RateLimitProviderName, number[]>();
  private readonly cooldownsByProvider = new Map<RateLimitProviderName, number>();
  private readonly now: () => number;

  /**
   * Creates an in-memory rate limit control with fixed provider policies.
   * Each successful `reserve` call grants capacity for a single outbound request.
   *
   * @example
   * const control = new SimpleRateLimitControl({
   *   providers: {
   *     pokeapi: { limit: 60, windowMs: 60_000 },
   *     funtranslations: { limit: 5, windowMs: 60_000 },
   *   },
   * });
   */
  constructor(options: SimpleRateLimitControlOptions) {
    this.providers = options.providers;
    this.now = options.now ?? Date.now;
  }

  async reserve(reservation: RateLimitReservation): Promise<void> {
    this.assertProviderName(reservation.provider);

    const policy = this.providers[reservation.provider];

    if (!policy) {
      throw new Error(
        `Rate limit policy not configured for provider "${reservation.provider}"`,
      );
    }

    const currentTime = this.now();
    const cooldownUntil = this.cooldownsByProvider.get(reservation.provider);

    if (cooldownUntil && currentTime < cooldownUntil) {
      this.logger.warn({
        event: 'rate_limit.reserve.rejected_by_cooldown',
        operation: 'reserve',
        provider: reservation.provider,
        outcome: 'rate_limited',
        cooldownUntil,
        errorType: RateLimitExceededError.name,
      });

      throw new RateLimitExceededError(reservation.provider);
    }

    if (cooldownUntil && currentTime >= cooldownUntil) {
      this.cooldownsByProvider.delete(reservation.provider);
    }

    const windowStart = currentTime - policy.windowMs;
    const reservations = this.reservationsByProvider.get(reservation.provider) ?? [];
    const reservationsInWindow = reservations.filter(
      (reservedAt) => reservedAt > windowStart,
    );

    if (reservationsInWindow.length >= policy.limit) {
      this.logger.warn({
        event: 'rate_limit.reserve.rejected_by_window',
        operation: 'reserve',
        provider: reservation.provider,
        outcome: 'rate_limited',
        limit: policy.limit,
        windowMs: policy.windowMs,
        reservationsInWindow: reservationsInWindow.length,
        errorType: RateLimitExceededError.name,
      });

      throw new RateLimitExceededError(reservation.provider);
    }

    reservationsInWindow.push(currentTime);
    this.reservationsByProvider.set(reservation.provider, reservationsInWindow);

    this.logger.debug({
      event: 'rate_limit.reserve.granted',
      operation: 'reserve',
      provider: reservation.provider,
      limit: policy.limit,
      windowMs: policy.windowMs,
      reservationsInWindow: reservationsInWindow.length,
    });
  }

  async registerCooldown(cooldown: RateLimitCooldownRegistration): Promise<void> {
    this.assertProviderName(cooldown.provider);

    if (!Number.isInteger(cooldown.retryAfterSeconds) || cooldown.retryAfterSeconds <= 0) {
      throw new Error('retryAfterSeconds must be a positive integer');
    }

    const policy = this.providers[cooldown.provider];

    if (!policy) {
      throw new Error(
        `Rate limit policy not configured for provider "${cooldown.provider}"`,
      );
    }

    const cooldownUntil = this.now() + cooldown.retryAfterSeconds * 1_000;

    this.cooldownsByProvider.set(cooldown.provider, cooldownUntil);

    this.logger.debug({
      event: 'rate_limit.cooldown.registered',
      operation: 'registerCooldown',
      provider: cooldown.provider,
      retryAfterSeconds: cooldown.retryAfterSeconds,
      cooldownUntil,
    });
  }

  private assertProviderName(provider: string): void {
    if (
      typeof provider !== 'string' ||
      provider.trim().length === 0 ||
      provider.length > SimpleRateLimitControl.maxProviderLength
    ) {
      throw new Error('Provider must be a non-empty string up to 100 characters long');
    }
  }
}
