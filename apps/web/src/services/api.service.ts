import { createApiClient } from 'api-client';

import config from 'config';

export default createApiClient({
  baseURL: config.API_URL,
  withCredentials: true,
  responseType: 'json',
});
