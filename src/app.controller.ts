import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

@Controller()
@ApiTags('App')
export class AppController {
  @Get('health')
  @ApiOperation({ summary: 'Returns the API health status' })
  @ApiOkResponse({ description: 'The API is healthy.' })
  getHealth() {
    return {
      status: 'ok',
    };
  }
}
