import { socketService } from 'services';

import queryClient from 'query-client';

import { AutoRig, ListResult } from 'types';

socketService.on('autorig:updated', (job) => {
  queryClient.setQueriesData<ListResult<AutoRig>>({ queryKey: ['autorig'] }, (prev) => {
    if (!prev) return prev;

    const index = prev.results.findIndex((item) => item._id === job._id);
    if (index === -1) return prev;

    const results = [...prev.results];
    results[index] = job;

    return { ...prev, results };
  });

  queryClient.invalidateQueries({ queryKey: ['autorig', 'stats'] });
});
