import { z } from 'zod';

import {
  createImageTo3DJobSchema,
  createSceneAlignJobSchema,
  createTextTo3DJobSchema,
  createThreeDJobSchema,
  deleteThreeDJobMediaSchema,
  submitImageTo3DJobSchema,
  submitSceneAlignJobSchema,
  submitTextTo3DJobSchema,
  submitThreeDJobSchema,
  threeDJobCallbackRequestSchema,
  threeDJobOutputSchema,
  threeDJobResponseSchema,
  threeDJobSchema,
  threeDJobStatsSchema,
  uploadThreeDJobMediaSchema,
} from 'schemas';

import { BackendFile, FrontendFile } from './common.types';
import { ThreeDJobUploadField } from 'enums';

export type CreateThreeDJobParams = z.input<typeof createThreeDJobSchema>;
export type CreateImageTo3DJobParams = z.input<typeof createImageTo3DJobSchema>;
export type CreateTextTo3DJobParams = z.input<typeof createTextTo3DJobSchema>;
export type CreateSceneAlignJobParams = z.input<typeof createSceneAlignJobSchema>;
export type SubmitThreeDJobParams = z.infer<typeof submitThreeDJobSchema>;
export type SubmitImageTo3DJobParams = z.infer<typeof submitImageTo3DJobSchema>;
export type SubmitTextTo3DJobParams = z.infer<typeof submitTextTo3DJobSchema>;
export type SubmitSceneAlignJobParams = z.infer<typeof submitSceneAlignJobSchema>;
export type ThreeDJob = z.infer<typeof threeDJobSchema>;
export type ThreeDJobOutput = z.infer<typeof threeDJobOutputSchema>;
export type ThreeDJobResponse = z.infer<typeof threeDJobResponseSchema>;
export type ThreeDJobCallbackRequest = z.infer<typeof threeDJobCallbackRequestSchema>;
export type ThreeDJobStats = z.infer<typeof threeDJobStatsSchema>;
export type UploadThreeDJobMediaParams = z.infer<typeof uploadThreeDJobMediaSchema>;
export type DeleteThreeDJobMediaParams = z.infer<typeof deleteThreeDJobMediaSchema>;

export interface UploadThreeDJobMediaParamsFrontend
  extends Omit<UploadThreeDJobMediaParams, ThreeDJobUploadField> {
  [ThreeDJobUploadField.Image]?: FrontendFile | '';
  [ThreeDJobUploadField.Mesh]?: FrontendFile | '';
  [ThreeDJobUploadField.Textures]?: FrontendFile | '';
}

export interface UploadThreeDJobMediaParamsBackend
  extends Omit<UploadThreeDJobMediaParams, ThreeDJobUploadField> {
  [ThreeDJobUploadField.Image]?: BackendFile | '';
  [ThreeDJobUploadField.Mesh]?: BackendFile | '';
  [ThreeDJobUploadField.Textures]?: BackendFile | '';
}
