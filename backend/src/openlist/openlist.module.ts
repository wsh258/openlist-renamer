import { Module } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { AppConfigModule } from "../config/app-config.module";
import { OpenListController } from "./openlist.controller";
import { OpenListService } from "./openlist.service";

@Module({
  imports: [AppConfigModule],
  controllers: [OpenListController],
  providers: [OpenListService, JwtAuthGuard],
  exports: [OpenListService]
})
export class OpenListModule {}
