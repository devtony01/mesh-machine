import { useMutation } from '@tanstack/react-query';
import { serialize } from 'object-to-formdata';

import { apiService } from 'services';

import {
  ApiError,
  Hunyuan3DRequest,
  Job,
  ModalMediaParamsFrontend,
  PuppeteerAnimationRequest,
  PuppeteerRequest,
  Sam3DBodyRequest,
  Sam3DObjectsRequest,
  Sam3DSceneAlignRequest,
  UnirigRequest,
} from 'types';

export interface UploadMediaResponse {
  uris: string[];
}

type UploadMediaOptions = {
  projectId?: string | null;
  pipeline?: string;
  field?: string;
};

const buildUploadUrl = ({ projectId, pipeline, field }: UploadMediaOptions) => {
  const params = new URLSearchParams();
  if (projectId) params.set('projectId', projectId);
  if (pipeline) params.set('pipeline', pipeline);
  if (field) params.set('field', field);
  const query = params.toString();
  return query ? `/modal/uploads?${query}` : '/modal/uploads';
};

export const useUploadMedia = (options: UploadMediaOptions) =>
  useMutation<UploadMediaResponse, ApiError, ModalMediaParamsFrontend>({
    mutationFn: (data) => apiService.post(buildUploadUrl(options), serialize(data)),
  });

export const useDeleteMedia = () =>
  useMutation<{ deleted: number }, ApiError, { uris: string[] }>({
    mutationFn: (data) => apiService.delete('/modal/uploads', data),
  });

export const useHunyuan3D = () =>
  useMutation<Job, ApiError, Hunyuan3DRequest>({
    mutationFn: (data) => apiService.post('/modal/hunyuan3d', data),
  });

export const useSam3DBody = () =>
  useMutation<Job, ApiError, Sam3DBodyRequest>({
    mutationFn: (data) => apiService.post('/modal/sam3d-body', data),
  });

export const useSam3DObjects = () =>
  useMutation<Job, ApiError, Sam3DObjectsRequest>({
    mutationFn: (data) => apiService.post('/modal/sam3d-objects', data),
  });

export const useSam3DSceneAlign = () =>
  useMutation<Job, ApiError, Sam3DSceneAlignRequest>({
    mutationFn: (data) => apiService.post('/modal/sam3d-scene-align', data),
  });

export const useUnirig = () =>
  useMutation<Job, ApiError, UnirigRequest>({
    mutationFn: (data) => apiService.post('/modal/unirig', data),
  });

export const usePuppeteer = () =>
  useMutation<Job, ApiError, PuppeteerRequest>({
    mutationFn: (data) => apiService.post('/modal/puppeteer', data),
  });

export const usePuppeteerAnimation = () =>
  useMutation<Job, ApiError, PuppeteerAnimationRequest>({
    mutationFn: (data) => apiService.post('/modal/puppeteer-animation', data),
  });
