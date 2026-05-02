import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { RateLimitExceededError } from '../rate-limit/rate-limit-exceeded.error';
import { RateLimitControl } from '../rate-limit/rate-limit-control';
import { RateLimitedProvider } from '../rate-limit/rate-limited-provider';
import { TranslatorType } from './translator-type';
import { FunTranslationsClient } from './fun-translations-client';
import { FunTranslationsRateLimitedError } from './fun-translations-rate-limited.error';
import { FunTranslationsUnavailableError } from './fun-translations-unavailable.error';

describe('FunTranslationsClient', () => {
  let rateLimitControl: jest.Mocked<RateLimitControl>;
  let fetchMock: jest.MockedFunction<typeof fetch>;
  let client: FunTranslationsClient;

  beforeEach(() => {
    rateLimitControl = {
      registerCooldown: jest
        .fn<RateLimitControl['registerCooldown']>()
        .mockResolvedValue(undefined),
      reserve: jest.fn<RateLimitControl['reserve']>().mockResolvedValue(undefined),
    };
    fetchMock = jest.fn<typeof fetch>();

    client = new FunTranslationsClient(rateLimitControl, {
      fetch: fetchMock as typeof fetch,
    });
  });

  it('reserves outbound capacity before calling the yoda endpoint', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        contents: {
          translated: 'Much to learn, you still have.',
        },
      }),
    } as Response);

    await expect(
      client.translate({
        text: 'You still have much to learn.',
        translator: TranslatorType.Yoda,
      }),
    ).resolves.toEqual({
      translatedText: 'Much to learn, you still have.',
    });

    expect(rateLimitControl.reserve).toHaveBeenCalledWith({
      provider: RateLimitedProvider.FunTranslations,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.funtranslations.mercxry.me/v1/translate/yoda',
      expect.objectContaining({
        method: 'POST',
      }),
    );
  });

  it('calls the shakespeare endpoint when requested', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        contents: {
          translated: 'Thou still hast much to learn.',
        },
      }),
    } as Response);

    await expect(
      client.translate({
        text: 'You still have much to learn.',
        translator: TranslatorType.Shakespeare,
      }),
    ).resolves.toEqual({
      translatedText: 'Thou still hast much to learn.',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.funtranslations.mercxry.me/v1/translate/shakespeare',
      expect.objectContaining({
        method: 'POST',
      }),
    );
  });

  it('propagates RateLimitExceededError and skips the HTTP call when no local capacity is available', async () => {
    const rateLimitExceededError = new RateLimitExceededError(
      RateLimitedProvider.FunTranslations,
    );

    rateLimitControl.reserve.mockRejectedValue(rateLimitExceededError);

    await expect(
      client.translate({
        text: 'You still have much to learn.',
        translator: TranslatorType.Yoda,
      }),
    ).rejects.toBe(rateLimitExceededError);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps a 429 response from FunTranslations to FunTranslationsRateLimitedError', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({
        error: {
          code: 429,
          message: 'Rate limit exceeded',
        },
        retry_after: 3542,
      }),
    } as Response);

    await expect(
      client.translate({
        text: 'You still have much to learn.',
        translator: TranslatorType.Yoda,
      }),
    ).rejects.toBeInstanceOf(FunTranslationsRateLimitedError);

    expect(rateLimitControl.registerCooldown).toHaveBeenCalledWith({
      provider: RateLimitedProvider.FunTranslations,
      retryAfterSeconds: 3542,
    });
  });

  it('does not register a cooldown when a 429 response has no retry_after value', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({
        error: {
          code: 429,
          message: 'Rate limit exceeded',
        },
      }),
    } as Response);

    await expect(
      client.translate({
        text: 'You still have much to learn.',
        translator: TranslatorType.Yoda,
      }),
    ).rejects.toBeInstanceOf(FunTranslationsRateLimitedError);

    expect(rateLimitControl.registerCooldown).not.toHaveBeenCalled();
  });

  it('does not register a cooldown when a 429 response has an invalid retry_after value', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({
        error: {
          code: 429,
          message: 'Rate limit exceeded',
        },
        retry_after: 0,
      }),
    } as Response);

    await expect(
      client.translate({
        text: 'You still have much to learn.',
        translator: TranslatorType.Yoda,
      }),
    ).rejects.toBeInstanceOf(FunTranslationsRateLimitedError);

    expect(rateLimitControl.registerCooldown).not.toHaveBeenCalled();
  });

  it('does not register a cooldown when the 429 response body cannot be parsed', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => {
        throw new Error('invalid json');
      },
    } satisfies Partial<Response> as unknown as Response);

    await expect(
      client.translate({
        text: 'You still have much to learn.',
        translator: TranslatorType.Yoda,
      }),
    ).rejects.toBeInstanceOf(FunTranslationsRateLimitedError);

    expect(rateLimitControl.registerCooldown).not.toHaveBeenCalled();
  });

  it('maps unexpected upstream failures to FunTranslationsUnavailableError', async () => {
    fetchMock.mockRejectedValue(new Error('socket hang up'));

    await expect(
      client.translate({
        text: 'You still have much to learn.',
        translator: TranslatorType.Yoda,
      }),
    ).rejects.toBeInstanceOf(FunTranslationsUnavailableError);
  });

  it('maps a non-429 unsuccessful response from FunTranslations to FunTranslationsUnavailableError', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
    } as Response);

    await expect(
      client.translate({
        text: 'You still have much to learn.',
        translator: TranslatorType.Yoda,
      }),
    ).rejects.toBeInstanceOf(FunTranslationsUnavailableError);
  });

  it('rejects when text is blank', async () => {
    await expect(
      client.translate({
        text: '   ',
        translator: TranslatorType.Yoda,
      }),
    ).rejects.toThrow('Text must be a non-empty string');

    expect(rateLimitControl.reserve).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects when translator is not supported', async () => {
    await expect(
      client.translate({
        text: 'You still have much to learn.',
        translator: 'pirate' as TranslatorType,
      }),
    ).rejects.toThrow('Translator must be one of: yoda, shakespeare');

    expect(rateLimitControl.reserve).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
