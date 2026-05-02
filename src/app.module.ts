import { Module } from '@nestjs/common';

import { AppController } from './app.controller';
import { PokemonModule } from './pokemon/pokemon.module';

@Module({
  imports: [PokemonModule],
  controllers: [AppController],
})
export class AppModule {}
