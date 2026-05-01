import { FunTranslationsClient } from './fun-translations-client';
import { TranslationContext } from './translation-context';
import { TranslationStatus } from './translation-status';

export type TranslationResult = {
  description: string;
  translationStatus:
    | TranslationStatus.Translated
    | TranslationStatus.TemporarilyUnavailable;
};

export class TranslationService {
  constructor(
    private readonly funTranslationsClient: FunTranslationsClient,
  ) {}

  async translateDescription(
    _context: TranslationContext,
  ): Promise<TranslationResult> {
    throw new Error('Not implemented yet');
  }
}
