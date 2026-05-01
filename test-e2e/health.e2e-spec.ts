import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { configureOpenApi } from '../src/openapi';

describe('Healthcheck (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureOpenApi(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 404 for GET / because the root endpoint is not exposed', async () => {
    await request(app.getHttpServer()).get('/').expect(404);
  });

  it('returns 200 and the minimum health payload for GET /health', async () => {
    await request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect({ status: 'ok' });
  });

  it('documents GET /health in OpenAPI with a summary and a 200 response', async () => {
    const response = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);

    expect(response.body.paths['/health'].get).toEqual(
      expect.objectContaining({
        summary: 'Returns the API health status',
        responses: expect.objectContaining({
          '200': expect.objectContaining({
            description: 'The API is healthy.',
          }),
        }),
      }),
    );
  });
});
