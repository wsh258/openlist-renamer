import { Injectable, OnModuleInit } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

@Injectable()
export class DatabaseBootstrapService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "User" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "username" TEXT NOT NULL,
        "passwordHash" TEXT NOT NULL,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL
      );
    `);
    await this.prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "User_username_key" ON "User"("username");`);

    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "AppConfig" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "key" TEXT NOT NULL,
        "value" TEXT NOT NULL,
        "secret" BOOLEAN NOT NULL DEFAULT false,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL
      );
    `);
    await this.prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "AppConfig_key_key" ON "AppConfig"("key");`);

    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "OpenListConnection" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "name" TEXT NOT NULL,
        "baseUrl" TEXT NOT NULL,
        "token" TEXT NOT NULL,
        "enabled" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL
      );
    `);

    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "RenameTask" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "rootPath" TEXT NOT NULL,
        "status" TEXT NOT NULL,
        "recursive" BOOLEAN NOT NULL DEFAULT true,
        "totalCount" INTEGER NOT NULL DEFAULT 0,
        "plannedCount" INTEGER NOT NULL DEFAULT 0,
        "successCount" INTEGER NOT NULL DEFAULT 0,
        "failedCount" INTEGER NOT NULL DEFAULT 0,
        "rollbackCount" INTEGER NOT NULL DEFAULT 0,
        "interruptReason" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "startedAt" DATETIME,
        "finishedAt" DATETIME,
        "interruptedAt" DATETIME
      );
    `);

    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "RenameAction" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "taskId" TEXT NOT NULL,
        "srcDir" TEXT NOT NULL,
        "oldName" TEXT NOT NULL,
        "newName" TEXT NOT NULL,
        "oldPath" TEXT NOT NULL,
        "newPath" TEXT NOT NULL,
        "mediaType" TEXT NOT NULL,
        "status" TEXT NOT NULL,
        "enabled" BOOLEAN NOT NULL DEFAULT true,
        "tmdbId" INTEGER,
        "tmdbType" TEXT,
        "title" TEXT,
        "year" INTEGER,
        "season" INTEGER,
        "episode" INTEGER,
        "subtitleGroup" TEXT,
        "confidence" REAL,
        "reason" TEXT,
        "error" TEXT,
        "pairedVideoActionId" TEXT,
        "orderIndex" INTEGER NOT NULL,
        "executedAt" DATETIME,
        "rollbackAt" DATETIME,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL,
        CONSTRAINT "RenameAction_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "RenameTask" ("id") ON DELETE CASCADE ON UPDATE CASCADE
      );
    `);
    await this.prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "RenameAction_taskId_idx" ON "RenameAction"("taskId");`);
    await this.prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "RenameAction_status_idx" ON "RenameAction"("status");`);
    await this.prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "RenameAction_oldPath_idx" ON "RenameAction"("oldPath");`);
    await this.prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "RenameAction_newPath_idx" ON "RenameAction"("newPath");`);
    await this.addColumnIfMissing("RenameAction", "enabled", "BOOLEAN NOT NULL DEFAULT true");

    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "TaskLog" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "taskId" TEXT NOT NULL,
        "level" TEXT NOT NULL,
        "message" TEXT NOT NULL,
        "context" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "TaskLog_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "RenameTask" ("id") ON DELETE CASCADE ON UPDATE CASCADE
      );
    `);
    await this.prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "TaskLog_taskId_idx" ON "TaskLog"("taskId");`);

    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "TaskLock" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "taskId" TEXT NOT NULL,
        "rootPath" TEXT NOT NULL,
        "lockedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
  }

  private async addColumnIfMissing(table: string, column: string, definition: string) {
    const columns = await this.prisma.$queryRawUnsafe<Array<{ name: string }>>(`PRAGMA table_info("${table}")`);
    if (!columns.some((item) => item.name === column)) {
      await this.prisma.$executeRawUnsafe(`ALTER TABLE "${table}" ADD COLUMN "${column}" ${definition}`);
    }
  }
}
