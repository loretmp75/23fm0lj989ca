import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { RateLimitExceededError } from '../rate-limit/rate-limit-exceeded.error';
import { RateLimitedProvider } from '../rate-limit/rate-limited-provider';
import { FunTranslationsClient } from './fun-translations-client';
import { FunTranslationsRateLimitedError } from './fun-translations-rate-limited.error';
import { FunTranslationsUnavailableError } from './fun-translations-unavailable.error';
import { TranslationContext } from './translation-context';
import { TranslationService } from './translation-service';
import { TranslationStatus } from './translation-status';
import { TranslatorType } from './translator-type';

describe('TranslationService', () => {
  let funTranslationsClient: {
    translate: jest.MockedFunction<FunTranslationsClient['translate']>;
  };
  let service: TranslationService;

  beforeEach(() => {
    funTranslationsClient = {
      translate: jest.fn<FunTranslationsClient['translate']>(),
    };

    service = new TranslationService(
      funTranslationsClient as unknown as FunTranslationsClient,
    );
  });

  it('rejects when description is an empty string', async () => {
    await expect(
      service.translateDescription({
        description: '',
        habitat: 'rare',
        isLegendary: false,
      }),
    ).rejects.toThrow('Description must be a non-empty string when provided');

    expect(funTranslationsClient.translate).not.toHaveBeenCalled();
  });

  it('rejects when description contains only whitespace', async () => {
    await expect(
      service.translateDescription({
        description: '   ',
        habitat: 'rare',
        isLegendary: false,
      }),
    ).rejects.toThrow('Description must be a non-empty string when provided');

    expect(funTranslationsClient.translate).not.toHaveBeenCalled();
  });

  it('rejects when description is null', async () => {
    await expect(
      service.translateDescription({
        description: null as unknown as string,
        habitat: 'rare',
        isLegendary: false,
      }),
    ).rejects.toThrow('Description must be a non-empty string when provided');

    expect(funTranslationsClient.translate).not.toHaveBeenCalled();
  });

  it('selects Yoda when the pokemon is legendary', async () => {
    funTranslationsClient.translate.mockResolvedValue({
      translatedText: 'Legendary, this pokemon is.',
    });

    await expect(
      service.translateDescription({
        description: 'This pokemon is legendary.',
        habitat: 'rare',
        isLegendary: true,
      }),
    ).resolves.toEqual({
      description: 'Legendary, this pokemon is.',
      translationStatus: TranslationStatus.Translated,
    });

    expect(funTranslationsClient.translate).toHaveBeenCalledWith({
      text: 'This pokemon is legendary.',
      translator: TranslatorType.Yoda,
    });
  });

  it('selects Yoda when the habitat is cave and the pokemon is not legendary', async () => {
    funTranslationsClient.translate.mockResolvedValue({
      translatedText: 'In caves, this pokemon lives.',
    });

    await expect(
      service.translateDescription({
        description: 'This pokemon lives in caves.',
        habitat: 'cave',
        isLegendary: false,
      }),
    ).resolves.toEqual({
      description: 'In caves, this pokemon lives.',
      translationStatus: TranslationStatus.Translated,
    });

    expect(funTranslationsClient.translate).toHaveBeenCalledWith({
      text: 'This pokemon lives in caves.',
      translator: TranslatorType.Yoda,
    });
  });

  it('selects Shakespeare for all other pokemon', async () => {
    funTranslationsClient.translate.mockResolvedValue({
      translatedText: 'This creature doth dwell in forests.',
    });

    await expect(
      service.translateDescription({
        description: 'This creature lives in forests.',
        habitat: 'forest',
        isLegendary: false,
      }),
    ).resolves.toEqual({
      description: 'This creature doth dwell in forests.',
      translationStatus: TranslationStatus.Translated,
    });

    expect(funTranslationsClient.translate).toHaveBeenCalledWith({
      text: 'This creature lives in forests.',
      translator: TranslatorType.Shakespeare,
    });
  });

  it('returns the translated description when FunTranslations succeeds', async () => {
    funTranslationsClient.translate.mockResolvedValue({
      translatedText: 'Much to learn, you still have.',
    });

    await expect(
      service.translateDescription(createTranslationContext()),
    ).resolves.toEqual({
      description: 'Much to learn, you still have.',
      translationStatus: TranslationStatus.Translated,
    });
  });

  it('falls back to the original description when FunTranslations is rate limited', async () => {
    funTranslationsClient.translate.mockRejectedValue(
      new FunTranslationsRateLimitedError(),
    );

    await expect(
      service.translateDescription(createTranslationContext()),
    ).resolves.toEqual({
      description: 'You still have much to learn.',
      translationStatus: TranslationStatus.TemporarilyUnavailable,
    });
  });

  it('falls back to the original description when FunTranslations is unavailable', async () => {
    funTranslationsClient.translate.mockRejectedValue(
      new FunTranslationsUnavailableError(),
    );

    await expect(
      service.translateDescription(createTranslationContext()),
    ).resolves.toEqual({
      description: 'You still have much to learn.',
      translationStatus: TranslationStatus.TemporarilyUnavailable,
    });
  });

  it('falls back to the original description when local translation capacity is exhausted', async () => {
    funTranslationsClient.translate.mockRejectedValue(
      new RateLimitExceededError(RateLimitedProvider.FunTranslations),
    );

    await expect(
      service.translateDescription(createTranslationContext()),
    ).resolves.toEqual({
      description: 'You still have much to learn.',
      translationStatus: TranslationStatus.TemporarilyUnavailable,
    });
  });

  it('rethrows when rate limit exhaustion belongs to a different provider', async () => {
    const rateLimitExceededError = new RateLimitExceededError(
      RateLimitedProvider.PokeApi,
    );

    funTranslationsClient.translate.mockRejectedValue(rateLimitExceededError);

    await expect(
      service.translateDescription(createTranslationContext()),
    ).rejects.toBe(rateLimitExceededError);
  });
});

function createTranslationContext(
  overrides: Partial<TranslationContext> = {},
): TranslationContext {
  return {
    description: 'You still have much to learn.',
    habitat: 'rare',
    isLegendary: false,
    ...overrides,
  };
}
