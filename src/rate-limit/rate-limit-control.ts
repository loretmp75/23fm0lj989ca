export type RateLimitProviderName = string;

export type RateLimitReservation = {
  provider: RateLimitProviderName;
};

export type RateLimitCooldownRegistration = {
  provider: RateLimitProviderName;
  retryAfterSeconds: number;
};

// Coordinates outbound request reservations so provider-specific limits
// are enforced before calling third-party APIs.
export interface RateLimitControl {
  /**
   * Reserves outbound capacity for a configured provider.
   *
   * `provider` must be a non-empty string no longer than 100 characters and
   * must match a configured provider policy.
   */
  reserve(reservation: RateLimitReservation): Promise<void>;

  /**
   * Registers a provider-imposed cooldown after an upstream throttling signal.
   *
   * `provider` must be a non-empty string no longer than 100 characters and
   * must match a configured provider policy. `retryAfterSeconds` must be a
   * positive integer.
   */
  registerCooldown(cooldown: RateLimitCooldownRegistration): Promise<void>;
}
