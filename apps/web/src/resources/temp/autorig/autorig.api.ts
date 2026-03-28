import { useMutation, useQuery, UseQueryOptions } from '@tanstack/react-query';
import { serialize } from 'object-to-formdata';

import { apiService } from 'services';

import { ApiError, AutoRig, AutoRigStats, AutoRigStatus, CreateAutoRigParams, DeleteAutoRigMediaParams, ListParams, ListResult, UploadAutoRigMediaParams } from 'types';

export interface AutoRigListFilterParams {
  status?: AutoRigStatus;
  projectId?: string;
}

export type AutoRigListSortFields = 'createdOn';

export type AutoRigListParams =
  ListParams<AutoRigListFilterParams, Pick<AutoRig, AutoRigListSortFields>> & AutoRigListFilterParams;
export type AutoRigListResponse = ListResult<AutoRig>;
export const useList = <T extends AutoRigListParams>(params: T, options?: Partial<UseQueryOptions<AutoRigListResponse>>) =>
  useQuery<AutoRigListResponse>({
    queryKey: ['autorig', params],
    queryFn: () => apiService.get('/autorig', params),
    ...options,
  });

export const useStats = (params?: { projectId?: string }) =>
  useQuery<AutoRigStats>({
    queryKey: ['autorig', 'stats', params],
    queryFn: () => apiService.get('/autorig/stats', params),
  });

export const useGet = (id?: string, options?: Partial<UseQueryOptions<AutoRig>>) =>
  useQuery<AutoRig>({
    queryKey: ['autorig', id],
    enabled: Boolean(id) && (options?.enabled ?? true),
    queryFn: () => apiService.get(`/autorig/${id}`),
    ...options,
  });

export const useCreate = <T = CreateAutoRigParams>() =>
  useMutation<AutoRig, ApiError, T>({
    mutationFn: (data: T) => apiService.post('/autorig', data),
  });

export interface UploadMediaResponse {
  uris: string[];
}

export const useUploadMedia = () =>
  useMutation<UploadMediaResponse, ApiError, UploadAutoRigMediaParams>({
    mutationFn: (data) => apiService.post('/autorig/uploads', serialize(data)),
  });

export const useDeleteMedia = <T = DeleteAutoRigMediaParams>() =>
  useMutation<{ deleted: number }, ApiError, T>({
    mutationFn: (data: T) => apiService.delete('/autorig/uploads', data),
  });
