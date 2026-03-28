import { createApiClient } from 'api-client';
import axiosRetry from 'axios-retry';

import config from 'config';
import logger from 'logger';
import { JobType } from 'enums';

const getAuthHeaders = () => {
  if (!config.MODAL_KEY || !config.MODAL_SECRET) {
    throw new Error('MODAL_KEY and MODAL_SECRET must be configured');
  }

  return {
    'Modal-Key': config.MODAL_KEY,
    'Modal-Secret': config.MODAL_SECRET,
  };
};

const modalClient = createApiClient({
  baseURL: config.MODAL_ENDPOINT,
  responseType: 'json',
  timeout: 420000,
});

axiosRetry(modalClient._api, {
  retries: 3,
  retryDelay: axiosRetry.exponentialDelay,
  retryCondition: (error) => {
    const status = error.response?.status;
    if (status && [408, 429, 500, 502, 503, 504].includes(status)) return true;
    return axiosRetry.isNetworkError(error) || axiosRetry.isRetryableError(error);
  },
  onRetry: (retryCount, error) => {
    logger.warn('[Modal] retry %s due to %s', retryCount, error.message || error.code);
  },
});

export interface ModalSubmitResponse<T> {
  callId?: string;
  result?: T;
}

const submit = async <TRequest, TResponse>(
  kind: JobType,
  pipeline: string,
  request: TRequest,
): Promise<ModalSubmitResponse<TResponse>> => {
  if (!config.MODAL_ENDPOINT) {
    throw new Error('MODAL_ENDPOINT is not configured');
  }

  const headers = getAuthHeaders();
  const route = `${kind}/${pipeline}`;

  return modalClient.post<ModalSubmitResponse<TResponse>, TRequest>(route, request, { headers });
};

export default {
  submit,
};
