import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AdminTotpEnforcementGuard } from "./auth/totp/admin-totp-enforcement.guard";
import { ThrottlerGuard, ThrottlerModule, ThrottlerStorage } from "@nestjs/throttler";
import { ScheduleModule } from "@nestjs/schedule";
import { ConfigModule } from "@nestjs/config";
import { validateEnvOrThrow } from "./common/config/env.validation";
import { PrismaModule } from "./prisma/prisma.module";
import { SuperadminModule } from "./superadmin/superadmin.module";
import { MailModule } from "./common/mail/mail.module";
import { readsFromInside } from "./common/throttle/inside";
import { RedisThrottlerStorage } from "./common/redis-throttler.storage";
import { CronLockModule } from "./common/cron-lock.module";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { TradersModule } from "./traders/traders.module";
import { BusinessModule } from "./business/business.module";
import { HomeModule } from "./home/home.module";
import { CategoriesModule } from "./categories/categories.module";
import { BrandsModule } from "./brands/brands.module";
import { OrdersModule } from "./orders/orders.module";
import { LoyaltyModule } from "./loyalty/loyalty.module";
import { ReviewsModule } from "./reviews/reviews.module";
import { CompletedProjectsModule } from "./completed-projects/completed-projects.module";
import { ShowcaseClientsModule } from "./showcase-clients/showcase-clients.module";
import { FavoritesModule } from "./favorites/favorites.module";
import { UploadModule } from "./upload/upload.module";
import { SupportModule } from "./support/support.module";
import { PaymentsModule } from "./payments/payments.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { ActivityLogsModule } from "./activity-logs/activity-logs.module";
import { BannersModule } from "./banners/banners.module";
import { BlogsModule } from "./blogs/blogs.module";
import { ProjectsModule } from "./projects/projects.module";
import { ItemsModule } from "./items/items.module";
import { ItemRequestsModule } from "./item-requests/item-requests.module";
import { PartnerApplicationsModule } from "./partner-applications/partner-applications.module";
import { QuoteRequestsModule } from "./quote-requests/quote-requests.module";
import { SupplierListingsModule } from "./supplier-listings/supplier-listings.module";
import { PricingEngineModule } from "./pricing-engine/pricing-engine.module";
import { ExcelModule } from "./excel/excel.module";
import { ClientItemsModule } from "./client-items/client-items.module";
import { InternalModule } from "./internal/internal.module";
import { ServicesModule } from "./services/services.module";
import { SubOrdersModule } from "./sub-orders/sub-orders.module";
import { DeliveryNotesModule } from "./delivery-notes/delivery-notes.module";
import { SettingsModule } from "./settings/settings.module";
import { AdminModule } from "./admin/admin.module";
import { ReturnsModule } from "./returns/returns.module";
import { HealthModule } from "./health/health.module";
import { StockModule } from "./stock/stock.module";
import { SectionsModule } from "./sections/sections.module";
import { ShippingModule } from "./shipping/shipping.module";
import { CabinModule } from "./cabin/cabin.module";
import { ChatModule } from "./chat/chat.module";
import { WalletModule } from "./wallet/wallet.module";
import { WhatsAppModule } from "./whatsapp/whatsapp.module";
import { OpenMarketModule } from "./open-market/open-market.module";
import { OpenMarketAdminModule } from "./open-market/open-market-admin.module";
import { MarketReportsModule } from "./market-reports/reports.module";
import { GeoModule } from "./geo/geo.module";
import { StorageModule } from "./storage/storage.module";
import { VerificationModule } from "./verification/verification.module";
import { ServiceRequestsModule } from "./service-requests/service-requests.module";
import { FinancialDispositionsModule } from "./financial-dispositions/financial-dispositions.module";
import { CalculatorModule } from "./calculator/calculator.module";
import { GrowthModule } from "./growth/growth.module";
import { OwnerAlertsModule } from "./owner-alerts/owner-alerts.service";
import { FaultCodesModule } from "./fault-codes/fault-codes.module";
import { ReferralModule } from "./referral/referral.module";
import { OpsModule } from "./ops/ops.module";
import { ActAsModule } from "./act-as/act-as.module";
import { ProvidersModule } from "./providers/providers.module";
import { TendersModule } from "./tenders/tenders.module";
import { UsedMarketModule } from "./used-market/used-market.module";
import { PendingAnswersModule } from "./pending-answers/pending-answers.module";
import { TrustModule } from "./trust/trust.module";
import { MarketCompleteModule } from "./open-market/market-complete.module";
import { PlatformChargesModule } from "./platform-charges/platform-charges.module";
import { MonetizationModule } from "./monetization/monetization.module";
import { AnalyticsModule } from "./analytics/analytics.module";
import { ImageStudioModule } from "./image-studio/image-studio.module";
import { IntegrationModule } from "./integration/integration.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // Fail fast with one clear list of bad/missing variables (docs/OPERATIONS.md).
      validate: validateEnvOrThrow,
    }),
    ScheduleModule.forRoot(),
    CronLockModule,
    ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: parseInt(process.env.RATE_LIMIT_TTL_MS || "60000", 10),
          limit: parseInt(process.env.RATE_LIMIT_LIMIT || "100", 10),
        },
      ],
      // The site's own servers read for every visitor from one address.
      skipIf: readsFromInside,
    }),
    PrismaModule,
    SuperadminModule,
    MailModule,
    HealthModule,
    AuthModule,
    UsersModule,
    TradersModule,
    BusinessModule,
    HomeModule,
    CategoriesModule,
    BrandsModule,
    OrdersModule,
    LoyaltyModule,
    ReviewsModule,
    CompletedProjectsModule,
    ShowcaseClientsModule,
    FavoritesModule,
    UploadModule,
    SupportModule,
    PaymentsModule,
    NotificationsModule,
    ActivityLogsModule,
    BannersModule,
    BlogsModule,
    ProjectsModule,
    ItemsModule,
    ItemRequestsModule,
    PartnerApplicationsModule,
    QuoteRequestsModule,
    SupplierListingsModule,
    PricingEngineModule,
    ExcelModule,
    ClientItemsModule,
    InternalModule,
    ServicesModule,
    SubOrdersModule,
    DeliveryNotesModule,
    SettingsModule,
    AdminModule,
    ReturnsModule,
    StockModule,
    SectionsModule,
    ShippingModule,
    CabinModule,
    ChatModule,
    WalletModule,
    WhatsAppModule,
    StorageModule,
    GeoModule,
    OpenMarketModule,
    OpenMarketAdminModule,
    MarketReportsModule,
    VerificationModule,
    ServiceRequestsModule,
    FinancialDispositionsModule,
    CalculatorModule,
    GrowthModule,
    OwnerAlertsModule,
    FaultCodesModule,
    ReferralModule,
    OpsModule,
    ActAsModule,
    ProvidersModule,
    TendersModule,
    UsedMarketModule,
    PendingAnswersModule,
    TrustModule,
    MarketCompleteModule,
    PlatformChargesModule,
    MonetizationModule,
    AnalyticsModule,
    ImageStudioModule,
    IntegrationModule,
  ],
  providers: [
    {
      provide: ThrottlerStorage,
      useClass: RedisThrottlerStorage,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    // After JwtAuthGuard (it reads request.user): restricts an unenrolled admin
    // to the two-factor setup routes while security.adminTotpRequired is on.
    {
      provide: APP_GUARD,
      useClass: AdminTotpEnforcementGuard,
    },
  ],
})
export class AppModule {}
