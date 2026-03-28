import db from 'db';

import { DATABASE_DOCUMENTS } from 'app-constants';
import { jobSchema } from 'schemas';
import type { Job } from 'types';
import { JobStatus } from 'enums';

const service = db.createService<Job>(DATABASE_DOCUMENTS.JOBS, {
  schemaValidator: (obj) => jobSchema.parseAsync(obj),
  escapeRegExp: true,
});

service.createIndex({ userId: 1, createdOn: -1 });
service.createIndex({ userId: 1, projectId: 1, createdOn: -1 });
service.createIndex({ userId: 1, type: 1, status: 1, createdOn: -1 });

const getStats = async ({
  userId,
  projectId,
  type,
}: {
  userId: string;
  projectId?: string | null;
  type?: Job['type'];
}) => {
  const match: Record<string, unknown> = {
    userId,
    deletedOn: { $exists: false },
  };

  if (projectId !== undefined) {
    match.projectId = projectId;
  }

  if (type) {
    match.type = type;
  }

  const rows = await service.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        queued: {
          $sum: {
            $cond: [{ $eq: ['$status', JobStatus.Queued] }, 1, 0],
          },
        },
        running: {
          $sum: {
            $cond: [{ $eq: ['$status', JobStatus.Running] }, 1, 0],
          },
        },
        completed: {
          $sum: {
            $cond: [{ $eq: ['$status', JobStatus.Completed] }, 1, 0],
          },
        },
        failed: {
          $sum: {
            $cond: [{ $eq: ['$status', JobStatus.Failed] }, 1, 0],
          },
        },
      },
    },
    {
      $project: {
        _id: 0,
        total: 1,
        queued: 1,
        running: 1,
        completed: 1,
        failed: 1,
      },
    },
    {
      $facet: {
        stats: [{ $limit: 1 }],
      },
    },
    {
      $project: {
        total: { $ifNull: [{ $arrayElemAt: ['$stats.total', 0] }, 0] },
        queued: { $ifNull: [{ $arrayElemAt: ['$stats.queued', 0] }, 0] },
        running: { $ifNull: [{ $arrayElemAt: ['$stats.running', 0] }, 0] },
        completed: { $ifNull: [{ $arrayElemAt: ['$stats.completed', 0] }, 0] },
        failed: { $ifNull: [{ $arrayElemAt: ['$stats.failed', 0] }, 0] },
      },
    },
  ]);

  return rows[0];
};

export default Object.assign(service, { getStats });
