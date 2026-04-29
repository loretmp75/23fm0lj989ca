import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  @Get()
  getRoot() {
    return {
      name: 'pokemon-challenge',
      status: 'ok',
    };
  }
}
