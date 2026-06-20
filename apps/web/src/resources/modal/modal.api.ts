import { useMutation } from '@tanstack/react-query';
import { serialize } from 'object-to-formdata';

import { apiService } from 'services';

import {
  ApiError,
  FrontendFile,
  Hunyuan3DRequest,
  Job,
  PuppeteerAnimationRequest,
  PuppeteerRequest,
  Sam3DBodyRequest,
  Sam3DObjectsRequest,
  Sam3DSceneAlignRequest,
  UnirigRequest,
} from 'types';

export interface UploadMediaResponse {
  uris: string[];
  nodeId?: string;
  fileId?: string;
}

type UploadMediaOptions = {
  projectId?: string | null;
  nodeId?: string | null;
};

type UploadMediaParams = {
  file: FrontendFile;
};

export const useUploadMedia = (options: UploadMediaOptions) =>
  useMutation<UploadMediaResponse, ApiError, UploadMediaParams>({
    mutationFn: async ({ file }) => {
      const payload = serialize({
        projectId: options.projectId ?? undefined,
        nodeId: options.nodeId ?? undefined,
        file,
      });
      const response = await apiService.post('/files/upload', payload);

      return {
        uris: response?.file?.uri ? [response.file.uri] : [],
        nodeId: response?.node?._id,
        fileId: response?.file?._id,
      };
    },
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
