import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';

/**
 * Global so any module can send mail without restating the import — the same
 * treatment PrismaModule gets, and for the same reason: it is infrastructure,
 * not a feature.
 */
@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
