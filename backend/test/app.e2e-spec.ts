import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';

describe('AppController (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('rejects retail writes without authentication', () => {
    return request(app.getHttpServer())
      .post('/api/v1/pos/checkout')
      .set('Idempotency-Key', 'unauthenticated')
      .send({ items: [], payments: [] })
      .expect(401);
  });

  it('rejects an invalid login body before touching the database', () => {
    return request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        username: 'operator',
        password: 'test',
        terminalId: 'invalid',
        businessId: 'untrusted',
      })
      .expect(400);
  });

  afterEach(async () => {
    await app.close();
  });
});
