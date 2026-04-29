import { Body, Controller, Get, Post, Req, Res, UseGuards } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { parseSchema } from "../common/parse-schema";
import { AuthService } from "./auth.service";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { AppConfigService } from "../config/app-config.service";

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1)
});

const setupSchema = loginSchema.extend({
  openlistBaseUrl: z.string().optional(),
  openlistToken: z.string().optional(),
  tmdbAccessToken: z.string().optional(),
  tmdbLanguage: z.string().optional(),
  aiBaseUrl: z.string().optional(),
  aiApiKey: z.string().optional(),
  aiModel: z.string().optional()
});

const passwordSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1)
});

@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: AppConfigService
  ) {}

  @Get("setup-status")
  async setupStatus() {
    return { setupRequired: await this.auth.setupRequired() };
  }

  @Post("setup")
  async setup(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const input = parseSchema(setupSchema, body);
    const { username: _username, password: _password, ...config } = input;
    await this.config.updateConfig(this.removeEmptyConfig(config));
    const token = await this.auth.setup(input.username, input.password);
    this.setLoginCookie(res, token);
    return { ok: true };
  }

  @Post("login")
  async login(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const input = parseSchema(loginSchema, body);
    const token = await this.auth.login(input.username, input.password);
    this.setLoginCookie(res, token);
    return { ok: true };
  }

  @Post("logout")
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie("access_token", { path: "/" });
    return { ok: true };
  }

  @UseGuards(JwtAuthGuard)
  @Get("me")
  me(@Req() req: Request) {
    return { user: req.user };
  }

  @UseGuards(JwtAuthGuard)
  @Post("password")
  async changePassword(@Body() body: unknown) {
    const input = parseSchema(passwordSchema, body);
    await this.auth.changePassword(input.username, input.password);
    return { ok: true };
  }

  private setLoginCookie(res: Response, token: string) {
    res.cookie("access_token", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.COOKIE_SECURE === "true",
      path: "/",
      maxAge: 7 * 24 * 60 * 60 * 1000
    });
  }

  private removeEmptyConfig(input: Record<string, string | undefined>) {
    return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined && value !== ""));
  }
}
