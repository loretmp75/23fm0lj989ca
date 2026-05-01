import { RateLimitControl } from '../rate-limit/rate-limit-control';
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
  constructor(
    private readonly rateLimitControl: RateLimitControl,
    private readonly options: FunTranslationsClientOptions = {},
  ) {}

  async translate(request: FunTranslationsRequest): Promise<FunTranslationsResult> {
    await this.rateLimitControl.reserve({
      provider: 'funtranslations',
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
        throw new FunTranslationsRateLimitedError();
      }

      if (!response.ok) {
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

      throw new FunTranslationsUnavailableError();
    }
  }

  private getEndpoint(translator: TranslatorType): string {
    switch (translator) {
      case TranslatorType.Yoda:
        return 'yoda';
      case TranslatorType.Shakespeare:
        return 'shakespeare';
    }
  }
}
