import { Test } from '@nestjs/testing';
import { CronLockModule } from '../common/cron-lock.module';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsAppModule } from './whatsapp.module';
import { WhatsAppOutboxService } from './whatsapp-outbox.service';
import { WhatsAppAdminService } from './whatsapp-admin.service';
import { WhatsAppNotifierService } from './whatsapp-notifier.service';
import { WhatsAppOrderNotifierService } from './whatsapp-order-notifier.service';
import { WhatsAppProvider } from './providers/whatsapp.provider';
import { MetaCloudProvider } from './providers/meta-cloud.provider';
import { LlmService } from '../chat/llm/llm.service';

/** The module must build and stay dormant with none of its env vars set. */
describe('WhatsAppModule (dormant boot)', () => {
  const saved = { ...process.env };
  beforeAll(() => {
    for (const k of [
      'WHATSAPP_ENABLED',
      'META_WA_ACCESS_TOKEN',
      'META_WA_PHONE_NUMBER_ID',
      'WHATSAPP_WEBHOOK_SECRET',
      'WHATSAPP_WEBHOOK_URL',
      'FRONTEND_CLIENT_URL',
      'FRONTEND_TRADER_URL',
    ])
      delete process.env[k];
    process.env.THROTTLE_STORAGE = 'memory';
  });
  afterAll(() => {
    process.env = saved;
  });

  it('resolves every provider and never touches the database or Meta', async () => {
    const prisma = new Proxy(
      {},
      {
        get: (_t, prop) => {
          // Nest probes for lifecycle hooks; those are fine, model access is not.
          if (typeof prop === 'symbol' || prop === 'then' || /^(on|before|constructor)/.test(String(prop))) {
            return undefined;
          }
          throw new Error(`prisma.${String(prop)} used during a dormant boot`);
        },
      },
    );
    const moduleRef = await Test.createTestingModule({ imports: [CronLockModule, WhatsAppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      // The LLM client is ChatModule's concern (it insists on OPENAI_API_KEY).
      .overrideProvider(LlmService)
      .useValue({ generate: jest.fn() })
      .compile();
    await moduleRef.init();

    expect(moduleRef.get(WhatsAppProvider)).toBeInstanceOf(MetaCloudProvider);
    expect(moduleRef.get(WhatsAppAdminService)).toBeDefined();
    expect(moduleRef.get(WhatsAppNotifierService)).toBeDefined();
    const outbox = moduleRef.get(WhatsAppOutboxService);
    await expect(outbox.onInterval()).resolves.toBeUndefined();
    await expect(moduleRef.get(WhatsAppOrderNotifierService).onInterval()).resolves.toBeUndefined();
    await moduleRef.close();
  });
});
