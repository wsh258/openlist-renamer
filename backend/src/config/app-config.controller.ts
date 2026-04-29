import { BadRequestException, Body, Controller, Get, Post, Put, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { AiRenameService } from "../ai/ai-rename.service";
import { parseSchema } from "../common/parse-schema";
import { OpenListService } from "../openlist/openlist.service";
import { TmdbService } from "../tmdb/tmdb.service";
import { AppConfigService } from "./app-config.service";

const openListSchema = z.object({
  openlistBaseUrl: z.string().trim().min(1),
  openlistToken: z.string().optional()
});

const tmdbSchema = z.object({
  tmdbAccessToken: z.string().optional(),
  tmdbLanguage: z.string().optional()
});

const aiSchema = z.object({
  aiBaseUrl: z.string().trim().min(1),
  aiApiKey: z.string().optional(),
  aiModel: z.string().trim().min(1)
});

@UseGuards(JwtAuthGuard)
@Controller("config")
export class AppConfigController {
  constructor(
    private readonly config: AppConfigService,
    private readonly openlist: OpenListService,
    private readonly tmdb: TmdbService,
    private readonly ai: AiRenameService
  ) {}

  @Get()
  getConfig() {
    return this.config.getPublicConfig();
  }

  @Put()
  updateConfig(@Body() body: Record<string, string | undefined>) {
    return this.config.updateConfig(this.removeEmptySecrets(body));
  }

  @Put("openlist")
  updateOpenList(@Body() body: unknown) {
    const input = parseSchema(openListSchema, body);
    this.assertHttpUrl(input.openlistBaseUrl, "OpenList 地址");
    return this.config.updateConfig(this.removeEmptySecrets(input));
  }

  @Put("tmdb")
  updateTmdb(@Body() body: unknown) {
    const input = parseSchema(tmdbSchema, body);
    return this.config.updateConfig(this.removeEmptySecrets(input));
  }

  @Put("ai")
  updateAi(@Body() body: unknown) {
    const input = parseSchema(aiSchema, body);
    this.assertHttpUrl(input.aiBaseUrl, "AI Base URL");
    return this.config.updateConfig(this.removeEmptySecrets(input));
  }

  @Post("openlist/test")
  testOpenList() {
    return this.openlist.testConnection();
  }

  @Post("tmdb/test")
  testTmdb() {
    return this.tmdb.testConnection();
  }

  @Post("ai/test")
  testAi() {
    return this.ai.testConnection();
  }

  @Post("openai/test")
  testOpenAiAlias() {
    return this.ai.testConnection();
  }

  private removeEmptySecrets(input: Record<string, string | undefined>) {
    const secretKeys = new Set(["openlistToken", "tmdbAccessToken", "aiApiKey"]);
    return Object.fromEntries(Object.entries(input).filter(([key, value]) => value !== undefined && (!secretKeys.has(key) || value !== "")));
  }

  private assertHttpUrl(value: string, label: string) {
    if (!/^https?:\/\//i.test(value)) {
      throw new BadRequestException(`${label} 必须以 http:// 或 https:// 开头`);
    }
    try {
      new URL(value);
    } catch {
      throw new BadRequestException(`${label} 不是合法 URL`);
    }
  }
}
