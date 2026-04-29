import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import * as path from "path";
import { AiRenameService } from "../ai/ai-rename.service";
import { MediaParserService } from "../media/media-parser.service";
import type { OpenListFile, ParsedMedia } from "../media/media.types";
import { OpenListService } from "../openlist/openlist.service";
import { PrismaService } from "../prisma/prisma.service";
import { TmdbService } from "../tmdb/tmdb.service";

const ACTIVE_STATUSES = ["scanning", "planning", "running", "canceling", "rollback_running"];
const MAX_SCAN_DIRECTORIES = 500;

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly openlist: OpenListService,
    private readonly parser: MediaParserService,
    private readonly tmdb: TmdbService,
    private readonly ai: AiRenameService
  ) {}

  async createTask(input: { rootPath: string; recursive: boolean }) {
    await this.assertNoActiveTask();
    const normalizedRoot = this.isMediaPath(input.rootPath)
      ? this.dirOf(input.rootPath)
      : input.rootPath;
    const task = await this.prisma.renameTask.create({
      data: { rootPath: normalizedRoot, recursive: input.recursive, status: "pending" }
    });
    if (normalizedRoot !== input.rootPath) {
      await this.log(task.id, "info", "Selected file path converted to parent directory", { inputPath: input.rootPath, rootPath: normalizedRoot });
    }
    void this.buildPlan(task.id).catch((error) => this.failTask(task.id, error));
    return task;
  }

  listTasks() {
    return this.prisma.renameTask.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
  }

  async getTask(id: string) {
    const task = await this.prisma.renameTask.findUnique({
      where: { id },
      include: { actions: { orderBy: { orderIndex: "asc" } } }
    });
    if (!task) throw new NotFoundException("Task not found");
    return task;
  }

  getLogs(taskId: string) {
    return this.prisma.taskLog.findMany({ where: { taskId }, orderBy: { createdAt: "asc" } });
  }

  async updateAction(taskId: string, actionId: string, input: { enabled?: boolean; newName?: string; newPath?: string }) {
    const task = await this.prisma.renameTask.findUnique({ where: { id: taskId } });
    if (!task) throw new NotFoundException("Task not found");
    if (!["ready", "paused", "failed"].includes(task.status)) {
      throw new BadRequestException("Only ready, paused, or failed task plans can be edited");
    }
    const action = await this.prisma.renameAction.findFirst({ where: { id: actionId, taskId } });
    if (!action) throw new NotFoundException("Action not found");
    const data: { enabled?: boolean; newName?: string; newPath?: string } = {};
    if (input.enabled !== undefined) data.enabled = input.enabled;
    if (input.newName) {
      data.newName = this.parser.sanitizeSegment(input.newName);
      data.newPath = this.joinOpenListPath(this.dirOf(action.newPath), data.newName);
    }
    if (input.newPath) data.newPath = this.normalizeOpenListPath(input.newPath);
    const updated = await this.prisma.renameAction.update({ where: { id: actionId }, data });
    await this.log(taskId, "info", "Action updated", { actionId, enabled: updated.enabled, newName: updated.newName, newPath: updated.newPath });
    return updated;
  }

  async executeTask(id: string) {
    await this.assertNoActiveTask(id);
    await this.prisma.renameTask.update({ where: { id }, data: { status: "running", startedAt: new Date() } });
    await this.log(id, "info", "Execute requested");
    void this.runTask(id).catch((error) => this.failTask(id, error));
    return this.getTask(id);
  }

  async cancelTask(id: string) {
    await this.prisma.renameTask.update({
      where: { id },
      data: { status: "canceling", interruptedAt: new Date(), interruptReason: "user canceled" }
    });
    await this.log(id, "info", "Cancel requested");
    return this.getTask(id);
  }

  async cancelActiveTask() {
    const active = await this.prisma.renameTask.findFirst({ where: { status: { in: ACTIVE_STATUSES } }, orderBy: { createdAt: "desc" } });
    if (!active) return { ok: true, message: "No active task" };
    return this.cancelTask(active.id);
  }

  async clearTaskRecords() {
    await this.prisma.$transaction([
      this.prisma.renameTask.updateMany({
        where: { status: { in: ACTIVE_STATUSES } },
        data: { status: "failed", interruptReason: "cleared by user", finishedAt: new Date() }
      }),
      this.prisma.taskLog.deleteMany(),
      this.prisma.renameAction.deleteMany(),
      this.prisma.renameTask.deleteMany()
    ]);
    return { ok: true };
  }

  async rollbackTask(id: string) {
    await this.assertNoActiveTask(id);
    await this.prisma.renameTask.update({ where: { id }, data: { status: "rollback_running" } });
    void this.runRollback(id).catch((error) => this.failTask(id, error));
    return this.getTask(id);
  }

  private async buildPlan(taskId: string) {
    const task = await this.prisma.renameTask.update({
      where: { id: taskId },
      data: { status: "scanning" }
    });
    await this.log(taskId, "info", `Scanning ${task.rootPath}`);
    const dirEntries = await this.scan(taskId, task.rootPath, task.recursive);
    await this.log(taskId, "info", "Scan completed", { directories: dirEntries.size });
    await this.prisma.renameTask.update({ where: { id: taskId }, data: { status: "planning" } });
    let orderIndex = 0;
    for (const [dir, files] of dirEntries) {
      const videoFiles = files.filter((file) => !this.parser.isDirectory(file) && this.parser.isVideo(file.name));
      await this.log(taskId, "info", `Planning directory ${dir}`, { files: files.length, videos: videoFiles.length });
      const existingNames = new Set(files.map((file) => file.name));
      for (const video of videoFiles) {
        const parsed = await this.resolveMedia(taskId, video.name, dir);
        const videoExt = path.extname(video.name);
        const targetBase = this.formatTarget(parsed, videoExt);
        if (!targetBase && parsed.mediaType === "movie") {
          await this.log(taskId, "debug", `Movie has no year, skipped for manual review ${video.name}`, { parsed });
          continue;
        }
        if (!targetBase || targetBase === video.name) {
          await this.log(taskId, "debug", `No rename target for ${video.name}`, { parsed });
          continue;
        }
        const targetDir = parsed.mediaType === "tv" ? this.tvTargetDir(task.rootPath, parsed) : dir;
        const blocked = targetDir === dir && existingNames.has(targetBase) && targetBase !== video.name;
        const videoAction = await this.prisma.renameAction.create({
          data: this.actionData(taskId, dir, targetDir, video.name, targetBase, parsed, "video", orderIndex++, blocked)
        });
        for (const subtitle of this.parser.findPairedSubtitles(video.name, files)) {
          const subtitleExt = path.extname(subtitle.name);
          const subtitleTarget = this.formatTarget(parsed, this.parser.subtitleSuffix(video.name, subtitle.name));
          if (!subtitleTarget) continue;
          const subBlocked = targetDir === dir && existingNames.has(subtitleTarget) && subtitleTarget !== subtitle.name;
          await this.prisma.renameAction.create({
            data: {
              ...this.actionData(taskId, dir, targetDir, subtitle.name, subtitleTarget, parsed, "subtitle", orderIndex++, subBlocked),
              pairedVideoActionId: videoAction.id
            }
          });
        }
      }
    }
    const counts = await this.prisma.renameAction.count({ where: { taskId } });
    await this.prisma.renameTask.update({
      where: { id: taskId },
      data: { status: "ready", totalCount: counts, plannedCount: counts }
    });
    await this.log(taskId, "info", `Plan ready with ${counts} actions`);
  }

  private async runTask(taskId: string) {
    while (true) {
      const task = await this.prisma.renameTask.findUnique({ where: { id: taskId } });
      if (!task) throw new NotFoundException("Task not found");
      if (task.status === "canceling") {
        await this.prisma.renameTask.update({ where: { id: taskId }, data: { status: "paused" } });
        return;
      }
      const actions = await this.prisma.renameAction.findMany({
        where: { taskId, status: "planned", enabled: true },
        orderBy: { orderIndex: "asc" },
        take: 25
      });
      if (!actions.length) break;
      await this.log(taskId, "info", "Executing batch", { actionCount: actions.length });
      const executable = actions.filter((action) => action.oldName !== action.newName || action.oldPath !== action.newPath);
      const byDir = new Map<string, typeof executable>();
      for (const action of executable) {
        const targetDir = this.dirOf(action.newPath);
        const key = `${action.srcDir}\n${targetDir}`;
        const items = byDir.get(key) ?? [];
        items.push(action);
        byDir.set(key, items);
      }
      for (const [key, dirActions] of byDir) {
        const [dir, targetDir] = key.split("\n");
        await this.log(taskId, "info", `Renaming directory ${dir}`, {
          targetDir,
          count: dirActions.length,
          items: dirActions.map((action) => ({ oldName: action.oldName, newName: action.newName }))
        });
        await this.prisma.renameAction.updateMany({
          where: { id: { in: dirActions.map((action) => action.id) } },
          data: { status: "running" }
        });
        try {
          if (targetDir === dir) {
            await this.openlist.batchRename(
              dir,
              dirActions.map((action) => ({ src_name: action.oldName, new_name: action.newName }))
            );
          } else {
            await this.ensureDirectory(targetDir);
            for (const action of dirActions) {
              await this.openlist.move(action.srcDir, targetDir, [action.oldName]);
              if (action.oldName !== action.newName) {
                await this.openlist.rename(this.joinOpenListPath(targetDir, action.oldName), action.newName);
              }
            }
          }
          await this.log(taskId, "info", `Rename success ${dir}`, { count: dirActions.length });
          await this.prisma.renameAction.updateMany({
            where: { id: { in: dirActions.map((action) => action.id) } },
            data: { status: "success", executedAt: new Date() }
          });
        } catch (error) {
          await this.log(taskId, "error", `Rename failed ${dir}`, { error: this.errorMessage(error), count: dirActions.length });
          await this.prisma.renameAction.updateMany({
            where: { id: { in: dirActions.map((action) => action.id) } },
            data: { status: "failed", error: this.errorMessage(error) }
          });
        }
      }
      await this.updateCounters(taskId);
    }
    await this.updateCounters(taskId);
    await this.prisma.renameTask.update({ where: { id: taskId }, data: { status: "completed", finishedAt: new Date() } });
  }

  private async runRollback(taskId: string) {
    const actions = await this.prisma.renameAction.findMany({
      where: { taskId, status: "success" },
      orderBy: { orderIndex: "desc" }
    });
    for (const action of actions) {
      await this.prisma.renameAction.update({ where: { id: action.id }, data: { status: "rollback_running" } });
      try {
        await this.log(taskId, "info", "Rollback rename", { path: action.newPath, name: action.oldName });
        const targetDir = this.dirOf(action.newPath);
        if (action.newName !== action.oldName) {
          await this.openlist.rename(action.newPath, action.oldName);
        }
        if (targetDir !== action.srcDir) {
          await this.openlist.move(targetDir, action.srcDir, [action.oldName]);
        }
        await this.prisma.renameAction.update({
          where: { id: action.id },
          data: { status: "rollback_success", rollbackAt: new Date() }
        });
      } catch (error) {
        await this.log(taskId, "error", "Rollback failed", { error: this.errorMessage(error), path: action.newPath });
        await this.prisma.renameAction.update({
          where: { id: action.id },
          data: { status: "rollback_failed", error: this.errorMessage(error), rollbackAt: new Date() }
        });
      }
      await this.updateCounters(taskId);
    }
    await this.prisma.renameTask.update({ where: { id: taskId }, data: { status: "rollback_done", finishedAt: new Date() } });
  }

  private async scan(taskId: string, rootPath: string, recursive: boolean) {
    const result = new Map<string, OpenListFile[]>();
    const walk = async (dir: string) => {
      const task = await this.prisma.renameTask.findUnique({ where: { id: taskId } });
      if (task?.status === "canceling") throw new Error("Task canceled");
      if (result.size >= MAX_SCAN_DIRECTORIES) throw new Error(`Scan stopped: directory limit ${MAX_SCAN_DIRECTORIES} reached`);
      const files = await this.openlist.list(dir);
      result.set(dir, files);
      console.log(`[task] scanned dir=${dir} count=${files.length}`);
      if (!recursive) return;
      for (const child of files.filter((file) => this.parser.isDirectory(file))) {
        await walk(this.joinOpenListPath(dir, child.name));
      }
    };
    await walk(rootPath);
    return result;
  }

  private async resolveMedia(taskId: string, name: string, dir: string) {
    const parsed = this.parser.parse(name);
    if (/剧场版|movie|movies|film/i.test(dir) && parsed.mediaType === "tv") {
      parsed.mediaType = "movie";
      parsed.season = undefined;
      parsed.episode = undefined;
      parsed.confidence = Math.min(parsed.confidence, 0.7);
      parsed.reason = `${parsed.reason}; movie folder hint`;
    }
    let aiParsed = parsed;
    try {
      if (parsed.confidence < 0.75) await this.log(taskId, "info", `AI fallback start ${name}`, { confidence: parsed.confidence });
      aiParsed = await this.ai.parseFallback(name, parsed);
      if (aiParsed.mediaType === "tv" && aiParsed.episode && !aiParsed.season) {
        aiParsed.season = 1;
        aiParsed.reason = `${aiParsed.reason}; defaulted missing season to 1`;
      }
      if (aiParsed !== parsed) await this.log(taskId, "info", `AI fallback success ${name}`, { aiParsed });
    } catch (error) {
      await this.log(taskId, "warning", `AI fallback failed ${name}`, { error: this.errorMessage(error) });
      console.warn(`[task] ai fallback failed name=${name} error=${this.errorMessage(error)}`);
    }
    try {
      await this.log(taskId, "info", `TMDB enrich start ${name}`, { mediaType: aiParsed.mediaType, title: aiParsed.title, year: aiParsed.year });
      const enriched = await this.tmdb.enrich(aiParsed, name);
      if (enriched.mediaType === "tv" && enriched.episode && !enriched.season) {
        enriched.season = 1;
        enriched.reason = `${enriched.reason}; defaulted missing season to 1`;
      }
      if (enriched !== aiParsed) await this.log(taskId, "info", `TMDB enrich success ${name}`, { title: enriched.title, year: enriched.year, tmdbId: enriched.tmdbId });
      return enriched;
    } catch (error) {
      await this.log(taskId, "warning", `TMDB enrich failed ${name}`, { error: this.errorMessage(error) });
      console.warn(`[task] tmdb enrich failed name=${name} error=${this.errorMessage(error)}`);
      return aiParsed;
    }
  }

  private formatTarget(parsed: ParsedMedia, ext: string) {
    if (parsed.mediaType === "tv" && parsed.episode) return this.parser.formatTvName({ ...parsed, season: parsed.season ?? 1, ext });
    if (parsed.mediaType === "movie" && parsed.year) return this.parser.formatMovieName({ ...parsed, ext });
    return undefined;
  }

  private actionData(taskId: string, dir: string, targetDir: string, oldName: string, newName: string, parsed: ParsedMedia, mediaType: string, orderIndex: number, blocked: boolean) {
    return {
      taskId,
      srcDir: dir,
      oldName,
      newName,
      oldPath: this.joinOpenListPath(dir, oldName),
      newPath: this.joinOpenListPath(targetDir, newName),
      mediaType,
      status: blocked ? "skipped" : "planned",
      enabled: !blocked,
      title: parsed.title,
      year: parsed.year,
      season: parsed.season,
      episode: parsed.episode,
      subtitleGroup: parsed.subtitleGroup,
      confidence: parsed.confidence,
      reason: blocked ? "target name already exists" : parsed.reason,
      error: blocked ? "target name already exists" : undefined,
      orderIndex
    };
  }

  private joinOpenListPath(dir: string, name: string) {
    return `${dir.replace(/\/$/, "")}/${name}`.replace(/^\/\//, "/");
  }

  private normalizeOpenListPath(value: string) {
    return value.startsWith("/") ? value : `/${value}`;
  }

  private dirOf(filePath: string) {
    return filePath.replace(/\/[^/]+$/, "") || "/";
  }

  private isMediaPath(filePath: string) {
    const name = filePath.split("/").pop() || filePath;
    return this.parser.isVideo(name) || this.parser.isSubtitle(name);
  }

  private tvTargetDir(rootPath: string, parsed: ParsedMedia) {
    const season = String(parsed.season ?? 1).padStart(2, "0");
    return this.joinOpenListPath(this.joinOpenListPath(rootPath, this.parser.sanitizeSegment(parsed.title)), `Season ${season}`);
  }

  private async ensureDirectory(targetDir: string) {
    const parts = targetDir.split("/").filter(Boolean);
    let current = "";
    for (const part of parts) {
      current = `${current}/${part}`;
      await this.openlist.mkdir(current);
    }
  }

  private async assertNoActiveTask(exceptId?: string) {
    const active = await this.prisma.renameTask.findFirst({
      where: { status: { in: ACTIVE_STATUSES }, id: exceptId ? { not: exceptId } : undefined }
    });
    if (active) throw new BadRequestException("Another task is active");
  }

  private async updateCounters(taskId: string) {
    const [successCount, failedCount, rollbackCount] = await Promise.all([
      this.prisma.renameAction.count({ where: { taskId, status: "success" } }),
      this.prisma.renameAction.count({ where: { taskId, status: { in: ["failed", "rollback_failed"] } } }),
      this.prisma.renameAction.count({ where: { taskId, status: "rollback_success" } })
    ]);
    await this.prisma.renameTask.update({ where: { id: taskId }, data: { successCount, failedCount, rollbackCount } });
  }

  private async failTask(taskId: string, error: unknown) {
    await this.log(taskId, "error", this.errorMessage(error));
    await this.prisma.renameTask.update({ where: { id: taskId }, data: { status: "failed", finishedAt: new Date() } });
  }

  private async log(taskId: string, level: string, message: string, context?: unknown) {
    const line = `[task:${taskId}] ${level} ${message}${context ? ` ${JSON.stringify(context)}` : ""}`;
    if (level === "error") console.error(line);
    else console.log(line);
    await this.prisma.taskLog.create({
      data: { taskId, level, message, context: context ? JSON.stringify(context) : undefined }
    });
  }

  private errorMessage(error: unknown) {
    if (error instanceof Error) return error.message;
    return String(error);
  }
}
