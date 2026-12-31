import { PriorityLevel, SchemeStatus, TaskStatus } from "@prisma/client";
import { z } from "zod";

const date = z.union([z.literal(""), z.iso.date()]).transform(
  (value) => value ? new Date(`${value}T00:00:00.000Z`) : null
);

function optionalText(max: number) {
  return z.string().trim().max(max).transform((value) => value || null);
}

export const schemeInput = z.object({
  code: z.string().trim().min(1).max(50),
  title: z.string().trim().min(1).max(255),
  category: z.string().trim().min(1).max(120),
  wing: optionalText(120).optional(),
  district: optionalText(120),
  focalPerson: optionalText(120).optional(),
  focalContact: optionalText(120).optional(),
  approvedCost: z.string().trim().regex(/^\d{1,16}(\.\d{1,2})?$/),
  startDate: date,
  targetEndDate: date,
  status: z.enum(SchemeStatus),
  feedback: optionalText(2000).optional(),
  description: optionalText(5000),
}).refine(
  ({ startDate, targetEndDate }) => !startDate || !targetEndDate || startDate <= targetEndDate,
  { error: "The target end date must be on or after the start date." }
);

export const taskInput = z.object({
  title: z.string().trim().min(1).max(255),
  description: optionalText(5000),
  status: z.enum(TaskStatus),
  priority: z.enum(PriorityLevel).default("MEDIUM"),
  feedback: optionalText(2000).optional(),
  dueDate: date,
  assigneeId: optionalText(100),
});

export const taskPageSize = 25;
export const taskFilters = ["ALL", ...Object.values(TaskStatus)] as const;
