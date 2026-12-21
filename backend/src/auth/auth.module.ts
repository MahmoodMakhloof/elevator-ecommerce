import { GrowthModule } from '../growth/growth.module';
import { ReferralModule } from '../referral/referral.module';
import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { LoginLockoutService } from './login-lockout.service';
import { EmailVerificationService } from './email-verification.service';
import { PrismaModule } from '../prisma/prisma.module';
import { ActivityLogsModule } from '../activity-logs/activity-logs.module';
import { TotpService } from './totp/totp.service';
import { TotpAttemptsService } from './totp/totp-attempts.service';
import { BusinessModule } from '../business/business.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { LoginLinkService } from './login-link.service';
import { PhoneAuthService } from './phone-auth.service';
import { AccountDeletionService } from './account-deletion.service';
import { SmsOtpChannel } from './otp/otp-channel';
import { getJwtSecret } from '../common/config/jwt.config';
import { DEFAULT_JWT_EXPIRE } from '../common/auth/session-cookie';
import { SessionRefreshInterceptor } from '../common/interceptors/session-refresh.interceptor';

@Module({
  imports: [
    PrismaModule,
    ActivityLogsModule,
    BusinessModule,
    WhatsAppModule,
    GrowthModule,
    ReferralModule,
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret: getJwtSecret(),
        signOptions: {
          // Must stay in step with sessionTtlMs(), which sizes the cookie from
          // the same value — a cookie that outlives or predeceases the token
          // shows up as a mystery logout.
          expiresIn: configService.get<string>('JWT_EXPIRE') || DEFAULT_JWT_EXPIRE,
        },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    PhoneAuthService,
    LoginLinkService,
    SmsOtpChannel,
    AccountDeletionService,
    JwtStrategy,
    LoginLockoutService,
    EmailVerificationService,
    TotpService,
    TotpAttemptsService,
    {
      provide: APP_INTERCEPTOR,
      useClass: SessionRefreshInterceptor,
    },
  ],
  exports: [AuthService, TotpService, PhoneAuthService, LoginLinkService],
})
export class AuthModule {}

