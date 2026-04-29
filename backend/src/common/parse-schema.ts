import { BadRequestException } from "@nestjs/common";
import { z } from "zod";

export function parseSchema<T>(schema: z.Schema<T>, body: unknown) {
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  throw new BadRequestException(result.error.issues.map((issue) => issue.message).join("; "));
}
