import { useMutation, useQuery, UseQueryOptions } from '@tanstack/react-query';

import { apiService } from 'services';

import { ApiError, Job, JobStatus, JobType, ListParams, ListResult } from 'types';

export type JobListSortFields = 'createdOn';
export type JobListParams =
  ListParams<{ projectId?: string; status?: JobStatus; type?: JobType }, Pick<Job, JobListSortFields>> & {
    projectId?: string;
    status?: JobStatus;
    type?: JobType;
  };

export type JobListResponse = ListResult<Job>;

export const useList = <T extends JobListParams>(params: T, options?: Partial<UseQueryOptions<JobListResponse>>) =>
  useQuery<JobListResponse>({
    queryKey: ['jobs', params],
    queryFn: () => apiService.get('/jobs', params),
    ...options,
  });

export const useGet = (id?: string, options?: Partial<UseQueryOptions<Job>>) =>
  useQuery<Job>({
    queryKey: ['jobs', id],
    enabled: Boolean(id) && (options?.enabled ?? true),
    queryFn: () => apiService.get(`/jobs/${id}`),
    ...options,
  });

export const useUpdate = () =>
  useMutation<Job, ApiError, { id: string; projectId?: string | null; bookmarked?: boolean }>({
    mutationFn: ({ id, ...payload }) => apiService.patch(`/jobs/${id}`, payload),
  });

export const useDelete = () =>
  useMutation<{ deleted: boolean }, ApiError, { id: string }>({
    mutationFn: ({ id }) => apiService.delete(`/jobs/${id}`),
  });
