import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { ConfigModule } from "@nestjs/config";
import { PrismaModule } from "./prisma/prisma.module";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { TradersModule } from "./traders/traders.module";
import { ProductsModule } from "./products/products.module";
import { CategoriesModule } from "./categories/categories.module";
import { OrdersModule } from "./orders/orders.module";
import { ReviewsModule } from "./reviews/reviews.module";
import { FavoritesModule } from "./favorites/favorites.module";
import { UploadModule } from "./upload/upload.module";
import { AdminModule } from "./admin/admin.module";
import { SupportModule } from "./support/support.module";
import { PaymentsModule } from "./payments/payments.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { ActivityLogsModule } from "./activity-logs/activity-logs.module";
import { BannersModule } from "./banners/banners.module";
import { ProjectsModule } from "./projects/projects.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: parseInt(process.env.RATE_LIMIT_TTL_MS || "60000", 10),
          limit: parseInt(process.env.RATE_LIMIT_LIMIT || "100", 10),
        },
      ],
    }),
    PrismaModule,
    AuthModule,
    UsersModule,
    TradersModule,
    ProductsModule,
    CategoriesModule,
    OrdersModule,
    ReviewsModule,
    FavoritesModule,
    UploadModule,
    AdminModule,
    SupportModule,
    PaymentsModule,
    NotificationsModule,
    ActivityLogsModule,
    BannersModule,
    ProjectsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
