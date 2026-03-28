import { z } from 'zod';

import { MODAL } from 'app-constants';
import { ExportFormat, JobStatus, JobType } from 'enums';

import { fileSchema } from './common.schema';
import { jobResultSchema } from './job.schema';

export const modalMediaSchema = z.object({
  file: z.union([fileSchema(MODAL.MAX_FILE_SIZE, MODAL.ACCEPTED_FILE_TYPES).nullable(), z.literal('')]),
});

const lossWeightsSchema = z.object({
  silhouette: z.number().min(0).default(1),
  reprojectionJoint: z.number().min(0).default(1.5),
  reprojectionVert: z.number().min(0).default(1.5),
  opticalFlow: z.number().min(0).default(0.2),
  depth: z.number().min(0).default(0.2),
  motionSmoothness: z.number().min(0).default(0.2),
});

const optimizerSettingsSchema = z.object({
  steps: z.number().int().positive().default(25),
  learningRate: z.number().positive().default(1e-2),
  warmupSteps: z.number().int().nonnegative().default(50),
});

const animationSettingsSchema = z.object({
  fps: z.number().int().positive().default(8),
  imgSize: z.number().int().positive().default(512),
  frameCount: z.number().int().positive().nullable().optional(),
  lossWeights: lossWeightsSchema.default({
    silhouette: 1,
    reprojectionJoint: 1.5,
    reprojectionVert: 1.5,
    opticalFlow: 0.2,
    depth: 0.2,
    motionSmoothness: 0.2,
  }),
  optimizer: optimizerSettingsSchema.default({
    steps: 25,
    learningRate: 1e-2,
    warmupSteps: 50,
  }),
});

// Hunyuan 3D
export const hunyuan3DRequestSchema = jobIdentitySchema.extend({
export const hunyuan3DRequestSchema = z.object({
  projectId: z.string().min(1).nullable().optional(),
  prompt: z.string().trim().max(10_000).nullable().optional(),
  imageUri: z.url().nullable().optional(),
  meshUri: z.url().nullable().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const hunyuan3DResponseSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(JobStatus),
  result: jobResultSchema.optional().nullable(),
  metrics: z.record(z.string(), z.any()).optional().nullable(),
  error: z.string().nullable().optional(),
});

// SAM 3D Body
export const sam3DBodyRequestSchema = z.object({
  projectId: z.string().min(1).nullable().optional(),
  prompt: z.string().trim().max(10_000).nullable().optional(),
  imageUri: z.url().nullable().optional(),
  meshUri: z.url().nullable().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const sam3DBodyResponseSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(JobStatus),
  result: jobResultSchema.optional().nullable(),
  metrics: z.record(z.string(), z.any()).optional().nullable(),
  error: z.string().nullable().optional(),
});

// SAM 3D Objects
export const sam3DObjectsRequestSchema = z.object({
  projectId: z.string().min(1).nullable().optional(),
  prompt: z.string().trim().max(10_000).nullable().optional(),
  imageUri: z.url().nullable().optional(),
  meshUri: z.url().nullable().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const sam3DObjectsResponseSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(JobStatus),
  result: jobResultSchema.optional().nullable(),
  metrics: z.record(z.string(), z.any()).optional().nullable(),
  error: z.string().nullable().optional(),
});

// SAM 3D Scene Align
export const sam3DSceneAlignRequestSchema = z.object({
  projectId: z.string().min(1).nullable().optional(),
  prompt: z.string().trim().max(10_000).nullable().optional(),
  imageUri: z.url().nullable().optional(),
  meshUri: z.url().nullable().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const sam3DSceneAlignResponseSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(JobStatus),
  result: jobResultSchema.optional().nullable(), //todo: run scene align txt result into blender to get the aligned meshUri
  metrics: z.record(z.string(), z.any()).optional().nullable(),
  error: z.string().nullable().optional(),
});

// Unirig
export const unirigRequestSchema = z.object({
  projectId: z.string().min(1).nullable().optional(),
  meshUri: z.url(),
  mtlUri: z.url().nullable().optional(),
  textureUris: z.array(z.url()).nullable().optional(),
  rigUri: z.url().nullable().optional(),
  motionUri: z.url().nullable().optional(),
  motionType: z.string().min(1).optional(),
  settings: animationSettingsSchema.optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const unirigResponseSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(JobStatus),
  result: jobResultSchema.optional().nullable(),
  metrics: z.record(z.string(), z.any()).optional().nullable(),
  error: z.string().nullable().optional(),
});

// Puppeteer
export const puppeteerRequestSchema = z.object({
  projectId: z.string().min(1).nullable().optional(),
  meshUri: z.url(),
  mtlUri: z.url().nullable().optional(),
  textureUris: z.array(z.url()).nullable().optional(),
  rigUri: z.url().nullable().optional(),
  motionUri: z.url().nullable().optional(),
  motionType: z.string().min(1).optional(),
  settings: animationSettingsSchema.optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const puppeteerResponseSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(JobStatus),
  result: jobResultSchema.optional().nullable(),
  metrics: z.record(z.string(), z.any()).optional().nullable(),
  error: z.string().nullable().optional(),
});

// Convert
export const convertRequestSchema = z.object({
  projectId: z.string().min(1).nullable().optional(),
  sourceJobId: z.string().min(1),
  sourceFormat: z.enum(ExportFormat),
  targetFormat: z.enum(ExportFormat),
});

export const convertResponseSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(JobStatus),
  sourceJobId: z.string().min(1),
  sourceUri: z.url(),
  sourceFormat: z.enum(ExportFormat),
  targetFormat: z.enum(ExportFormat),
  sourceMimeType: z.string().nullable().optional(),
  result: jobResultSchema.optional().nullable(),
  metrics: z.record(z.string(), z.any()).optional().nullable(),
  error: z.string().nullable().optional(),
});
