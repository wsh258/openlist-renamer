import { Injectable } from "@nestjs/common";
import * as crypto from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { SecretService } from "../secrets/secrets.service";

const SECRET_KEYS = new Set(["openlistToken", "tmdbAccessToken", "aiApiKey"]);

@Injectable()
export class AppConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly secrets: SecretService
  ) {}

  async getValue(key: string) {
    const row = await this.prisma.appConfig.findUnique({ where: { key } });
    if (!row) return this.envFallback(key);
    return row.secret ? this.decrypt(row.value) : row.value;
  }

  async getPublicConfig() {
    const rows = await this.prisma.appConfig.findMany();
    const result: Record<string, string | boolean> = {};
    for (const row of rows) result[row.key] = row.secret ? Boolean(row.value) : row.value;
    for (const key of ["openlistBaseUrl", "tmdbLanguage", "aiBaseUrl", "aiModel"]) {
      if (!(key in result)) result[key] = this.envFallback(key) || "";
    }
    for (const key of SECRET_KEYS) if (!(key in result)) result[key] = Boolean(this.envFallback(key));
    return result;
  }

  async updateConfig(input: Record<string, string | undefined>) {
    for (const [key, raw] of Object.entries(input)) {
      if (raw === undefined) continue;
      const secret = SECRET_KEYS.has(key);
      await this.prisma.appConfig.upsert({
        where: { key },
        update: { value: secret ? this.encrypt(raw) : raw, secret },
        create: { key, value: secret ? this.encrypt(raw) : raw, secret }
      });
    }
    return this.getPublicConfig();
  }

  private envFallback(key: string) {
    const map: Record<string, string | undefined> = {
      openlistBaseUrl: process.env.OPENLIST_BASE_URL,
      openlistToken: process.env.OPENLIST_TOKEN,
      tmdbAccessToken: process.env.TMDB_ACCESS_TOKEN,
      tmdbLanguage: process.env.TMDB_LANGUAGE || "zh-CN",
      aiBaseUrl: process.env.AI_BASE_URL || "https://api.openai.com/v1",
      aiApiKey: process.env.AI_API_KEY,
      aiModel: process.env.AI_MODEL || "gpt-4.1-mini"
    };
    return map[key] || "";
  }

  private key() {
    return crypto.createHash("sha256").update(this.secrets.getAppSecret()).digest();
  }

  private encrypt(value: string) {
    if (!value) return "";
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", this.key(), iv);
    const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
    return `${iv.toString("base64")}.${cipher.getAuthTag().toString("base64")}.${encrypted.toString("base64")}`;
  }

  private decrypt(value: string) {
    if (!value) return "";
    const [ivText, tagText, encryptedText] = value.split(".");
    const decipher = crypto.createDecipheriv("aes-256-gcm", this.key(), Buffer.from(ivText, "base64"));
    decipher.setAuthTag(Buffer.from(tagText, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(encryptedText, "base64")),
      decipher.final()
    ]).toString("utf8");
  }
}
