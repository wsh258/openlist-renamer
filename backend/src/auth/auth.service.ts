import { BadRequestException, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as crypto from "crypto";
import { promisify } from "util";
import { PrismaService } from "../prisma/prisma.service";
import { SecretService } from "../secrets/secrets.service";

const scrypt = promisify(crypto.scrypt);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly secrets: SecretService
  ) {}

  async setupRequired() {
    return (await this.prisma.user.count()) === 0;
  }

  async setup(username: string, password: string) {
    if (!(await this.setupRequired())) throw new BadRequestException("System has already been initialized");
    const user = await this.prisma.user.create({
      data: { username, passwordHash: await this.hashPassword(password) }
    });
    return this.sign(user.username, user.id);
  }

  async changePassword(username: string, password: string) {
    const existing = await this.prisma.user.findUnique({ where: { username } });
    if (!existing) throw new BadRequestException("User not found");
    await this.prisma.user.update({
      where: { id: existing.id },
      data: { passwordHash: await this.hashPassword(password) }
    });
  }

  async login(username: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { username } });
    if (!user || !(await this.verifyPassword(user.passwordHash, password))) {
      throw new UnauthorizedException("Invalid username or password");
    }
    return this.sign(user.username, user.id);
  }

  private async sign(username: string, userId?: string) {
    const user = userId ? { id: userId, username } : await this.prisma.user.findUniqueOrThrow({ where: { username } });
    return this.jwt.signAsync({ sub: user.id, username: user.username }, { secret: this.secrets.getJwtSecret() });
  }

  private async hashPassword(password: string) {
    const salt = crypto.randomBytes(16).toString("hex");
    const key = (await scrypt(password, salt, 64)) as Buffer;
    return `scrypt$${salt}$${key.toString("hex")}`;
  }

  private async verifyPassword(stored: string, password: string) {
    const [scheme, salt, keyHex] = stored.split("$");
    if (scheme !== "scrypt" || !salt || !keyHex) return false;
    const expected = Buffer.from(keyHex, "hex");
    const actual = (await scrypt(password, salt, expected.length)) as Buffer;
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  }
}
