import { Injectable } from "@nestjs/common";
import * as path from "path";
import type { OpenListFile, ParsedMedia, RenameNameInput } from "./media.types";

export const VIDEO_EXTS = [".mkv", ".mp4", ".avi", ".mov", ".ts", ".m2ts", ".flv", ".wmv", ".webm"];
export const SUBTITLE_EXTS = [".srt", ".ass", ".ssa", ".vtt", ".sub", ".idx", ".sup"];
const LANG_SUFFIX = /(\.(zh-Hans|zh-Hant|chs|cht|sc|tc|jpn|eng|jp|en|cn|gb|big5))+$/i;

@Injectable()
export class MediaParserService {
  isVideo(name: string) {
    return VIDEO_EXTS.includes(path.extname(name).toLowerCase());
  }

  isSubtitle(name: string) {
    return SUBTITLE_EXTS.includes(path.extname(name).toLowerCase());
  }

  parse(name: string): ParsedMedia {
    const ext = path.extname(name);
    const base = name.slice(0, -ext.length);
    const subtitleGroup = this.extractSubtitleGroup(base);
    const withoutLeadingGroup = base.replace(/^\[[^\]]+]/, "");
    const cleaned = this.cleanupTitle(withoutLeadingGroup);
    const tv = cleaned.match(/(.+?)[.\s_-]*S(\d{1,2})E(\d{1,3})/i)
      ?? cleaned.match(/(.+?)[.\s_-]*(?:第)?(\d{1,3})(?:集|话|話|v2)?/i);
    if (tv) {
      const isSxxExx = /S\d{1,2}E\d{1,3}/i.test(tv[0]);
      return {
        mediaType: "tv",
        title: this.cleanupTitle(tv[1]),
        season: isSxxExx ? Number(tv[2]) : 1,
        episode: Number(isSxxExx ? tv[3] : tv[2]),
        subtitleGroup,
        confidence: isSxxExx ? 0.9 : 0.72,
        reason: isSxxExx ? "matched SxxExx pattern" : "matched episode number pattern"
      };
    }
    const bracketEpisode = withoutLeadingGroup.match(/(.+?)\s*\[(\d{1,3})](?!.*\[\d{1,3}])/);
    if (bracketEpisode) {
      return {
        mediaType: "tv",
        title: this.cleanupTitle(bracketEpisode[1]),
        season: 1,
        episode: Number(bracketEpisode[2]),
        subtitleGroup,
        confidence: 0.82,
        reason: "matched anime bracket episode pattern"
      };
    }
    const movie = cleaned.match(/(.+?)[.\s_-]*(19\d{2}|20\d{2})/);
    if (movie) {
      return {
        mediaType: "movie",
        title: this.cleanupTitle(movie[1]),
        year: Number(movie[2]),
        subtitleGroup,
        confidence: 0.82,
        reason: "matched title and year"
      };
    }
    return {
      mediaType: "unknown",
      title: cleaned,
      subtitleGroup,
      confidence: 0.35,
      reason: "no reliable media pattern matched"
    };
  }

  formatTvName(input: RenameNameInput) {
    if (!input.season || !input.episode) throw new Error("season and episode are required");
    const season = String(input.season).padStart(2, "0");
    const episode = String(input.episode).padStart(2, "0");
    const group = input.subtitleGroup ? `[${this.sanitizeSegment(input.subtitleGroup)}]` : "";
    return `${this.sanitizeSegment(input.title)}S${season}E${episode}${group}${input.ext}`;
  }

  formatMovieName(input: RenameNameInput) {
    if (!input.year) throw new Error("year is required");
    const group = input.subtitleGroup ? `[${this.sanitizeSegment(input.subtitleGroup)}]` : "";
    return `${this.sanitizeSegment(input.title)}(${input.year})${group}${input.ext}`;
  }

  findPairedSubtitles(videoName: string, files: OpenListFile[]) {
    const videoExt = path.extname(videoName);
    const videoBase = videoName.slice(0, -videoExt.length);
    return files
      .filter((file) => !this.isDirectory(file) && this.isSubtitle(file.name))
      .filter((file) => {
        const ext = path.extname(file.name);
        const base = file.name.slice(0, -ext.length);
        if (base === videoBase) return true;
        if (!base.startsWith(`${videoBase}.`)) return false;
        return LANG_SUFFIX.test(base.slice(videoBase.length));
      });
  }

  subtitleSuffix(videoName: string, subtitleName: string) {
    const videoExt = path.extname(videoName);
    const videoBase = videoName.slice(0, -videoExt.length);
    const subtitleExt = path.extname(subtitleName);
    const subtitleBase = subtitleName.slice(0, -subtitleExt.length);
    if (subtitleBase === videoBase) return subtitleExt;
    if (subtitleBase.startsWith(`${videoBase}.`)) {
      return `${subtitleBase.slice(videoBase.length)}${subtitleExt}`;
    }
    return subtitleExt;
  }

  isDirectory(file: OpenListFile) {
    return file.is_dir === true || file.is_dir === 1;
  }

  sanitizeSegment(value: string) {
    return value.replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim().slice(0, 180);
  }

  private extractSubtitleGroup(base: string) {
    const match = base.match(/^\[([^\]]{2,40})]/);
    return match ? this.sanitizeSegment(match[1]) : undefined;
  }

  private cleanupTitle(value: string) {
    return this.sanitizeSegment(
      value
        .replace(/\[[^\]]*]/g, " ")
        .replace(/\b(1080p|2160p|720p|BluRay|WEB-DL|WEBRip|x264|x265|HEVC|AVC|AAC|DTS)\b/gi, " ")
        .replace(/[._-]+/g, " ")
    );
  }
}
