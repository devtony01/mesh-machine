import { useMutation, useQuery, UseQueryOptions } from '@tanstack/react-query';

import { apiService } from 'services';

import { ApiError, CreateProjectParams, ListParams, ListResult, Project, UpdateProjectParams } from 'types';

export interface ProjectListFilterParams {
  status?: string;
}

export type ProjectListSortFields = 'createdOn' | 'name';

export type ProjectListParams = ListParams<ProjectListFilterParams, Pick<Project, ProjectListSortFields>>;
export type ProjectListResponse = ListResult<Project>;

export const useList = <T extends ProjectListParams>(params: T, options?: Partial<UseQueryOptions<ProjectListResponse>>) =>
  useQuery<ProjectListResponse>({
    queryKey: ['projects', params],
    queryFn: () => apiService.get('/projects', params),
    ...options,
  });

export const useGet = (id?: string, options?: Partial<UseQueryOptions<Project>>) =>
  useQuery<Project>({
    queryKey: ['projects', id],
    queryFn: () => apiService.get(`/projects/${id}`),
    enabled: Boolean(id),
    ...options,
  });

export const useCreate = () =>
  useMutation<Project, ApiError, CreateProjectParams>({
    mutationFn: (data) => apiService.post('/projects', data),
  });

export const useUpdate = () =>
  useMutation<Project, ApiError, UpdateProjectParams & { id: string }>({
    mutationFn: ({ id, ...data }) => apiService.patch(`/projects/${id}`, data),
  });

export const useRemove = () =>
  useMutation<Project, ApiError, string>({
    mutationFn: (id) => apiService.delete(`/projects/${id}`),
  });
