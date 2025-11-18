import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import { NestExpressApplication } from "@nestjs/platform-express";
import { join } from "path";
import { existsSync } from "fs";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import helmet from "helmet";
import { AppModule } from "./app.module";

// Use require for compression to handle CommonJS module
const compression = require("compression");

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Security
  app.use(helmet());
  app.use(compression());

  // CORS
  app.enableCors({
    origin: process.env.CORS_ORIGIN || "http://localhost:3001",
    credentials: true,
  });

  // Global prefix
  app.setGlobalPrefix(process.env.API_PREFIX || "api/v1");

  // Validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    })
  );

  // Swagger Documentation
  const config = new DocumentBuilder()
    .setTitle("Elevator Marketplace API")
    .setDescription("Multi-vendor marketplace API for elevator spare parts")
    .setVersion("1.0")
    .addBearerAuth()
    .addTag("auth", "Authentication endpoints")
    .addTag("users", "User management")
    .addTag("traders", "Trader/Vendor management")
    .addTag("products", "Product management")
    .addTag("categories", "Category management")
    .addTag("orders", "Order management")
    .addTag("reviews", "Reviews and ratings")
    .addTag("favorites", "Wishlist/Favorites")
    .addTag("admin", "Admin panel")
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup("api-docs", app, document);

  const port = process.env.PORT || 3000;
  // Serve static uploads directory at /uploads.
  // The uploads folder may live in different places depending on how the app is started:
  // - During local dev the working directory is the backend folder: <repo>/backend/uploads
  // - When started from project root the folder may be <repo>/uploads
  // - After build (dist) __dirname is inside dist/src, so check parent locations as well
  const candidates = [
    join(process.cwd(), "uploads"), // e.g. repo/uploads when started from repo root
    join(process.cwd(), "backend", "uploads"), // e.g. repo/backend/uploads when started from repo root
    join(__dirname, "..", "uploads"), // e.g. dist/src/../uploads
    join(__dirname, "..", "..", "uploads"), // e.g. dist/../uploads
  ];

  const uploadsPath = candidates.find((p) => existsSync(p));

  if (uploadsPath) {
    app.useStaticAssets(uploadsPath, {
      prefix: "/uploads",
    });
    console.log(`✅ Serving uploads from: ${uploadsPath}`);
  } else {
    console.warn(
      "⚠️ No uploads directory found. Static /uploads will return 404 until an uploads folder exists at one of: " +
        candidates.join(", ")
    );
  }

  await app.listen(port);

  console.log(`🚀 Application is running on: http://localhost:${port}`);
  console.log(
    `📚 Swagger docs available at: http://localhost:${port}/api-docs`
  );
}

bootstrap();
