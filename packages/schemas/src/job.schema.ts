import { z } from 'zod';

import { JobStatus, JobType } from 'enums';

import dbSchema from './db.schema';
export const jobTypeSchema = z.enum(JobType);
export const jobStatusSchema = z.enum(JobStatus);

export const jobResultSchema = z.object({
  output: z
    .object({
      meshUri: z.url().optional(),
      textureUris: z.array(z.url()).optional(),
      previewImageUri: z.url().optional(),
      outputMimeType: z.string().nullable().optional(),
    })
    .optional(),
  data: z.record(z.string(), z.any()).optional(),
});

export const jobSchema = dbSchema.extend({
  userId: z.string().min(1),
  projectId: z.string().min(1).nullable().optional(),
  inferenceId: z.string().nullable().optional(),
  bookmarked: z.boolean().default(false),
  type: jobTypeSchema,
  pipeline: z.string().min(1),
  status: jobStatusSchema,
  result: jobResultSchema.optional().nullable(),
  metrics: z.record(z.string(), z.any()).optional().nullable(),
  error: z.string().nullable().optional(),
});
