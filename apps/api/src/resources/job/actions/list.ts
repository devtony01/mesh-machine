import { z } from 'zod';

import jobService from 'resources/job/job.service';

import { validateMiddleware } from 'middlewares';

import { jobStatusSchema, jobTypeSchema, paginationSchema } from 'schemas';
import { AppKoaContext, AppRouter } from 'types';

const schema = paginationSchema.extend({
  type: jobTypeSchema,
  status: jobStatusSchema.optional(),
  projectId: z.string().min(1).optional(),
});

type ValidatedData = z.infer<typeof schema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const { user } = ctx.state;
  const { perPage, page, sort, searchValue, status, projectId, type } = ctx.validatedData;

  const filterOptions: Array<Record<string, unknown>> = [{ userId: user._id }, { type }];

  if (searchValue) {
    filterOptions.push({
      $or: [{ _id: { $regex: searchValue } }, { pipeline: { $regex: searchValue, $options: 'i' } }],
    });
  }

  if (status) {
    filterOptions.push({ status });
  }

  if (projectId) {
    filterOptions.push({ projectId });
  }

  const result = await jobService.find(
    { ...(filterOptions.length && { $and: filterOptions }) },
    { page, perPage },
    { sort },
  );

  ctx.body = result;
}

export default (router: AppRouter) => {
  router.get('/', validateMiddleware(schema), handler);
};
