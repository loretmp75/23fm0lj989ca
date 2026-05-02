import { Controller, Get, Param } from '@nestjs/common';
import { PokemonQueryService } from './pokemon-query-service';

@Controller('pokemon')
export class PokemonController {
  constructor(private readonly pokemonQueryService: PokemonQueryService) {}

  @Get(':name')
  getPokemon(@Param('name') name: string) {
    return this.pokemonQueryService.getPokemon(name);
  }

  @Get('translated/:name')
  getTranslatedPokemon(@Param('name') name: string) {
    return this.pokemonQueryService.getTranslatedPokemon(name);
  }
}
