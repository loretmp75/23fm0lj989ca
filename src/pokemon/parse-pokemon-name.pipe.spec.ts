import { describe, expect, it } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { ParsePokemonNamePipe } from './parse-pokemon-name.pipe';

describe('ParsePokemonNamePipe', () => {
  const pipe = new ParsePokemonNamePipe();

  it('returns the original value when the pokemon name is valid', () => {
    expect(pipe.transform('mr-mime_2')).toBe('mr-mime_2');
  });

  it('rejects when the pokemon name contains only whitespace', () => {
    expect(() => pipe.transform('   ')).toThrow(BadRequestException);
    expect(() => pipe.transform('   ')).toThrow(
      'Pokemon name must be a non-empty string up to 100 characters long and contain only letters, numbers, "-" or "_"',
    );
  });

  it('rejects when the pokemon name is longer than 100 characters', () => {
    expect(() => pipe.transform('m'.repeat(101))).toThrow(BadRequestException);
    expect(() => pipe.transform('m'.repeat(101))).toThrow(
      'Pokemon name must be a non-empty string up to 100 characters long and contain only letters, numbers, "-" or "_"',
    );
  });

  it('rejects when the pokemon name contains unsupported characters', () => {
    expect(() => pipe.transform('mr. mime')).toThrow(BadRequestException);
    expect(() => pipe.transform('mr. mime')).toThrow(
      'Pokemon name must be a non-empty string up to 100 characters long and contain only letters, numbers, "-" or "_"',
    );
  });
});
