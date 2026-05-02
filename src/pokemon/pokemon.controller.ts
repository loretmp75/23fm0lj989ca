import {
  BadRequestException,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiExcludeEndpoint,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { SchemaObject } from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import { RateLimitExceededError } from '../rate-limit/rate-limit-exceeded.error';
import { RateLimitedProvider } from '../rate-limit/rate-limited-provider';
import { TranslationStatus } from '../translation/translation-status';
import { PokeApiPokemonNotFoundError } from './poke-api-pokemon-not-found.error';
import { PokeApiRateLimitedError } from './poke-api-rate-limited.error';
import { PokeApiUnavailableError } from './poke-api-unavailable.error';
import { ParsePokemonNamePipe } from './parse-pokemon-name.pipe';
import { PokemonQueryService } from './pokemon-query-service';

const basicPokemonResponseSchema: SchemaObject = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    description: { type: 'string', nullable: true },
    habitat: { type: 'string', nullable: true },
    isLegendary: { type: 'boolean' },
  },
  required: ['name', 'description', 'habitat', 'isLegendary'],
};

const translatedPokemonResponseSchema: SchemaObject = {
  type: 'object',
  properties: {
    ...(basicPokemonResponseSchema.properties ?? {}),
    translationStatus: {
      type: 'string',
      enum: Object.values(TranslationStatus),
    },
  },
  required: [
    ...(basicPokemonResponseSchema.required ?? []),
    'translationStatus',
  ],
};

@Controller('pokemon')
@ApiTags('Pokemon')
export class PokemonController {
  constructor(private readonly pokemonQueryService: PokemonQueryService) {}

  // This route exists only to prevent `GET /pokemon/:name` from matching
  // `/pokemon/translated` and shadowing the translated endpoint contract.
  @Get('translated')
  @ApiExcludeEndpoint()
  @ApiBadRequestResponse({ description: 'The Pokemon identifier is invalid.' })
  getTranslatedPokemonWithoutName() {
    throw new BadRequestException('The Pokemon identifier is invalid.');
  }

  @Get(':name')
  @ApiOperation({ summary: 'Returns the basic information for a Pokemon' })
  @ApiParam({ name: 'name', type: String })
  @ApiOkResponse({
    description: 'The basic Pokemon information.',
    schema: basicPokemonResponseSchema,
  })
  @ApiBadRequestResponse({ description: 'The Pokemon identifier is invalid.' })
  @ApiNotFoundResponse({ description: 'The Pokemon was not found.' })
  @ApiTooManyRequestsResponse({
    description: 'The upstream provider is rate limited.',
  })
  @ApiServiceUnavailableResponse({
    description: 'The upstream provider is temporarily unavailable.',
  })
  async getPokemon(@Param('name', ParsePokemonNamePipe) name: string) {
    try {
      return await this.pokemonQueryService.getPokemon(name);
    } catch (error) {
      throw this.mapPokemonError(error);
    }
  }

  @Get('translated/:name')
  @ApiOperation({
    summary: 'Returns the translated information for a Pokemon',
  })
  @ApiParam({ name: 'name', type: String })
  @ApiOkResponse({
    description: 'The translated Pokemon information.',
    schema: translatedPokemonResponseSchema,
  })
  @ApiBadRequestResponse({ description: 'The Pokemon identifier is invalid.' })
  @ApiNotFoundResponse({ description: 'The Pokemon was not found.' })
  @ApiTooManyRequestsResponse({
    description: 'The upstream provider is rate limited.',
  })
  @ApiServiceUnavailableResponse({
    description: 'The upstream provider is temporarily unavailable.',
  })
  async getTranslatedPokemon(
    @Param('name', ParsePokemonNamePipe) name: string,
  ) {
    try {
      return await this.pokemonQueryService.getTranslatedPokemon(name);
    } catch (error) {
      throw this.mapPokemonError(error);
    }
  }

  private mapPokemonError(error: unknown): Error {
    if (error instanceof PokeApiPokemonNotFoundError) {
      return new NotFoundException(error.message);
    }

    if (
      error instanceof PokeApiRateLimitedError ||
      (error instanceof RateLimitExceededError &&
        error.provider === RateLimitedProvider.PokeApi)
    ) {
      return new HttpException(error.message, HttpStatus.TOO_MANY_REQUESTS);
    }

    if (error instanceof PokeApiUnavailableError) {
      return new ServiceUnavailableException(error.message);
    }

    if (error instanceof Error) {
      return error;
    }

    return new Error('Unknown Pokemon controller error');
  }
}
