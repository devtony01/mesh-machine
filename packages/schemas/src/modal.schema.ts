import { z } from 'zod';

import { MODAL } from 'app-constants';
import { JobStatus } from 'enums';

import { fileSchema } from './common.schema';

export const modalMediaSchema = z.object({
  file: z.union([fileSchema(MODAL.MAX_FILE_SIZE, MODAL.ACCEPTED_FILE_TYPES).nullable(), z.literal('')]),
});

const exportFormatSchema = z.enum(['glb', 'bpy', 'fbx']);

export const puppeteerSettingsSchema = z.object({
  exportFormats: z.array(exportFormatSchema).default(['glb']),
});

export const unirigSettingsSchema = z.object({
  exportFormats: z.array(exportFormatSchema).default(['glb']),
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

export const puppeteerAnimationSettingsSchema = z.object({
  fps: z.number().int().positive().default(8),
  imgSize: z.number().int().positive().default(512),
  frameCount: z.number().int().positive().nullable().optional(),
  mainRenderer: z.string().min(1).default('front'),
  additionalRenderers: z.array(z.string().min(1)).default(['back', 'right', 'left']),
  i2vPrompt: z.string().trim().max(10_000).nullable().optional(),
  i2vNegativePrompt: z.string().trim().max(10_000).nullable().optional(),
  i2vNumFrames: z.number().int().positive().default(49),
  i2vNumInferenceSteps: z.number().int().positive().default(30),
  i2vGuidanceScale: z.number().positive().default(1),
  i2vHeight: z.number().int().positive().default(544),
  i2vWidth: z.number().int().positive().default(960),
  i2vFps: z.number().int().positive().default(10),
  gaussFilter: z.boolean().default(false),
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
  exportFormats: z.array(exportFormatSchema).default(['glb']),
});

export const hunyuan3DRequestSchema = z
  .object({
    projectId: z.string().min(1).nullable().optional(),
    prompt: z.string().trim().max(10_000).nullable().optional(),
    imageUri: z.url().nullable().optional(),
    metadata: z.record(z.string(), z.any()).optional(),
  })
  .refine((value) => Boolean(value.prompt?.trim() || value.imageUri), {
    message: 'Provide either a prompt or an imageUri.',
  });

export const hunyuan3DResponseSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(JobStatus),
  result: z
    .object({
      output: z.object({
        meshUri: z.url().nullable().optional(),
        textureUris: z.array(z.url()).default([]),
        previewImageUri: z.url().nullable().optional(),
        outputMimeType: z.string().nullable().optional(),
      }),
    })
    .nullable()
    .optional(),
  metrics: z.record(z.string(), z.any()).nullable().optional(),
  error: z.string().nullable().optional(),
});

export const sam3DBodyRequestSchema = z.object({
  projectId: z.string().min(1).nullable().optional(),
  imageUri: z.url(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const sam3DBodyResponseSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(JobStatus),
  result: z
    .object({
      output: z.object({
        meshUri: z.url().nullable().optional(),
        previewImageUri: z.url().nullable().optional(),
        outputMimeType: z.string().nullable().optional(),
      }),
    })
    .nullable()
    .optional(),
  metrics: z.record(z.string(), z.any()).nullable().optional(),
  error: z.string().nullable().optional(),
});

export const sam3DObjectsRequestSchema = z.object({
  projectId: z.string().min(1).nullable().optional(),
  prompt: z.string().trim().max(10_000).nullable().optional(),
  imageUri: z.url(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const sam3DObjectsResponseSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(JobStatus),
  result: z
    .object({
      output: z.object({
        meshUri: z.url().nullable().optional(),
        previewImageUri: z.url().nullable().optional(),
        outputMimeType: z.string().nullable().optional(),
      }),
    })
    .nullable()
    .optional(),
  metrics: z.record(z.string(), z.any()).nullable().optional(),
  error: z.string().nullable().optional(),
});

export const sam3DSceneAlignRequestSchema = z
  .object({
    projectId: z.string().min(1).nullable().optional(),
    imageUri: z.url().nullable().optional(),
    meshUri: z.url().nullable().optional(),
    metadata: z.record(z.string(), z.any()).optional(),
  })
  .refine((value) => Boolean(value.imageUri || value.meshUri), {
    message: 'Provide at least an imageUri or meshUri.',
  });

export const sam3DSceneAlignResponseSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(JobStatus),
  result: z
    .object({
      output: z.object({
        alignedSceneUri: z.url().nullable().optional(),
        alignedObjectUris: z.array(z.url()).default([]),
        outputMimeType: z.string().nullable().optional(),
      }),
    })
    .nullable()
    .optional(),
  metrics: z.record(z.string(), z.any()).nullable().optional(),
  error: z.string().nullable().optional(),
});

export const unirigRequestSchema = z.object({
  projectId: z.string().min(1).nullable().optional(),
  meshUri: z.url(),
  mtlUri: z.url().nullable().optional(),
  textureUris: z.array(z.url()).nullable().optional(),
  rigUri: z.url().nullable().optional(),
  settings: unirigSettingsSchema.optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const unirigResponseSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(JobStatus),
  result: z
    .object({
      output: z.object({
        meshUri: z.url().nullable().optional(),
        rigUri: z.url().nullable().optional(),
        skeletonUri: z.url().nullable().optional(),
        skinWeightsUri: z.url().nullable().optional(),
        outputMimeType: z.string().nullable().optional(),
      }),
    })
    .nullable()
    .optional(),
  metrics: z.record(z.string(), z.any()).nullable().optional(),
  error: z.string().nullable().optional(),
});

export const puppeteerRequestSchema = z.object({
  projectId: z.string().min(1).nullable().optional(),
  meshUri: z.url(),
  mtlUri: z.url().nullable().optional(),
  textureUris: z.array(z.url()).nullable().optional(),
  rigUri: z.url().nullable().optional(),
  settings: puppeteerSettingsSchema.optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const puppeteerResponseSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(JobStatus),
  result: z
    .object({
      output: z.object({
        meshUri: z.url().nullable().optional(),
        rigUri: z.url().nullable().optional(),
        skeletonUri: z.url().nullable().optional(),
        skinWeightsUri: z.url().nullable().optional(),
        outputMimeType: z.string().nullable().optional(),
      }),
    })
    .nullable()
    .optional(),
  metrics: z.record(z.string(), z.any()).nullable().optional(),
  error: z.string().nullable().optional(),
});

export const puppeteerAnimationRequestSchema = z.object({
  projectId: z.string().min(1).nullable().optional(),
  meshUri: z.url(),
  rigUri: z.url(),
  mtlUri: z.url().nullable().optional(),
  textureUris: z.array(z.url()).nullable().optional(),
  motionVideoUri: z.url().nullable().optional(),
  settings: puppeteerAnimationSettingsSchema.optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const puppeteerAnimationResponseSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(JobStatus),
  result: z
    .object({
      output: z.object({
        meshUri: z.url().nullable().optional(),
        animationUri: z.url().nullable().optional(),
        motionVideoUri: z.url().nullable().optional(),
        outputMimeType: z.string().nullable().optional(),
      }),
    })
    .nullable()
    .optional(),
  metrics: z.record(z.string(), z.any()).nullable().optional(),
  error: z.string().nullable().optional(),
});
