import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import {
  INVALID_POKEMON_NAME_MESSAGE,
  MAX_POKEMON_NAME_LENGTH,
  POKEMON_NAME_PATTERN,
} from './pokemon-name';

@Injectable()
export class ParsePokemonNamePipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (
      typeof value !== 'string' ||
      value.trim().length === 0 ||
      value.length > MAX_POKEMON_NAME_LENGTH ||
      !POKEMON_NAME_PATTERN.test(value)
    ) {
      throw new BadRequestException(INVALID_POKEMON_NAME_MESSAGE);
    }

    return value;
  }
}
