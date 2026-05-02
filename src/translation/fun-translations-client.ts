import { Logger } from '@nestjs/common';
import { RateLimitControl } from '../rate-limit/rate-limit-control';
import { RateLimitedProvider } from '../rate-limit/rate-limited-provider';
import { FunTranslationsRateLimitedError } from './fun-translations-rate-limited.error';
import { FunTranslationsUnavailableError } from './fun-translations-unavailable.error';
import { TranslatorType } from './translator-type';

type FunTranslationsRequest = {
  text: string;
  translator: TranslatorType;
};

type FunTranslationsResult = {
  translatedText: string;
};

type FunTranslationsClientOptions = {
  fetch?: typeof fetch;
};

export class FunTranslationsClient {
  private static readonly baseUrl = 'https://api.funtranslations.mercxry.me/v1';
  private readonly logger = new Logger(FunTranslationsClient.name);

  /**
   * Creates a client dedicated to the FunTranslations API.
   *
   * `RateLimitControl` is injected so outbound capacity is reserved before
   * calling the upstream provider. `fetch` remains injectable to keep the
   * client easy to test without patching global runtime state.
   */
  constructor(
    private readonly rateLimitControl: RateLimitControl,
    private readonly options: FunTranslationsClientOptions = {},
  ) {}

  /**
   * Sends the requested text to the selected FunTranslations endpoint.
   *
   * `text` must be a non-empty string. `translator` must be one of the
   * supported `TranslatorType` values. Invalid input must fail before any
   * outbound capacity is reserved or any HTTP request is attempted.
   *
   * @throws {RateLimitExceededError}
   * Thrown when no local outbound capacity is available and the upstream call
   * is skipped entirely.
   *
   * @throws {FunTranslationsRateLimitedError}
   * Thrown when FunTranslations responds with `429 Too Many Requests`.
   *
   * @throws {FunTranslationsUnavailableError}
   * Thrown when FunTranslations is temporarily unavailable or returns an
   * unexpected non-429 failure.
   */
  async translate(request: FunTranslationsRequest): Promise<FunTranslationsResult> {
    this.assertRequest(request);

    await this.rateLimitControl.reserve({
      provider: RateLimitedProvider.FunTranslations,
    });

    const fetchFn = this.options.fetch ?? fetch;
    const endpoint = this.getEndpoint(request.translator);

    try {
      const response = await fetchFn(
        `${FunTranslationsClient.baseUrl}/translate/${endpoint}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            text: request.text,
          }),
        },
      );

      if (response.status === 429) {
        const retryAfterSeconds = await this.readRetryAfterSeconds(response);

        if (retryAfterSeconds !== null) {
          await this.rateLimitControl.registerCooldown({
            provider: RateLimitedProvider.FunTranslations,
            retryAfterSeconds,
          });
        }

        this.logger.warn({
          event: 'funtranslations.translate.rate_limited',
          operation: 'translate',
          provider: RateLimitedProvider.FunTranslations,
          translator: request.translator,
          statusCode: 429,
          retryAfterSeconds,
          errorType: FunTranslationsRateLimitedError.name,
        });

        throw new FunTranslationsRateLimitedError();
      }

      if (!response.ok) {
        this.logger.warn({
          event: 'funtranslations.translate.unavailable',
          operation: 'translate',
          provider: RateLimitedProvider.FunTranslations,
          translator: request.translator,
          statusCode: response.status,
          errorType: FunTranslationsUnavailableError.name,
        });

        throw new FunTranslationsUnavailableError();
      }

      const payload = (await response.json()) as {
        contents: {
          translated: string;
        };
      };

      return {
        translatedText: payload.contents.translated,
      };
    } catch (error) {
      if (
        error instanceof FunTranslationsRateLimitedError ||
        error instanceof FunTranslationsUnavailableError
      ) {
        throw error;
      }

      this.logger.error({
        event: 'funtranslations.translate.failed',
        operation: 'translate',
        provider: RateLimitedProvider.FunTranslations,
        translator: request.translator,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      });

      throw new FunTranslationsUnavailableError();
    }
  }

  private getEndpoint(translator: TranslatorType): string {
    switch (translator) {
      case TranslatorType.Yoda:
        return 'yoda';
      case TranslatorType.Shakespeare:
        return 'shakespeare';
      default: {
        const exhaustiveTranslator: never = translator;

        throw new Error(`Unhandled translator: ${String(exhaustiveTranslator)}`);
      }
    }
  }

  private assertRequest(request: FunTranslationsRequest): void {
    if (typeof request.text !== 'string' || request.text.trim().length === 0) {
      throw new Error('Text must be a non-empty string');
    }

    if (
      request.translator !== TranslatorType.Yoda &&
      request.translator !== TranslatorType.Shakespeare
    ) {
      throw new Error('Translator must be one of: yoda, shakespeare');
    }
  }

  private async readRetryAfterSeconds(response: Response): Promise<number | null> {
    try {
      const payload = (await response.json()) as {
        retry_after?: unknown;
      };

      if (
        typeof payload.retry_after === 'number' &&
        Number.isInteger(payload.retry_after) &&
        payload.retry_after > 0
      ) {
        return payload.retry_after;
      }

      return null;
    } catch {
      return null;
    }
  }
}
