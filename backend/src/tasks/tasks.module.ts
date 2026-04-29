import { Module } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { AiRenameService } from "../ai/ai-rename.service";
import { AppConfigModule } from "../config/app-config.module";
import { MediaParserService } from "../media/media-parser.service";
import { OpenListModule } from "../openlist/openlist.module";
import { TmdbService } from "../tmdb/tmdb.service";
import { TasksController } from "./tasks.controller";
import { TasksService } from "./tasks.service";

@Module({
  imports: [OpenListModule, AppConfigModule],
  controllers: [TasksController],
  providers: [TasksService, MediaParserService, TmdbService, AiRenameService, JwtAuthGuard]
})
export class TasksModule {}
