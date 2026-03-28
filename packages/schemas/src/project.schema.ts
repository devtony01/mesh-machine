import { z } from 'zod';

import { ProjectStatus } from 'enums';

import dbSchema from './db.schema';

export const projectStatusSchema = z.enum(ProjectStatus);

const trimmedOptionalText = z
  .string()
  .trim()
  .max(500, 'Description must be less than 500 characters.')
  .transform((value) => (value.length ? value : null))
  .optional()
  .nullable();

export const projectSchema = dbSchema.extend({
  userId: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(1, 'Project name is required')
    .max(128, 'Project name must be less than 128 characters.')
    .optional(),
  description: trimmedOptionalText,
  status: projectStatusSchema.default(ProjectStatus.Active),
  thumbnailUrl: z.string().optional().nullable(),
  latestJobId: z.string().optional().nullable(),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required').max(128, 'Project name must be less than 128 characters.'),
  description: trimmedOptionalText,
});

export const updateProjectSchema = projectSchema.partial();
