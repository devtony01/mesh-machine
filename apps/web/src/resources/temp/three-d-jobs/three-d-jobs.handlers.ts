import { socketService } from 'services';

import queryClient from 'query-client';

import { ListResult, ThreeDJob } from 'types';

socketService.on('threeDJobs:updated', (job) => {
  queryClient.setQueriesData<ListResult<ThreeDJob>>({ queryKey: ['three-d-jobs'] }, (prev) => {
    if (!prev) return prev;

    const index = prev.results.findIndex((item) => item._id === job._id);
    if (index === -1) return prev;

    const results = [...prev.results];
    results[index] = job;

    return { ...prev, results };
  });

  queryClient.invalidateQueries({ queryKey: ['three-d-jobs', 'stats'] });
});
