import { RateLimitExceededError } from './rate-limit-exceeded.error';
import {
  RateLimitControl,
  RateLimitCooldownRegistration,
  RateLimitProviderName,
  RateLimitReservation,
} from './rate-limit-control';

// Provider policies define how many reservations can be granted inside a time window.
// In this implementation, `windowMs` is evaluated as a rolling window over past reservations.
// The `RateLimitControl` interface stays agnostic about that strategy, so a different
// implementation could enforce the same contract with a different algorithm or backing store.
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
  private readonly providers: Record<RateLimitProviderName, ProviderPolicy>;
  private readonly reservationsByProvider = new Map<RateLimitProviderName, number[]>();
  private readonly now: () => number;

  /**
   * Creates an in-memory rate limit control with fixed provider policies.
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
    const policy = this.providers[reservation.provider];

    if (!policy) {
      throw new Error(
        `Rate limit policy not configured for provider "${reservation.provider}"`,
      );
    }

    const currentTime = this.now();
    const windowStart = currentTime - policy.windowMs;
    const reservations = this.reservationsByProvider.get(reservation.provider) ?? [];
    const reservationsInWindow = reservations.filter(
      (reservedAt) => reservedAt > windowStart,
    );

    if (reservationsInWindow.length >= policy.limit) {
      throw new RateLimitExceededError(reservation.provider);
    }

    reservationsInWindow.push(currentTime);
    this.reservationsByProvider.set(reservation.provider, reservationsInWindow);
  }

  async registerCooldown(_cooldown: RateLimitCooldownRegistration): Promise<void> {
    throw new Error('Not implemented yet');
  }
}
