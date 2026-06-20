import { modalService } from 'services';
import { JobStatus } from 'enums';

import jobService from './job.service';
import type { JobPayload } from './job.worker';

export type JobWorkflow<T> = (payload: JobPayload<T>) => Promise<void>;

export const runJobWorkflow = async <T extends { jobId: string }>(payload: JobPayload<T>) => {
  try {
    await jobService.updateOne(
      { _id: payload.request.jobId },
      () => ({
        status: JobStatus.Running,
      }),
    );

    const response = await modalService.submit<T, { callId?: string; result?: unknown }>(
      payload.jobType,
      payload.pipeline,
      payload.request,
    );

    await jobService.updateOne(
      { _id: payload.request.jobId },
      () => ({
        inferenceId: response.callId ?? null,
      }),
    );
  } catch (error) {
    await jobService.updateOne(
      { _id: payload.request.jobId },
      () => ({
        status: JobStatus.Failed,
        error: error instanceof Error ? error.message : String(error),
      }),
    );

    throw error;
  }
};

// todo: move to modal.workflow.ts