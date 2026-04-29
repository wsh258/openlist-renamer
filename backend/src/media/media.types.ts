export type MediaKind = "movie" | "tv" | "subtitle" | "unknown";

export interface OpenListFile {
  name: string;
  path?: string;
  is_dir: boolean | number;
  size?: number;
}

export interface ParsedMedia {
  mediaType: MediaKind;
  title: string;
  year?: number;
  season?: number;
  episode?: number;
  subtitleGroup?: string;
  confidence: number;
  reason: string;
}

export interface RenameNameInput {
  title: string;
  year?: number;
  season?: number;
  episode?: number;
  subtitleGroup?: string;
  ext: string;
}
