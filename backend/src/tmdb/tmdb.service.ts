import { BadRequestException, Injectable } from "@nestjs/common";
import axios from "axios";
import { AiRenameService, type AiTmdbCandidate } from "../ai/ai-rename.service";
import { AppConfigService } from "../config/app-config.service";
import type { ParsedMedia } from "../media/media.types";

interface TmdbSearchResult {
  id: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  overview?: string;
}

@Injectable()
export class TmdbService {
  constructor(
    private readonly config: AppConfigService,
    private readonly ai: AiRenameService
  ) {}

  async testConnection() {
    const token = await this.config.getValue("tmdbAccessToken");
    if (!token) throw new BadRequestException("TMDB Token/API Key 未配置");
    try {
      const response = await axios.get("https://api.themoviedb.org/3/authentication", {
        ...this.authRequest(token),
        timeout: 15000
      });
      return { ok: true, success: response.data?.success === true };
    } catch (error: any) {
      throw new BadRequestException(this.formatTmdbError(error));
    }
  }

  async enrich(parsed: ParsedMedia, originalName?: string): Promise<ParsedMedia & { tmdbId?: number; tmdbType?: string }> {
    const token = await this.config.getValue("tmdbAccessToken");
    if (!token || parsed.mediaType === "unknown") return parsed;
    const language = (await this.config.getValue("tmdbLanguage")) || "zh-CN";
    const isMovie = parsed.mediaType === "movie";
    const endpoint = isMovie ? "search/movie" : "search/tv";
    const params: Record<string, string | number | boolean> = {
      query: parsed.title,
      language,
      include_adult: false
    };
    if (isMovie && parsed.year) params.year = parsed.year;
    if (!isMovie && parsed.year) params.first_air_date_year = parsed.year;
    const auth = this.authRequest(token);
    const response = await axios.get(`https://api.themoviedb.org/3/${endpoint}`, {
      params: { ...params, ...(auth.params ?? {}) },
      headers: auth.headers,
      timeout: 15000
    });
    const results = this.validResults(response.data?.results);
    const candidates = isMovie && parsed.year
      ? results.filter((result) => this.resultYear(result) === parsed.year)
      : results;
    if (isMovie && parsed.year && candidates.length === 0) return parsed;
    const match = await this.pickMatch(parsed, candidates, isMovie, originalName);
    if (!match) return parsed;
    const title = this.resultTitle(match) || parsed.title;
    const date = this.resultDate(match);
    return {
      ...parsed,
      title,
      year: parsed.year || (date ? Number(date.slice(0, 4)) : undefined),
      confidence: Math.max(parsed.confidence, 0.9),
      reason: `${parsed.reason}; tmdb matched`,
      tmdbId: match.id,
      tmdbType: isMovie ? "movie" : "tv"
    };
  }

  private validResults(results: unknown): TmdbSearchResult[] {
    return Array.isArray(results)
      ? results.filter((result): result is TmdbSearchResult => Boolean(result) && typeof result === "object" && typeof (result as TmdbSearchResult).id === "number").slice(0, 8)
      : [];
  }

  private async pickMatch(parsed: ParsedMedia, candidates: TmdbSearchResult[], isMovie: boolean, originalName?: string) {
    if (candidates.length === 0) return undefined;
    const exactMatches = candidates.filter((candidate) => this.normalizedTitles(candidate).includes(this.normalizeTitle(parsed.title)));
    if (exactMatches.length === 1) return exactMatches[0];
    if (candidates.length === 1 && (isMovie ? Boolean(parsed.year) : exactMatches.length === 1)) return candidates[0];
    const aiChoice = await this.ai.selectTmdbCandidate({
      originalName: originalName || parsed.title,
      parsed,
      candidates: candidates.map((candidate): AiTmdbCandidate => ({
        id: candidate.id,
        title: this.resultTitle(candidate) || parsed.title,
        originalTitle: candidate.original_title || candidate.original_name,
        year: this.resultYear(candidate),
        overview: candidate.overview
      }))
    });
    if (!aiChoice?.tmdbId || aiChoice.confidence < 0.65) return undefined;
    if (isMovie && parsed.year) {
      const selected = candidates.find((candidate) => candidate.id === aiChoice.tmdbId && this.resultYear(candidate) === parsed.year);
      return selected;
    }
    return candidates.find((candidate) => candidate.id === aiChoice.tmdbId);
  }

  private resultTitle(result: TmdbSearchResult) {
    return result.title || result.name || result.original_title || result.original_name;
  }

  private resultDate(result: TmdbSearchResult) {
    return result.release_date || result.first_air_date || "";
  }

  private resultYear(result: TmdbSearchResult) {
    const date = this.resultDate(result);
    return date ? Number(date.slice(0, 4)) : undefined;
  }

  private normalizedTitles(result: TmdbSearchResult) {
    return [result.title, result.name, result.original_title, result.original_name]
      .filter((value): value is string => Boolean(value))
      .map((value) => this.normalizeTitle(value));
  }

  private normalizeTitle(value: string) {
    return value.toLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu, "");
  }

  private authRequest(tokenOrKey: string) {
    const value = tokenOrKey.trim();
    if (!value) return {};
    if (value.startsWith("eyJ") || value.includes(".")) {
      return { headers: { Authorization: `Bearer ${value.replace(/^Bearer\s+/i, "")}` } };
    }
    return { params: { api_key: value } };
  }

  private formatTmdbError(error: any) {
    const data = error.response?.data;
    if (error.response?.status === 401) {
      return data?.status_message || "TMDB 认证失败：请填写 API Read Access Token，或填写 v3 API Key";
    }
    return data?.status_message || error.message || "TMDB 请求失败";
  }
}
