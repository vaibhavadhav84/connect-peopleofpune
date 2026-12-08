import { Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { databaseUrl } from "./database-url.js";
import { memberError } from "./errors.js";

@Injectable()
export class Database implements OnApplicationShutdown {
  private readonly client?: PrismaClient;

  constructor() {
    const url = databaseUrl();
    if (!url && process.env.SUPABASE_URL) throw new Error("Member sign-in requires a database");
    if (url) {
      this.client = new PrismaClient({
        adapter: new PrismaPg({ connectionString: url, max: 8, connectionTimeoutMillis: 2500 }, { schema: "pune" }),
      });
    }
  }

  get required() {
    if (!this.client) throw memberError(503, "UNAVAILABLE", "Member data is unavailable.");
    return this.client;
  }

  async ready(): Promise<boolean> {
    if (!this.client) return true; // The standalone foundation shell has no database.
    try {
      await this.client.profile.findFirst({ select: { memberId: true } });
      return true;
    } catch {
      return false;
    }
  }

  async onApplicationShutdown() { await this.client?.$disconnect(); }
}
