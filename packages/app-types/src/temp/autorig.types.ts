import { z } from 'zod';

import {
  animationSettingsSchema,
  autoRigSchema,
  autoRigArtifactsSchema,
  autoRigCallbackRequestSchema,
  autoRigMetricsSchema,
  autoRigResponseSchema,
  autoRigStatsSchema,
  submitAutoRigSchema,
  uploadAutoRigMediaSchema,
  createAutoRigSchema,
  deleteAutoRigMediaSchema,
  lossWeightsSchema,
  optimizerSettingsSchema,
} from 'schemas';
import { BackendFile, FrontendFile } from './common.types';
import { AutoRigUploadField } from 'enums';

export type LossWeights = z.infer<typeof lossWeightsSchema>;
export type OptimizerSettings = z.infer<typeof optimizerSettingsSchema>;
export type AnimationSettings = z.infer<typeof animationSettingsSchema>;
export type SubmitAutoRigParams = z.infer<typeof submitAutoRigSchema>;
export type CreateAutoRigParams = z.input<typeof createAutoRigSchema>;

export type AutoRigArtifacts = z.infer<typeof autoRigArtifactsSchema>;
export type AutoRigMetrics = z.infer<typeof autoRigMetricsSchema>;
export type AutoRigResponse = z.infer<typeof autoRigResponseSchema>;
export type AutoRigCallbackRequest = z.infer<typeof autoRigCallbackRequestSchema>;
export type AutoRigStats = z.infer<typeof autoRigStatsSchema>;
export type AutoRig = z.infer<typeof autoRigSchema>;

export type UploadAutoRigMediaParams = z.infer<typeof uploadAutoRigMediaSchema>;
export type DeleteAutoRigMediaParams = z.infer<typeof deleteAutoRigMediaSchema>;

export interface UploadAutoRigMediaParamsFrontend
  extends Omit<UploadAutoRigMediaParams, AutoRigUploadField> {
  [AutoRigUploadField.Mesh]?: FrontendFile | '';
  [AutoRigUploadField.Mtl]?: FrontendFile | '';
  [AutoRigUploadField.Rig]?: FrontendFile | '';
  [AutoRigUploadField.MotionVideo]?: FrontendFile | '';
  [AutoRigUploadField.Textures]?: FrontendFile | '';
}

export interface UploadAutoRigMediaParamsBackend
  extends Omit<UploadAutoRigMediaParams, AutoRigUploadField> {
  [AutoRigUploadField.Mesh]?: BackendFile | '';
  [AutoRigUploadField.Mtl]?: BackendFile | '';
  [AutoRigUploadField.Rig]?: BackendFile | '';
  [AutoRigUploadField.MotionVideo]?: BackendFile | '';
  [AutoRigUploadField.Textures]?: BackendFile | '';
}
