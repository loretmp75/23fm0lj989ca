import 'dotenv/config';
import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { configureOpenApi } from './openapi';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const port = Number(process.env.PORT ?? 5001);

  configureOpenApi(app);

  await app.listen(port);

  Logger.log(
    {
      event: 'application.bootstrap.ready',
      port,
    },
    'Bootstrap',
  );
}
void bootstrap();
