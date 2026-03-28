import { useMutation, useQuery, UseQueryOptions } from '@tanstack/react-query';
import { serialize } from 'object-to-formdata';

import { apiService } from 'services';

import {
  ApiError,
  CreateImageTo3DJobParams,
  CreateSceneAlignJobParams,
  CreateTextTo3DJobParams,
  DeleteThreeDJobMediaParams,
  ListParams,
  ListResult,
  ThreeDJob,
  ThreeDJobStats,
  ThreeDJobStatus,
  ThreeDPipeline,
  UploadThreeDJobMediaParams,
} from 'types';

export interface ThreeDJobListFilterParams {
  status?: ThreeDJobStatus;
  pipeline?: ThreeDPipeline;
  projectId?: string;
}

export type ThreeDJobListSortFields = 'createdOn';

export type ThreeDJobListParams =
  ListParams<ThreeDJobListFilterParams, Pick<ThreeDJob, ThreeDJobListSortFields>> & ThreeDJobListFilterParams;
export type ThreeDJobListResponse = ListResult<ThreeDJob>;

export const useList = <T extends ThreeDJobListParams>(
  params: T,
  options?: Partial<UseQueryOptions<ThreeDJobListResponse>>,
) =>
  useQuery<ThreeDJobListResponse>({
    queryKey: ['three-d-jobs', params],
    queryFn: () => apiService.get('/three-d', params),
    ...options,
  });

export const useStats = (params?: { projectId?: string }) =>
  useQuery<ThreeDJobStats>({
    queryKey: ['three-d-jobs', 'stats', params],
    queryFn: () => apiService.get('/three-d/stats', params),
  });

export const useGet = (id?: string, options?: Partial<UseQueryOptions<ThreeDJob>>) =>
  useQuery<ThreeDJob>({
    queryKey: ['three-d-jobs', id],
    enabled: Boolean(id) && (options?.enabled ?? true),
    queryFn: () => apiService.get(`/three-d/${id}`),
    ...options,
  });

export const useCreateImageTo3D = () =>
  useMutation<ThreeDJob, ApiError, CreateImageTo3DJobParams>({
    mutationFn: (data) => apiService.post('/three-d', data),
  });

export const useCreateTextTo3D = () =>
  useMutation<ThreeDJob, ApiError, CreateTextTo3DJobParams>({
    mutationFn: (data) => apiService.post('/three-d', data),
  });

export const useCreateSceneAlign = () =>
  useMutation<ThreeDJob, ApiError, CreateSceneAlignJobParams>({
    mutationFn: (data) => apiService.post('/three-d', data),
  });

export interface UploadMediaResponse {
  uris: string[];
}

export const useUploadMedia = () =>
  useMutation<UploadMediaResponse, ApiError, UploadThreeDJobMediaParams>({
    mutationFn: (data) => apiService.post('/three-d/uploads', serialize(data)),
  });

export const useDeleteMedia = <T = DeleteThreeDJobMediaParams>() =>
  useMutation<{ deleted: number }, ApiError, T>({
    mutationFn: (data: T) => apiService.delete('/three-d/uploads', data),
  });
