/**
 * Writes the API's OpenAPI document to `shared/openapi.json` WITHOUT a database.
 *
 *   npx ts-node --transpile-only scripts/generate-openapi.ts           # (re)write the file
 *   npx ts-node --transpile-only scripts/generate-openapi.ts --check   # exit 1 if it is stale
 *
 * How it works without MySQL: `NestFactory.create` only builds the module graph
 * and instantiates providers; it never calls `app.init()`, so no
 * `onModuleInit` hook runs (PrismaService.$connect, cron jobs, ...) and nothing
 * listens on a port. `SwaggerModule.createDocument` then reads controller
 * metadata. PrismaClient's constructor does not open a connection.
 *
 * The output is canonicalised (sorted keys) so the file only changes when the
 * API surface changes; that is what makes `--check` usable as a CI gate.
 * See docs/SHARED_PACKAGES.md.
 */
import "reflect-metadata";
import * as fs from "fs";
import * as path from "path";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";

// Throwaway values: some modules read env in constructors/factories. Nothing
// connects, so these never reach a real service.
process.env.DATABASE_URL ??= "mysql://openapi:openapi@127.0.0.1:3306/openapi_unused";
process.env.JWT_SECRET ??= "openapi-generation-only-not-a-secret-0123456789abcdef";
process.env.JWT_REFRESH_SECRET ??= "openapi-generation-only-not-a-secret-0123456789abcdef";
process.env.OPENAI_API_KEY ??= "openapi-generation-only";
process.env.NODE_ENV ??= "test";

const OUT = path.resolve(__dirname, "../../shared/openapi.json");

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    return Object.keys(o)
      .sort()
      .reduce<Record<string, unknown>>((acc, k) => {
        acc[k] = canonical(o[k]);
        return acc;
      }, {});
  }
  return value;
}

async function main() {
  const check = process.argv.includes("--check");
  // Imported late so the env defaults above are in place first.
  const { AppModule } = await import("../src/app.module");
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });

  const config = new DocumentBuilder()
    .setTitle("Montra API")
    .setDescription("Generated from the NestJS module graph. Do not edit by hand.")
    .setVersion("1.0")
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  const json = JSON.stringify(canonical(document), null, 2) + "\n";
  await app.close().catch(() => undefined);

  if (check) {
    const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
    if (current !== json) {
      console.error("shared/openapi.json is out of date. Run: (cd backend && npm run openapi:generate)");
      process.exit(1);
    }
    console.log("shared/openapi.json is up to date.");
  } else {
    fs.writeFileSync(OUT, json);
    console.log(`Wrote shared/openapi.json (${Object.keys(document.paths).length} paths).`);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
