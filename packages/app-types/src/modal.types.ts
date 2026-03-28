import { z } from 'zod';

import {
  convertRequestSchema,
  convertResponseSchema,
  hunyuan3DRequestSchema,
  hunyuan3DResponseSchema,
  modalMediaSchema,
  puppeteerRequestSchema,
  puppeteerResponseSchema,
  sam3DBodyRequestSchema,
  sam3DBodyResponseSchema,
  sam3DObjectsRequestSchema,
  sam3DObjectsResponseSchema,
  sam3DSceneAlignRequestSchema,
  sam3DSceneAlignResponseSchema,
  unirigRequestSchema,
  unirigResponseSchema,
} from 'schemas';
import { BackendFile, FrontendFile } from './common.types';

export type ModalMediaParams = z.infer<typeof modalMediaSchema>;
export interface ModalMediaParamsFrontend extends Omit<ModalMediaParams, 'file'> {
  file?: FrontendFile | '';
}
export interface ModalMediaParamsBackend extends Omit<ModalMediaParams, 'file'> {
  file?: BackendFile | '';
}
export type Hunyuan3DRequest = z.infer<typeof hunyuan3DRequestSchema>;
export type Hunyuan3DResponse = z.infer<typeof hunyuan3DResponseSchema>;
export type Sam3DBodyRequest = z.infer<typeof sam3DBodyRequestSchema>;
export type Sam3DBodyResponse = z.infer<typeof sam3DBodyResponseSchema>;
export type Sam3DObjectsRequest = z.infer<typeof sam3DObjectsRequestSchema>;
export type Sam3DObjectsResponse = z.infer<typeof sam3DObjectsResponseSchema>;
export type Sam3DSceneAlignRequest = z.infer<typeof sam3DSceneAlignRequestSchema>;
export type Sam3DSceneAlignResponse = z.infer<typeof sam3DSceneAlignResponseSchema>;
export type UnirigRequest = z.infer<typeof unirigRequestSchema>;
export type UnirigResponse = z.infer<typeof unirigResponseSchema>;
export type PuppeteerRequest = z.infer<typeof puppeteerRequestSchema>;
export type PuppeteerResponse = z.infer<typeof puppeteerResponseSchema>;
export type ConvertRequest = z.infer<typeof convertRequestSchema>;
export type ConvertResponse = z.infer<typeof convertResponseSchema>;
