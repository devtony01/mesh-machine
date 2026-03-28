import { useMutation, useQuery, UseQueryOptions } from '@tanstack/react-query';

import { apiService } from 'services';

import {
  ApiError,
  ConvertResponse,
  ConvertStatus,
  Conversion,
  CreateConvertParams,
  ListParams,
  ListResult,
} from 'types';

export type ConversionListSortFields = 'createdOn';
export type ConversionListParams =
  ListParams<{ projectId?: string; status?: ConvertStatus }, Pick<Conversion, ConversionListSortFields>> & {
    projectId?: string;
    status?: ConvertStatus;
  };
export type ConversionListResponse = ListResult<Conversion>;

export const useConvert = <T = CreateConvertParams>() =>
  useMutation<ConvertResponse, ApiError, T>({
    mutationFn: (data: T) => apiService.post('/convert', data),
  });

export const useListConversions = <T extends ConversionListParams>(
  params: T,
  options?: Partial<UseQueryOptions<ConversionListResponse>>,
) =>
  useQuery<ConversionListResponse>({
    queryKey: ['convert', params],
    queryFn: () => apiService.get('/convert', params),
    ...options,
  });

export const useGet = (id?: string, options?: Partial<UseQueryOptions<Conversion>>) =>
  useQuery<Conversion>({
    queryKey: ['convert', id],
    enabled: Boolean(id) && (options?.enabled ?? true),
    queryFn: () => apiService.get(`/convert/${id}`),
    ...options,
  });
