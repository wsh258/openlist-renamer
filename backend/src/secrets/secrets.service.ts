import { Injectable } from "@nestjs/common";
import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";

@Injectable()
export class SecretService {
  getJwtSecret() {
    return process.env.JWT_SECRET || this.getOrCreateFileSecret("jwt.secret");
  }

  getAppSecret() {
    return process.env.APP_SECRET || this.getOrCreateFileSecret("app.secret");
  }

  private getOrCreateFileSecret(fileName: string) {
    const dir = this.dataDir();
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, fileName);
    if (fs.existsSync(filePath)) return fs.readFileSync(filePath, "utf8").trim();
    const value = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(filePath, value, { encoding: "utf8", mode: 0o600 });
    return value;
  }

  private dataDir() {
    const databaseUrl = process.env.DATABASE_URL || "file:./data/app.db";
    if (databaseUrl.startsWith("file:")) {
      const dbPath = databaseUrl.slice("file:".length);
      return path.dirname(path.isAbsolute(dbPath) ? dbPath : path.resolve(process.cwd(), dbPath));
    }
    return path.resolve(process.cwd(), "data");
  }
}
