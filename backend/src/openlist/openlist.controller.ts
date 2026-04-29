import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { OpenListService } from "./openlist.service";

@UseGuards(JwtAuthGuard)
@Controller("openlist")
export class OpenListController {
  constructor(private readonly openlist: OpenListService) {}

  @Get("browse")
  browse(@Query("path") path = "/") {
    return this.openlist.list(path);
  }
}
