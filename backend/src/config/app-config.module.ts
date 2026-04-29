import { Module } from "@nestjs/common";
import { AiRenameService } from "../ai/ai-rename.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { OpenListService } from "../openlist/openlist.service";
import { TmdbService } from "../tmdb/tmdb.service";
import { AppConfigController } from "./app-config.controller";
import { AppConfigService } from "./app-config.service";

@Module({
  controllers: [AppConfigController],
  providers: [AppConfigService, JwtAuthGuard, OpenListService, TmdbService, AiRenameService],
  exports: [AppConfigService]
})
export class AppConfigModule {}
