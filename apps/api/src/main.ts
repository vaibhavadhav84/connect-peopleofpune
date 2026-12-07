import "reflect-metadata";
import { isIP } from "node:net";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { pino } from "pino";
import { z } from "zod";
import { HealthController, HealthState } from "./health.js";

const config = z.object({
  API_HOST: z.string().refine((value) => isIP(value) !== 0).default("127.0.0.1"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error", "fatal", "silent"]).default("info"),
});

@Module({ controllers: [HealthController], providers: [HealthState] })
class AppModule {}

const logger = pino({
  name: "people-of-pune-api",
  redact: { paths: ["authorization", "password", "accessToken", "req.headers.authorization", "req.headers.cookie"], remove: true },
});

async function main(): Promise<void> {
  const settings = config.safeParse(process.env);
  if (!settings.success) {
    const fields = settings.error.issues.map((issue) => issue.path.join("."));
    logger.fatal({ fields }, "Invalid API configuration");
    process.exitCode = 1;
    return;
  }

  const { API_HOST, API_PORT, LOG_LEVEL } = settings.data;
  logger.level = LOG_LEVEL;
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  app.enableShutdownHooks(["SIGTERM", "SIGINT"]);
  await app.listen(API_PORT, API_HOST);
  logger.info({ host: API_HOST, port: API_PORT }, "Ready to serve");
}

main().catch((error: unknown) => {
  logger.fatal({ errorType: error instanceof Error ? error.name : "UnknownError" }, "API startup failed");
  process.exitCode = 1;
});
