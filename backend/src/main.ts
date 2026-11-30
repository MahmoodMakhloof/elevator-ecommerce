import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { join } from "path";
import { existsSync } from "fs";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { StorageService } from "./storage/storage.service";
import { configureApp } from "./common/configure-app";
import { originCheckMiddleware } from "./common/origin-check.middleware";
import { MonitoringLogger, initMonitoring } from "./monitoring/monitoring";

// Use require for compression to handle CommonJS module
const compression = require("compression");

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // Same levels as before; error lines are also reported when SENTRY_DSN is set.
    logger: new MonitoringLogger(['error', 'warn', 'log']),
    // Keep the raw request bytes on req.rawBody (in addition to the parsed
    // body) so the WhatsApp webhook can verify Meta's signature. Parsing and the
    // default size limits are unchanged.
    rawBody: true,
    // Only JSON (and multipart via multer) is accepted. Nothing posts
    // urlencoded forms, and dropping that parser removes the classic
    // "simple request" CSRF body type entirely.
    bodyParser: false,
  });
  // Error reporting (no-op unless SENTRY_DSN is set; see docs/MONITORING.md).
  if (initMonitoring()) console.log("🛰️  Error reporting enabled (SENTRY_DSN)");

  // Re-register JSON parsing (same defaults as Nest's built-in; rawBody is
  // honoured from the option above).
  app.useBodyParser("json");

  // Security
  app.use(
    helmet({
      // Always cross-origin. The storefront (montralift.com) embeds product
      // images and brand logos served by this API host (api.montralift.com),
      // a different origin; browsers enforce CORP on <img>, so "same-origin"
      // blocked every image — staging, which runs NODE_ENV=production, was
      // already broken this way. Cookies are SameSite and JSON is behind CORS,
      // so relaxing CORP does not expose authenticated responses.
      crossOriginResourcePolicy: { policy: "cross-origin" },
      crossOriginEmbedderPolicy: false,
    })
  );
  app.use(compression());

  // CORS
  // Support multiple origins (comma-separated) and localhost/127.0.0.1 by default
  const corsOriginsEnv =
    process.env.CORS_ORIGINS ||
    process.env.CORS_ORIGIN ||
    "http://localhost:3001,http://127.0.0.1:3001,http://localhost:3002,http://127.0.0.1:3002,http://localhost:3003,http://127.0.0.1:3003,http://localhost:3000,http://127.0.0.1:3000";
  
  // Handle wildcard "*" for development
  const allowAllOrigins = corsOriginsEnv.trim() === "*";
  
  // Start with provided origins (comma-separated)
  const baseOrigins = allowAllOrigins
    ? []
    : corsOriginsEnv
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

  // Expand localhost <-> 127.0.0.1 equivalents to avoid common dev mismatches
  const expanded = new Set<string>();
  for (const origin of baseOrigins) {
    expanded.add(origin);
    try {
      const u = new URL(origin);
      const proto = u.protocol; // include trailing ':' from URL, so keep as-is when reconstructing
      const protocol = proto.endsWith(":") ? proto.slice(0, -1) : proto;
      const port = u.port ? `:${u.port}` : "";
      if (u.hostname === "localhost") {
        expanded.add(`${protocol}://127.0.0.1${port}`);
      }
      if (u.hostname === "127.0.0.1") {
        expanded.add(`${protocol}://localhost${port}`);
      }
    } catch (_) {
      // Ignore malformed entries
    }
  }
  const allowedOrigins = Array.from(expanded);

  // Log allowed origins for debugging
  if (allowAllOrigins) {
    console.warn(
      "🌐 CORS: Allowing all origins (*) — credentials are DISABLED in this mode. " +
        "Set CORS_ORIGINS to an explicit allow-list to use cookie/credentialed requests."
    );
  } else {
    console.log("🌐 Allowed CORS origins:", allowedOrigins);
  }

  app.enableCors({
    origin: (origin, callback) => {
      // Allow all origins if CORS_ORIGINS is "*"
      if (allowAllOrigins) {
        return callback(null, true);
      }
      // No Origin header: not a browser cross-origin request. This covers the
      // Next.js SSR layer fetching server-to-server, container healthchecks,
      // and uptime monitors. Let it through *without* CORS headers rather than
      // throwing — `callback(null, false)` omits Access-Control-Allow-Origin,
      // so a browser still cannot read the response cross-origin.
      //
      // Throwing here 500s every SSR fetch, which silently emptied the
      // homepage in production (2026-07-20). CSRF is covered by the auth
      // cookie being httpOnly + sameSite=strict, not by this check.
      if (!origin) {
        return callback(null, false);
      }
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      console.warn(`⚠️ CORS blocked origin: ${origin}`);
      console.warn(`   Allowed origins: ${allowedOrigins.join(", ")}`);
      return callback(new Error(`Not allowed by CORS: ${origin}`), false);
    },
    // SECURITY: reflecting an arbitrary Origin (the `*` mode) together with
    // Access-Control-Allow-Credentials lets any site make credentialed
    // cross-origin requests and read the responses. Only enable credentials
    // when origins are pinned to an explicit allow-list.
    credentials: !allowAllOrigins,
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Accept",
      "X-Requested-With",
      "x-fawry-signature",
      // Names which dashboard the request came from, so the API reads that
      // app's session cookie instead of whichever one was written last.
      "X-Montra-App",
    ],
    optionsSuccessStatus: 204,
  });

  // Global prefix, validation pipe, exception filter, trust proxy (shared
  // with the e2e factory)
  configureApp(app);

  // CSRF defence in depth: cookie-authenticated writes must come from an
  // allow-listed Origin/Referer. Runs after cookie-parser (configureApp).
  // In "*" mode credentials are disabled, so there is nothing to protect.
  if (!allowAllOrigins) {
    app.use(originCheckMiddleware(allowedOrigins));
  }

  // Swagger Documentation
  // SECURITY: Don't expose the full API surface in production by default. Enable
  // only outside production, or explicitly via ENABLE_SWAGGER=true (e.g. behind
  // an authenticated staging environment).
  const enableSwagger = process.env.ENABLE_SWAGGER === "true";

  if (enableSwagger) {
    const config = new DocumentBuilder()
      .setTitle("Elevator Marketplace API")
      .setDescription("Multi-vendor marketplace API for elevator spare parts")
      .setVersion("1.0")
      .addBearerAuth()
      .addTag("auth", "Authentication endpoints")
      .addTag("users", "User management")
      .addTag("traders", "Trader/Vendor management")
      .addTag("items", "Item management")
      .addTag("listings", "Supplier listing management")
      .addTag("categories", "Category management")
      .addTag("orders", "Order management")
      .addTag("reviews", "Reviews and ratings")
      .addTag("favorites", "Wishlist/Favorites")
      .addTag("admin", "Admin panel")
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup("api-docs", app, document);
    console.log("📚 Swagger docs enabled at /api-docs");
  } else {
    console.log("🔒 Swagger docs disabled in production (set ENABLE_SWAGGER=true to enable)");
  }

  const port = process.env.PORT || 4422;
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

  // Files moved to object storage (STORAGE_DRIVER=s3): an old /uploads/... URL
  // still stored in the database (product images, blog posts) that is not on
  // this disk any more is sent to the same path on the CDN domain.
  const storage = app.get(StorageService);
  if (storage.driver === "s3") {
    app.use("/uploads", (req: { method: string; path: string }, res: { redirect: (status: number, url: string) => void }, next: () => void) => {
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      const target = storage.legacyPublicUrl(req.path);
      if (!target) return next();
      res.redirect(301, target);
    });
    console.log(`✅ Uploads in object storage, served from ${storage.config.publicBaseUrl}`);
  }

  await app.listen(port, '0.0.0.0');

  console.log(`🚀 Application is running on: http://0.0.0.0:${port}`);
  if (enableSwagger) {
    console.log(
      `📚 Swagger docs available at: http://localhost:${port}/api-docs`
    );
  }
}

bootstrap();
