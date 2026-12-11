import "reflect-metadata";
import { isIP } from "node:net";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { IncomingMessage, ServerResponse } from "node:http";
import { SafetyController } from "./modules/safety/safety.controller.js";
import { SafetyService } from "./modules/safety/safety.service.js";
import { SocialService } from "./modules/social/social.service.js";
import { SocialController } from "./modules/social/social.controller.js";
import { PeopleController } from "./modules/people/people.controller.js";
import { LiveRoom } from "./modules/world/room.js";
import { VerifiedMember } from "./modules/identity/identity.js";
import { ProfilesController } from "./modules/profiles/profiles.controller.js";
import { ProfilesService } from "./modules/profiles/profiles.service.js";
import { Database } from "./platform/database.js";
import { MemberErrorFilter } from "./platform/http-errors.js";
import { pino } from "pino";
import { z } from "zod";
import { HealthController, HealthState } from "./health.js";

const config = z.object({
  API_HOST: z.string().refine((value) => isIP(value) !== 0).default("127.0.0.1"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error", "fatal", "silent"]).default("info"),
});

@Module({
  controllers: [HealthController, ProfilesController, PeopleController, SocialController,SafetyController],
  providers: [SafetyService,SocialService, LiveRoom, HealthState, Database, VerifiedMember, ProfilesService],
})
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
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: false, abortOnError: false, bodyParser: false,
  });
  app.use("/api/v1", (_req: IncomingMessage, res: ServerResponse, next: () => void) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.useBodyParser("json", { limit: "16kb" });
  app.useGlobalFilters(new MemberErrorFilter(app.getHttpAdapter(), logger));
  app.enableShutdownHooks(["SIGTERM", "SIGINT"]);
  await app.get(LiveRoom).attach(app.getHttpServer());
  await app.listen(API_PORT, API_HOST);
  logger.info({ host: API_HOST, port: API_PORT }, "Ready to serve");
}

main().catch((error: unknown) => {
  logger.fatal({ errorType: error instanceof Error ? error.name : "UnknownError" }, "API startup failed");
  process.exitCode = 1;
});
