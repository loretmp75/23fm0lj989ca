import { RateLimitControl } from '../rate-limit/rate-limit-control';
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
  constructor(
    private readonly rateLimitControl: RateLimitControl,
    private readonly options: FunTranslationsClientOptions = {},
  ) {}

  async translate(_request: FunTranslationsRequest): Promise<FunTranslationsResult> {
    void this.rateLimitControl;
    void this.options;

    throw new Error('Not implemented yet');
  }
}
