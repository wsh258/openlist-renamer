import { BadRequestException, Injectable } from "@nestjs/common";
import axios from "axios";
import { z } from "zod";
import { AppConfigService } from "../config/app-config.service";
import type { ParsedMedia } from "../media/media.types";

const aiSchema = z.object({
  mediaType: z.enum(["movie", "tv", "unknown"]),
  title: z.string().min(1),
  year: z.number().int().optional().nullable(),
  season: z.number().int().optional().nullable(),
  episode: z.number().int().optional().nullable(),
  subtitleGroup: z.string().optional().nullable(),
  confidence: z.number().min(0).max(1),
  reason: z.string().optional()
});

export interface AiTmdbCandidate {
  id: number;
  title: string;
  originalTitle?: string;
  year?: number;
  overview?: string;
}

const tmdbCandidateSchema = z.object({
  tmdbId: z.number().int().nullable(),
  confidence: z.number().min(0).max(1),
  reason: z.string().optional()
});

@Injectable()
export class AiRenameService {
  constructor(private readonly config: AppConfigService) {}

  async testConnection() {
    const apiKey = await this.config.getValue("aiApiKey");
    if (!apiKey) throw new BadRequestException("AI Key 未配置");
    const baseUrl = this.normalizeBaseUrl((await this.config.getValue("aiBaseUrl")) || "https://api.openai.com/v1");
    const model = (await this.config.getValue("aiModel")) || "gpt-4.1-mini";
    try {
      const response = await axios.post(
        `${baseUrl}/chat/completions`,
        {
          model,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: "Return only JSON." },
            { role: "user", content: "{\"ok\":true}" }
          ]
        },
        { headers: { Authorization: `Bearer ${apiKey}` }, timeout: 30000 }
      );
      return { ok: true, model, responseId: response.data?.id ?? null };
    } catch (error: any) {
      throw new BadRequestException(this.formatAiError(error));
    }
  }

  async parseFallback(originalName: string, parsed: ParsedMedia): Promise<ParsedMedia> {
    if (parsed.confidence >= 0.75) return parsed;
    const apiKey = await this.config.getValue("aiApiKey");
    if (!apiKey) return parsed;
    const baseUrl = this.normalizeBaseUrl((await this.config.getValue("aiBaseUrl")) || "https://api.openai.com/v1");
    const model = (await this.config.getValue("aiModel")) || "gpt-4.1-mini";
    const response = await axios.post(
      `${baseUrl}/chat/completions`,
      {
        model,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "你是影视文件名解析器。只返回 JSON。不要编造不存在的信息。字段包括 mediaType(movie/tv/unknown), title, year, season, episode, subtitleGroup, confidence, reason。"
          },
          { role: "user", content: JSON.stringify({ originalName }) }
        ]
      },
      { headers: { Authorization: `Bearer ${apiKey}` }, timeout: 30000 }
    );
    const content = response.data?.choices?.[0]?.message?.content;
    const result = aiSchema.parse(JSON.parse(content));
    return {
      mediaType: result.mediaType,
      title: result.title,
      year: result.year ?? undefined,
      season: result.season ?? undefined,
      episode: result.episode ?? undefined,
      subtitleGroup: result.subtitleGroup ?? parsed.subtitleGroup,
      confidence: result.confidence,
      reason: result.reason || "ai fallback parsed"
    };
  }

  async selectTmdbCandidate(input: {
    originalName: string;
    parsed: ParsedMedia;
    candidates: AiTmdbCandidate[];
  }): Promise<{ tmdbId?: number; confidence: number; reason: string } | undefined> {
    const apiKey = await this.config.getValue("aiApiKey");
    if (!apiKey || input.candidates.length === 0) return undefined;
    const baseUrl = this.normalizeBaseUrl((await this.config.getValue("aiBaseUrl")) || "https://api.openai.com/v1");
    const model = (await this.config.getValue("aiModel")) || "gpt-4.1-mini";
    const response = await axios.post(
      `${baseUrl}/chat/completions`,
      {
        model,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You match media filenames to TMDB search candidates. Return only JSON with tmdbId, confidence, reason. Use null tmdbId if no candidate matches. If the filename or parsed result has a movie year, do not select a candidate with a different year."
          },
          {
            role: "user",
            content: JSON.stringify({
              originalName: input.originalName,
              parsed: input.parsed,
              candidates: input.candidates
            })
          }
        ]
      },
      { headers: { Authorization: `Bearer ${apiKey}` }, timeout: 30000 }
    );
    const content = response.data?.choices?.[0]?.message?.content;
    const result = tmdbCandidateSchema.parse(JSON.parse(content));
    return {
      tmdbId: result.tmdbId ?? undefined,
      confidence: result.confidence,
      reason: result.reason || "ai selected tmdb candidate"
    };
  }

  private normalizeBaseUrl(value: string) {
    if (!/^https?:\/\//i.test(value)) throw new BadRequestException("AI Base URL 必须以 http:// 或 https:// 开头");
    return value.replace(/\/$/, "");
  }

  private formatAiError(error: any) {
    if (error.code === "ECONNABORTED") return "AI 测试超时：请检查 Base URL、网络代理或模型服务是否可访问";
    return error.response?.data?.error?.message || error.response?.data?.message || error.message || "AI 请求失败";
  }
}
