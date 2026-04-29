import { Injectable, OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import * as fs from "fs";
import * as path from "path";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  async onModuleInit() {
    this.ensureSqliteDirectory();
    await this.$connect();
  }

  private ensureSqliteDirectory() {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl?.startsWith("file:")) return;
    const dbPath = databaseUrl.slice("file:".length);
    const dir = path.dirname(path.isAbsolute(dbPath) ? dbPath : path.resolve(process.cwd(), dbPath));
    fs.mkdirSync(dir, { recursive: true });
  }
}
