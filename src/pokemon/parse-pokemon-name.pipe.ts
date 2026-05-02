import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

const MAX_POKEMON_NAME_LENGTH = 100;
const POKEMON_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;

@Injectable()
export class ParsePokemonNamePipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (
      typeof value !== 'string' ||
      value.trim().length === 0 ||
      value.length > MAX_POKEMON_NAME_LENGTH ||
      !POKEMON_NAME_PATTERN.test(value)
    ) {
      throw new BadRequestException(
        'Pokemon name must be a non-empty string up to 100 characters long and contain only letters, numbers, "-" or "_"',
      );
    }

    return value;
  }
}
