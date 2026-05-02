import { RateLimitExceededError } from '../rate-limit/rate-limit-exceeded.error';
import { RateLimitedProvider } from '../rate-limit/rate-limited-provider';
import { FunTranslationsClient } from './fun-translations-client';
import { FunTranslationsRateLimitedError } from './fun-translations-rate-limited.error';
import { FunTranslationsUnavailableError } from './fun-translations-unavailable.error';
import { TranslationContext } from './translation-context';
import { TranslationStatus } from './translation-status';
import { TranslatorType } from './translator-type';

/**
 * Result returned by `TranslationService.translateDescription()`.
 *
 * `description` always contains the text that should be exposed by the caller:
 * either the translated provider output or the original input description when
 * translation could not be completed temporarily.
 *
 * `translationStatus` explains how to interpret that text:
 * - `translated`: the provider returned a translated description
 * - `temporarily_unavailable`: translation was attempted but a temporary
 *   provider problem occurred, so the original description is returned instead
 */
export type TranslationResult = {
  description: string;
  translationStatus:
    | TranslationStatus.Translated
    | TranslationStatus.TemporarilyUnavailable;
};

/**
 * Coordinates description translation for Pokemon responses.
 *
 * The service is responsible for validating the translation input, choosing
 * the translator strategy from the provided Pokemon context, and handling
 * temporary translation-provider failures through a deterministic fallback.
 */
export class TranslationService {
  constructor(
    private readonly funTranslationsClient: FunTranslationsClient,
  ) {}

  /**
   * Attempts to translate a Pokemon description using the configured provider.
   *
   * `context.description` must be a present, non-empty string. The caller is
   * responsible for deciding earlier use-case branches such as
   * `description_missing`, so this service only handles real translation
   * attempts. `context.habitat` and `context.isLegendary` are used to select
   * the translation rule for the current Pokemon context.
   *
   * On success, the returned `TranslationResult` contains the translated text
   * with status `translated`.
   *
   * If the translation provider is temporarily unavailable or rate limited,
   * the method returns the original input description with status
   * `temporarily_unavailable`.
   *
   * @throws {Error}
   * Thrown when `context.description` is missing, blank, or not a string.
   */
  async translateDescription(
    context: TranslationContext,
  ): Promise<TranslationResult> {
    this.assertDescription(context.description);

    try {
      const translation = await this.funTranslationsClient.translate({
        text: context.description,
        translator: this.selectTranslator(context),
      });

      return {
        description: translation.translatedText,
        translationStatus: TranslationStatus.Translated,
      };
    } catch (error) {
      if (
        (error instanceof RateLimitExceededError &&
          error.provider === RateLimitedProvider.FunTranslations) ||
        error instanceof FunTranslationsRateLimitedError ||
        error instanceof FunTranslationsUnavailableError
      ) {
        return {
          description: context.description,
          translationStatus: TranslationStatus.TemporarilyUnavailable,
        };
      }

      throw error;
    }
  }

  private selectTranslator(context: TranslationContext): TranslatorType {
    if (context.isLegendary || context.habitat === 'cave') {
      return TranslatorType.Yoda;
    }

    return TranslatorType.Shakespeare;
  }

  private assertDescription(description: string): void {
    if (typeof description !== 'string' || description.trim().length === 0) {
      throw new Error('Description must be a non-empty string when provided');
    }
  }
}
