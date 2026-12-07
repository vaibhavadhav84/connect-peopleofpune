import { defineConfig } from "prisma/config";
import { databaseUrl } from "./src/platform/database-url.js";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DIRECT_DATABASE_URL || databaseUrl() },
});
