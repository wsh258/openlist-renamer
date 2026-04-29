import { Module } from "@nestjs/common";
import { ConfigModule as NestConfigModule } from "@nestjs/config";
import { AuthModule } from "./auth/auth.module";
import { AppConfigModule } from "./config/app-config.module";
import { HealthController } from "./health.controller";
import { OpenListModule } from "./openlist/openlist.module";
import { PrismaModule } from "./prisma/prisma.module";
import { SecretsModule } from "./secrets/secrets.module";
import { TasksModule } from "./tasks/tasks.module";

@Module({
  imports: [
    NestConfigModule.forRoot({ isGlobal: true }),
    SecretsModule,
    PrismaModule,
    AuthModule,
    AppConfigModule,
    OpenListModule,
    TasksModule
  ],
  controllers: [HealthController]
})
export class AppModule {}
