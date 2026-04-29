import { NestFactory } from "@nestjs/core";
import * as cookieParser from "cookie-parser";
import * as express from "express";
import type { NextFunction, Request, Response } from "express";
import * as fs from "fs";
import * as path from "path";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix("api");
  app.use(cookieParser());
  app.enableCors({ origin: true, credentials: true });
  const frontendDist = findFrontendDist();
  if (fs.existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method === "GET" && !req.path.startsWith("/api")) {
        res.sendFile(path.join(frontendDist, "index.html"));
        return;
      }
      next();
    });
  }
  await app.listen(process.env.PORT ? Number(process.env.PORT) : 3000);
}

void bootstrap();

function findFrontendDist() {
  const candidates = [
    process.env.FRONTEND_DIST,
    path.resolve(process.cwd(), "../frontend-dist"),
    path.resolve(process.cwd(), "frontend/dist"),
    path.resolve(process.cwd(), "../frontend/dist")
  ].filter(Boolean) as string[];
  return candidates.find((candidate) => fs.existsSync(candidate)) || candidates[0];
}
