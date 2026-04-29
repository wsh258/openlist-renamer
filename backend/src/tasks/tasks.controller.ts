import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { parseSchema } from "../common/parse-schema";
import { TasksService } from "./tasks.service";

const createTaskSchema = z.object({
  rootPath: z.string().min(1),
  recursive: z.boolean().optional().default(true)
});

const updateActionSchema = z.object({
  enabled: z.boolean().optional(),
  newName: z.string().min(1).optional(),
  newPath: z.string().min(1).optional()
});

@UseGuards(JwtAuthGuard)
@Controller("tasks")
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Post()
  create(@Body() body: unknown) {
    const input = parseSchema(createTaskSchema, body);
    return this.tasks.createTask({ rootPath: input.rootPath, recursive: input.recursive ?? true });
  }

  @Get()
  list() {
    return this.tasks.listTasks();
  }

  @Post("cancel-active")
  cancelActive() {
    return this.tasks.cancelActiveTask();
  }

  @Post("clear")
  clear() {
    return this.tasks.clearTaskRecords();
  }

  @Get(":id")
  get(@Param("id") id: string) {
    return this.tasks.getTask(id);
  }

  @Post(":id/actions/:actionId")
  updateAction(@Param("id") id: string, @Param("actionId") actionId: string, @Body() body: unknown) {
    return this.tasks.updateAction(id, actionId, parseSchema(updateActionSchema, body));
  }

  @Post(":id/execute")
  execute(@Param("id") id: string) {
    return this.tasks.executeTask(id);
  }

  @Post(":id/cancel")
  cancel(@Param("id") id: string) {
    return this.tasks.cancelTask(id);
  }

  @Post(":id/resume")
  resume(@Param("id") id: string) {
    return this.tasks.executeTask(id);
  }

  @Post(":id/rollback")
  rollback(@Param("id") id: string) {
    return this.tasks.rollbackTask(id);
  }

  @Get(":id/logs")
  logs(@Param("id") id: string) {
    return this.tasks.getLogs(id);
  }
}
