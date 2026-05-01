export type RateLimitProviderName = string;

export type RateLimitReservation = {
  // A reservation represents one real outbound call to a provider.
  // Multi-call application flows must reserve separately before each call.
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
   * must match a configured provider policy. One reservation maps to one
   * outbound HTTP call. If an application flow needs multiple sequential
   * provider calls, it must reserve capacity again before each call.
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
