import { useMutation, useQuery, UseQueryOptions } from '@tanstack/react-query';

import { apiService } from 'services';

import { PaddleListPriceQueryParameters, PaddlePrice, PaddleProduct, PaddleSubscription } from 'types';

export const useGetProduct = (id?: string, options?: Partial<UseQueryOptions<PaddleProduct>>) =>
  useQuery<PaddleProduct>({
    queryKey: ['product', id],
    enabled: Boolean(id) && (options?.enabled ?? true),
    queryFn: () => apiService.get(`subscriptions/products/${id}`),
    ...options,
  });

export const useListProducts = () =>
  useQuery<PaddleProduct[]>({
    queryKey: ['products'],
    queryFn: () => apiService.get('subscriptions/products'),
  });

  export const useGetPrice = (id?: string, options?: Partial<UseQueryOptions<PaddlePrice>>) =>
  useQuery<PaddlePrice>({
    queryKey: ['price', id],
    queryFn: () => apiService.get(`subscriptions/prices/${id}`),
    ...options,
  });


export const useListPrices = (params: PaddleListPriceQueryParameters, options?: Partial<UseQueryOptions<PaddlePrice[]>>) =>
  useQuery<PaddlePrice[]>({
    queryKey: ['prices', params],
    queryFn: () => apiService.get('subscriptions/prices', params),
    ...options
  });

export const useGetCurrent = () =>
  useQuery<PaddleSubscription | null>({
    queryKey: ['subscription', 'current'],
    queryFn: () => apiService.get('subscriptions/current'),
  });
export const useCancel = () =>
  useMutation({
    mutationFn: () => apiService.post('subscriptions/cancel'),
  });
