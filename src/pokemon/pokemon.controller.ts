import {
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
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { RateLimitExceededError } from '../rate-limit/rate-limit-exceeded.error';
import { RateLimitedProvider } from '../rate-limit/rate-limited-provider';
import { PokeApiPokemonNotFoundError } from './poke-api-pokemon-not-found.error';
import { PokeApiRateLimitedError } from './poke-api-rate-limited.error';
import { PokeApiUnavailableError } from './poke-api-unavailable.error';
import { ParsePokemonNamePipe } from './parse-pokemon-name.pipe';
import { PokemonQueryService } from './pokemon-query-service';

@Controller('pokemon')
@ApiTags('Pokemon')
export class PokemonController {
  constructor(private readonly pokemonQueryService: PokemonQueryService) {}

  @Get(':name')
  @ApiOperation({ summary: 'Returns the basic information for a Pokemon' })
  @ApiParam({ name: 'name', type: String })
  @ApiOkResponse({ description: 'The basic Pokemon information.' })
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
  @ApiOkResponse({ description: 'The translated Pokemon information.' })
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
