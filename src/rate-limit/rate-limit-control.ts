export type RateLimitProviderName = string;

export type RateLimitReservation = {
  provider: RateLimitProviderName;
};

// Coordinates outbound request reservations so provider-specific limits
// are enforced before calling third-party APIs.
export interface RateLimitControl {
  reserve(reservation: RateLimitReservation): Promise<void>;
}
