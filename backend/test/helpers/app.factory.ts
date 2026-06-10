import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/common/configure-app';
import { PrismaService } from '../../src/prisma/prisma.service';

/**
 * Boots a full Nest application for e2e tests, applying the same global
 * prefix/pipe/filter configuration as src/main.ts via configureApp().
 *
 * NOTE for suite authors: truncateAll (db.helper) runs in beforeAll, not
 * beforeEach — tests within a suite SHARE database state. Write tests that
 * are order-independent, or make them deliberately sequential. Never assume
 * a clean DB per test.
 */
export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

export function getPrisma(app: INestApplication): PrismaService {
  return app.get(PrismaService);
}
